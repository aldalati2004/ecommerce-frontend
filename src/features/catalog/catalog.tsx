import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { ShopHeader } from "@/shared/layout/shop-header";
import { CustomerDrawerProvider } from "@/shared/layout/customer-account-drawer";
import { Suspense } from "react";
import { expireSession } from "@/features/auth/session-expired";
import { customerProfile } from "@/features/account/data";
import { CustomerHome, HomeSkeleton } from "./home/customer-home";
import { ProductCard as CustomerCard } from "./home/product-card";
import { selectionNotice } from "@/features/auth/selection";
import { customerCookie } from "@/features/auth/session";
import { getCart } from "@/features/cart/api";
import type { StoreOption } from "@/features/store-context/context-picker";
import { ContextControl } from "@/features/store-context/context-control";
import { shopHref } from "@/features/store-context/navigation";
import { displayQuantity, latinDigits } from "@/shared/i18n/locale";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { availableCategories, type CatalogCategory } from "./categories";
import { CustomerDetails } from "./details/customer-details";
import { SearchPage, ResultsSkeleton } from "./search/results";
import { isResults, type Currency } from "./search/state";

export type SearchParams = Record<string, string | string[] | undefined>;

export type CatalogVariant = {
  id: number;
  sku: string;
  available_quantity: number;
  price?: number | string;
  price_money: { local: { formatted: string; amount: number | string; currency: string } };
  specifications?: { name: string; value: string }[];
  product: { id: number; is_active: boolean; name: string; description: string | null; image_url: string | null; image_urls?: string[]; variant_count?: number; category_id?: number };
};
export type CatalogPage = {
  data: CatalogVariant[];
  meta: { current_page: number; last_page: number; total: number; per_page?: number };
};

async function loadBranch(stores: StoreOption[], storeSlug?: string, branchSlug?: string) {
  const store = storeSlug ? stores.find((item) => item.slug === storeSlug)
    : stores.find((item) => item.slug === "default") ?? stores[0];
  if (!store) return null;
  const branches = await laravel<StoreOption[]>("stores/" + store.id + "/branches");
  const branch = branchSlug ? branches.find((item) => item.slug === branchSlug)
    : branches.find((item) => item.slug === "main") ?? branches[0];
  return branch ? { store, branches, branch } : null;
}

