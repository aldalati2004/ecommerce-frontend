import "server-only";
import { cache } from "react";
import { purchaseDetail, type OrderSummary } from "@/features/account/data";
import { fulfillmentState } from "@/features/account/order-state";
import { laravel, productImageUrl, type ShopScope } from "@/shared/api/laravel";
import type { CatalogPage, CatalogVariant } from "../catalog";
import type { CatalogCategory } from "../categories";

type Sales = { "best seller": { data: { product_variant_id: number; total_quantity: number | string }[] } };
type Products = { data: { id: number; brand?: { name: string; is_active?: boolean } | null }[] };

// The variants endpoint omits brands. Join a single public page by ID, never by position.
export const brandNames = cache(async (scope: ShopScope, page: number) => {
  const products = await laravel<Products>("productsPublic?sort=-created_at&page=" + page, { scope }).catch(() => null);
  const names = new Map<number, string>();
  if (!Array.isArray(products?.data)) return names;
  for (const { id, brand } of products.data) {
    if (brand?.name && (brand.is_active == null || brand.is_active)) names.set(id, brand.name);
  }
  return names;
});

async function recentPurchases(scope: ShopScope, token: string) {
  const orders = await laravel<OrderSummary[]>("my-orders", { scope, token });
  const purchases = orders.filter(order => order.status !== "cancelled" &&
    (order.status === "paid" || fulfillmentState(order) === "delivered"))
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "") || b.id - a.id).slice(0, 3);
  const details = await Promise.all(purchases.map(order => purchaseDetail(scope, token, order.id)));
  return details.flatMap(order => order && order.status !== "cancelled" && order.payment?.status === "paid"
    ? order.sale_order_items.flatMap(item => item.product_variant_id ? [item.product_variant_id] : []) : []);
}

function selectProducts(ids: number[], variants: Map<number, CatalogVariant>, count: number) {
  const products = new Map<number, CatalogVariant>();
  for (const id of ids) {
    const row = variants.get(id);
    if (row && !products.has(row.product.id)) products.set(row.product.id, row);
    if (products.size === count) break;
  }
  return [...products.values()];
}

export async function homeData(catalog: CatalogPage, categories: CatalogCategory[], scope: ShopScope, token?: string) {
  const [sales, history] = await Promise.all([
    laravel<Sales>("bestseller?limit=10", { scope }).catch(() => null),
    token ? recentPurchases(scope, token).catch(() => []) : [],
  ]);
  const ranked = sales?.["best seller"]?.data;
  const ids = (Array.isArray(ranked) ? ranked : []).filter(row => Number(row.total_quantity) > 0).map(row => row.product_variant_id);
  const variants = new Map<number, CatalogVariant>();
  const pictures = new Map<number, string>();
  function collect(rows: CatalogVariant[]) {
    for (const row of rows) {
      if (!row.product.is_active || !(row.available_quantity > 0)) continue;
      variants.set(row.id, row);
      const category = row.product.category_id;
      const photo = productImageUrl(row.product.image_url);
      if (category && photo && !pictures.has(category)) pictures.set(category, photo);
    }
  }
  collect(catalog.data);
  // Bestseller and order rows supply variant IDs. No bulk variant-ID filter exists.
  // Resolve older and non-representative variants in bounded branch inventory pages.
  const wanted = [...ids, ...history];
  if (catalog.meta.last_page > 1 || catalog.data.some(row => (row.product.variant_count ?? 1) > 1)) {
    for (let page = 1; page <= 2 && wanted.some(id => !variants.has(id)); page++) {
      const more = await laravel<CatalogPage>("publicproductVariants?in_stock=1&sort=id&page=" + page, { scope }).catch(() => null);
      if (!more) break;
      collect(more.data);
      if (page >= more.meta.last_page) break;
    }
  }
  const missing = categories.filter(c => !pictures.has(c.id)).slice(0, 8);
  if (catalog.meta.last_page > 1 && pictures.size < 8 && missing.length) {
    const query = new URLSearchParams({ "filter[category_id]": missing.map(c => c.id).join(","), in_stock: "1", group_by_product: "1" });
    const more = await laravel<CatalogPage>("publicproductVariants?" + query, { scope }).catch(() => null);
    if (more) collect(more.data);
  }
  const best = selectProducts(ids, variants, 5);
  const again = selectProducts(history, variants, 3);
  const popular = new Set(best.map(row => row.product.category_id));
  const featured = categories.flatMap(category => {
    const image = pictures.get(category.id);
    return image ? [{ ...category, image }] : [];
  }).sort((a, b) => Number(popular.has(b.id)) - Number(popular.has(a.id))).slice(0, 8);
  return { featured, best, again };
}
