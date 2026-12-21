import "server-only";
import { laravel, type ShopScope } from "@/shared/api/laravel";
import type { CatalogPage, CatalogVariant } from "../catalog";
import { variantQuery, type Currency, type Facet, type Search } from "./state";

type Page<T> = { data: T[]; total: number; last_page: number };
type Branded = { id: number; brand?: Facet | null };
type Results = CatalogPage & { brands?: Map<number, string> };

// Bound concurrency even when a selected brand spans many product pages.
async function batches<T>(count: number, load: (i: number) => Promise<T>) {
  const values: T[] = [];
  for (let offset = 0; offset < count; offset += 4) {
    values.push(...await Promise.all(Array.from({ length: Math.min(4, count - offset) }, (_, i) => load(offset + i))));
  }
  return values;
}

async function directory<T extends { id: number }>(path: string, scope: ShopScope, consume: (row: T) => void) {
  const read = (page: number) => laravel<Page<T>>(path + "&page=" + page, { scope });
  const first = await read(1);
  first.data.forEach(consume);
  await batches(first.last_page - 1, async i => {
    const next = await read(i + 2);
    if (next.total !== first.total) throw new Error("Directory changed during pagination");
    next.data.forEach(consume);
  });
  return first.total;
}

export async function brandDirectory(scope: ShopScope) {
  const values = new Map<number, Facet>();
  const total = await directory<Facet>("viewbrandPublic?sort=name", scope, ({ id, name }) => values.set(id, { id, name }));
  if (values.size !== total) throw new Error("Incomplete brand directory");
  return [...values.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function results(scope: ShopScope, state: Search, currency?: Currency): Promise<Results> {
  const query = variantQuery(state, currency);
  const getPage = (params: URLSearchParams) => laravel<CatalogPage>("publicproductVariants?" + params, { scope });
  if (!state.brand.length) return getPage(query);

  // Brand belongs to products. Resolve only selected brands on the server.
  // All other constraints, including grouping, run on matching variants in Laravel.
  const filter = new URLSearchParams({ "filter[brand_id]": state.brand.join(","), sort: "name,created_at" });
  if (state.category.length) filter.set("filter[category_id]", state.category.join(","));
  const brands = new Map<number, string>();
  const count = await directory<Branded>("productsPublic?" + filter, scope, row => brands.set(row.id, row.brand?.name ?? ""));
  if (brands.size !== count) throw new Error("Incomplete brand selection");
  if (!count) return { data: [], meta: { total: 0, last_page: 1, current_page: 1 } };

  const productIds = [...brands.keys()].sort((a, b) => a - b);
  const chunk = 100;
  function read(i: number, page: number) {
    const params = new URLSearchParams(query);
    params.set("filter[product_id]", productIds.slice(i * chunk, (i + 1) * chunk).join(","));
    params.set("page", String(page));
    return getPage(params);
  }
  if (count <= chunk) return { ...await read(0, state.page), brands };

  // Disjoint product IDs make totals additive. Merge sorted streams, fetching
  // another page only for a stream whose current page was consumed.
  const streams = await batches(Math.ceil(count / chunk), i => read(i, 1));
  const total = streams.reduce((sum, stream) => sum + stream.meta.total, 0);
  const size = streams[0].meta.per_page ?? 10;
  const meta = { total, current_page: state.page, last_page: Math.max(1, Math.ceil(total / size)) };
  const data: CatalogVariant[] = [];
  if (state.page > meta.last_page) return { meta, data, brands };
  function compare(a: CatalogVariant, b: CatalogVariant) {
    if (state.sort === "-id") return b.id - a.id;
    const diff = Number(a.price) - Number(b.price);
    return (state.sort === "price" ? diff : -diff) || a.id - b.id;
  }
  const end = Math.min(state.page * size, total);
  for (let i = 0; i < end; i++) {
    let index = -1;
    streams.forEach(({ data }, j) => {
      if (data.length && (index === -1 || compare(data[0], streams[index].data[0]) < 0)) index = j;
    });
    if (index < 0) throw new Error("Catalog changed during pagination");
    const stream = streams[index];
    const variant = stream.data.shift()!;
    if (i >= (state.page - 1) * size) data.push(variant);
    if (!stream.data.length && stream.meta.current_page < stream.meta.last_page && i + 1 < end) {
      streams[index] = await read(index, stream.meta.current_page + 1);
    }
  }
  return { meta, data, brands };
}