export async function Catalog({ storeSlug, productId, searchParams }: {
  storeSlug?: string;
  productId?: string;
  searchParams: Promise<SearchParams>;
}) {
  const [params, locale] = await Promise.all([searchParams, getShopLocale()]);
  const { catalog: copy } = shopMessages(locale);
  const requestedBranch = typeof params.branch === "string" ? params.branch : undefined;
  const search = !productId && typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const categoryId = !productId && typeof params.category === "string" && /^[1-9]\d{0,14}$/.test(params.category)
    ? params.category : undefined;
  const page = typeof params.page === "string" && /^\d{1,5}$/.test(params.page) ? params.page : "1";
  const sort = params.sort === "price" || params.sort === "-price" ? params.sort : "";
  const stock = params.in_stock === "1";
  if (productId && !/^[1-9]\d{0,14}$/.test(productId)) notFound();

  let token = (await cookies()).get(customerCookie)?.value;
  let expired = false;
  let catalog: CatalogPage | null;
  let unit: Currency | undefined;
  let categories: CatalogCategory[] = [];
  let stores: StoreOption[];
  let context: Awaited<ReturnType<typeof loadBranch>>;
  let cart: Awaited<ReturnType<typeof getCart>> | undefined;
  const query = new URLSearchParams({ page: productId ? "1" : page, sort: productId ? "id" : sort || "-id" });
  if (!productId) {
    query.set("has_inventory", "1");
    query.set("group_by_product", "1");
    if (stock) query.set("in_stock", "1");
  }
  if (search) query.set("filter[search]", search);
  if (categoryId) query.set("filter[category_id]", categoryId);
  if (productId) {
    query.set("filter[product_id]", productId);
    query.set("include_images", "1");
  }
  let currencies = ["USD"];
  let currency = "USD";
  try {
    stores = await laravel<StoreOption[]>("stores");
    context = await loadBranch(stores, storeSlug, requestedBranch);
    if (context) {
      const base = { store: context.store.slug, branch: context.branch.slug };
      const choices = await laravel<{ data: Currency[] }>("currencies", { scope: base }).catch(() => null);
      currencies = ["USD", ...(choices?.data ?? []).map(({ code }) => code).filter((code) => code !== "USD")];
      currency = typeof params.currency === "string" && currencies.includes(params.currency) ? params.currency : "USD";
      const scope = { ...base, currency };
      if (token) {
        try {
          if (!await customerProfile(token, scope.store, scope.branch, currency)) token = undefined;
        } catch (error) {
          expired = error instanceof LaravelError && error.status === 401;
          token = undefined;
        }
      }
      if (!productId && isResults(params)) {
        const selected = choices?.data.find(item => item.code === currency);
        unit = selected && Number(selected.rate) > 0 && Number.isInteger(selected.decimal_places) ? selected
          : currency === "USD" ? { code: "USD", rate: "1", decimal_places: 2 } : undefined;
        catalog = null;
      } else {
        [catalog, categories, cart] = await Promise.all([
          laravel<CatalogPage>("publicproductVariants?" + query, { scope }),
          availableCategories(scope).catch(() => []),
          token ? getCart(scope, token).catch(() => undefined) : undefined,
        ]);
        if (productId && catalog.meta.last_page > 1) {
          const rest = await Promise.all(Array.from({ length: catalog.meta.last_page - 1 }, (_, index) => {
            const next = new URLSearchParams(query);
            next.set("page", String(index + 2));
            return laravel<CatalogPage>("publicproductVariants?" + next, { scope });
          }));
          catalog.data.push(...rest.flatMap((result) => result.data));
        }
      }
    } else {
      catalog = { data: [], meta: { current_page: 1, last_page: 1, total: 0 } };
    }
  } catch {
    return (
      <>
        <ShopHeader signedIn={!!token} locale={locale} />
        <main className="shell"><p className="empty" role="alert">{copy.unavailable}</p></main>
      </>
    );
  }

  if (expired) await expireSession(customerCookie);
  if (!context) {
    if (!productId && isResults(params)) return <main className="shell empty">
      <p role="alert">{locale === "ar" ? "المتجر أو الفرع غير متاح." : "This store or branch is unavailable."}</p>
      <Link className="text-link" href="/shop">{copy.browse}</Link>
    </main>;
    if (storeSlug || requestedBranch) notFound();
    return <><ShopHeader signedIn={!!token} locale={locale} /><main className="shell"><p className="empty">{copy.noBranches}</p></main></>;
  }

  const scope = { store: context.store.slug, branch: context.branch.slug, currency };
  if (!catalog) {
    return <CustomerDrawerProvider>
      <Suspense key={JSON.stringify([scope, params, locale])} fallback={<ResultsSkeleton locale={locale} />}>
        <SearchPage scope={scope} unit={unit} locale={locale} params={params} token={token}
          stores={stores} branches={context.branches} storeName={context.store.name} currencies={currencies} />
      </Suspense>
    </CustomerDrawerProvider>;
  }
  const section = productId ? "/products/" + productId : "";
  const showHero = !productId && !search && !categoryId && !stock && !sort && catalog.meta.current_page === 1 && catalog.data.length > 0;
  const categoryName = categories.find((category) => String(category.id) === categoryId)?.name;
  const catalogTitle = productId ? catalog.data[0]?.product.name ?? copy.productOptions
    : search ? copy.results : categoryName ?? copy.title;
  const Heading = showHero ? "h2" : "h1";
  const filters: Record<string, string> = { branch: scope.branch, currency, ...(search ? { q: search } : {}),
    ...(categoryId ? { category: categoryId } : {}), ...(sort ? { sort } : {}), ...(stock ? { in_stock: "1" } : {}) };
  function pageHref(target: number) {
    const navigation = new URLSearchParams({ ...filters, page: String(target) });
    return shopHref(scope.store, scope.branch, section, navigation);
  }

  const issue = token && selectionNotice(params.issue, locale);
  const notice = issue ? <p className="notice error selection-issue" role="alert">{issue}</p> : null;
  const header = (
    <ShopHeader scope={scope} name={context.store.name} signedIn={!!token} locale={locale}
      search={{ value: search, categoryId, suggest: true }} cartQuantity={cart?.total_quantity}
      catalogNavigation={{ categories, categoryId, allProductsCurrent: !categoryId && !section && !search }}
      guestProduct={productId} context={<ContextControl guest={!token} stores={stores} branches={context.branches} scope={scope}
        section={section} locale={locale} currencies={currencies} categoryId={categoryId} preserveVariant={!!productId} />} />
  );
  const navigation = { categories, categoryId, scope, stores, branches: context.branches,
    section, locale, searching: Boolean(search), currencies, signedIn: !!token };
  const listing = !productId && (
    <section id="products" aria-labelledby="products-title">
      <div className="catalog-heading">
        <div>
          <Heading id="products-title" className="catalog-title" dir="auto">{latinDigits(catalogTitle)}</Heading>
          <p className="muted">{search && <><bdi>{search}</bdi> · </>}{displayQuantity(catalog.meta.total, locale)} {locale === "ar" ? "نتيجة" : "results"}</p>
        </div>
        <Link className="button secondary" href={shopHref(scope.store, scope.branch, "", new URLSearchParams({ currency, sort: "-id" }))}>
          {locale === "ar" ? "الفرز والتصفية" : "Sort and filter"}
        </Link>
      </div>
      {(search || categoryId || sort || stock) && <div className="shop-active-filters">{Object.entries(filters).filter(([key]) => ["q", "category", "sort", "in_stock"].includes(key)).map(([key, value]) => {
        const next = new URLSearchParams(filters);
        next.delete(key);
        const label = key === "q" ? search : key === "category" ? categoryName ?? value : key === "in_stock" ? (locale === "ar" ? "المتوفر فقط" : "In stock") :
          (locale === "ar" ? (value === "price" ? "السعر تصاعدياً" : "السعر تنازلياً") : (value === "price" ? "Price ascending" : "Price descending"));
        return <Link key={key} className="button secondary" href={shopHref(scope.store, scope.branch, "", next)}><bdi>{label}</bdi> ×</Link>;
      })}<Link className="text-link" href={shopHref(scope.store, scope.branch, "", new URLSearchParams({ currency }))}>{copy.clearFilters}</Link></div>}
      {catalog.data.length ? (
        <div className="product-grid">
          {catalog.data.map((variant) =>
            <CustomerCard page={catalog.meta.current_page} key={variant.id} variant={variant} scope={scope} locale={locale} cart={token ? cart ?? null : undefined} />)}
        </div>
      ) : <p className="empty">{search ? copy.noMatches : copy.noStock}</p>}
      {catalog.meta.last_page > 1 && (
        <nav className="pagination" aria-label={copy.pagination}>
          {catalog.meta.current_page > 1 && <Link className="button secondary" href={pageHref(catalog.meta.current_page - 1)}>{copy.previous}</Link>}
          <span>{copy.page(displayQuantity(catalog.meta.current_page, locale), displayQuantity(catalog.meta.last_page, locale))}</span>
          {catalog.meta.current_page < catalog.meta.last_page && <Link className="button secondary" href={pageHref(catalog.meta.current_page + 1)}>{copy.next}</Link>}
        </nav>
      )}
    </section>
  );

  if (productId) {
    return <CustomerDrawerProvider>
      <CustomerDetails key={[scope.store, scope.branch, currency, productId].join(":")}
        header={header} notice={notice} navigation={navigation} productId={Number(productId)} variants={catalog.data}
        cart={cart} initialId={typeof params.variant === "string" ? Number(params.variant) : undefined} />
    </CustomerDrawerProvider>;
  }

  const identity = [scope.store, scope.branch, currency, locale, search, categoryId, page, sort, stock].join(":");
  return <CustomerDrawerProvider>
    <Suspense key={identity} fallback={<HomeSkeleton locale={locale} />}>
      <CustomerHome navigation={navigation} token={token} header={header} notice={notice} catalog={catalog} cart={token ? cart ?? null : undefined} showcase={showHero}>
        {listing}
      </CustomerHome>
    </Suspense>
  </CustomerDrawerProvider>;
}
