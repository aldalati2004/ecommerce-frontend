import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { laravel, productImageUrl, type ShopScope } from "@/shared/api/laravel";
import { ShopHeader } from "@/shared/layout/shop-header";
import { CustomerDrawerProvider } from "@/shared/layout/customer-account-drawer";
import { customerCookie } from "@/features/auth/session";
import { AddItemForm } from "@/features/cart/add-item-form";
import { getCart } from "@/features/cart/api";
import type { StoreOption } from "@/features/store-context/context-picker";
import { ContextControl } from "@/features/store-context/context-control";
import { shopHref } from "@/features/store-context/navigation";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { CatalogNavigation } from "./catalog-navigation";
import { availableCategories, type CatalogCategory } from "./categories";
import { CatalogHero } from "./catalog-hero";
import { ProductOptions } from "./product-options";
import { ProductFulfillment } from "./product-fulfillment";
import { CatalogFilters } from "./catalog-filters";
import { CatalogImage } from "./catalog-image";

export type SearchParams = Record<string, string | string[] | undefined>;

type CatalogVariant = {
  id: number;
  sku: string;
  available_quantity: number;
  price_money: { local: { formatted: string } };
  specifications?: { name: string; value: string }[];
  product: { id: number; name: string; description: string | null; image_url: string | null; image_urls?: string[]; variant_count?: number; category_id?: number };
};
type CatalogPage = {
  data: CatalogVariant[];
  meta: { current_page: number; last_page: number; total: number };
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

function ProductCard({ variant, scope, locale }: {
  variant: CatalogVariant; scope: ShopScope; locale: ShopLocale;
}) {
  const { product } = variant;
  const { catalog, cart } = shopMessages(locale);
  const image = productImageUrl(product.image_url);
  const inStock = variant.available_quantity > 0;
  const details = shopHref(scope.store, scope.branch, "/products/" + product.id, new URLSearchParams({ currency: scope.currency ?? "USD", variant: String(variant.id) }));
  return (
    <article className="product-card">
      <Link href={details} className="product-media" aria-label={product.name}>
        <CatalogImage source={image} name={product.name} width={480} height={330} />
      </Link>
      <div className="product-body">
        <div className="product-heading">
          <h2 dir="auto"><Link href={details}>{product.name}</Link></h2>
          <span className={inStock ? "stock" : "stock stock-empty"}>
            <span aria-hidden="true" />
            {inStock ? catalog.available(displayQuantity(variant.available_quantity, locale)) : catalog.outOfStock}
          </span>
        </div>
        <p className="price"><bdi dir="ltr">{latinDigits(variant.price_money.local.formatted)}</bdi></p>
        {(product.variant_count ?? 1) > 1 ? <Link href={details} className="button secondary shop-options-link">{locale === "ar" ? "اختر الخيارات" : "Choose options"}</Link> : inStock ? (
          <AddItemForm key={scope.branch + ":" + variant.id} scope={scope} variantId={variant.id}
            available={variant.available_quantity} locale={locale} quantityPicker={false} />
        ) : <button className="button secondary sold-out-action" type="button" disabled>{cart.add}</button>}
      </div>
    </article>
  );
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

  const token = (await cookies()).get(customerCookie)?.value;
  const signedIn = Boolean(token);
  let catalog: CatalogPage;
  let categories: CatalogCategory[] = [];
  let stores: StoreOption[];
  let context: Awaited<ReturnType<typeof loadBranch>>;
  let cartQuantity: number | undefined;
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
      const choices = await laravel<{ data: { code: string }[] }>("currencies", { scope: base }).catch(() => null);
      currencies = ["USD", ...(choices?.data ?? []).map(({ code }) => code).filter((code) => code !== "USD")];
      currency = typeof params.currency === "string" && currencies.includes(params.currency) ? params.currency : "USD";
      const scope = { ...base, currency };
      [catalog, categories, cartQuantity] = await Promise.all([
        laravel<CatalogPage>("publicproductVariants?" + query, { scope }),
        availableCategories(scope).catch(() => []),
        token ? getCart(scope, token).then((cart) => cart.total_quantity).catch(() => undefined) : undefined,
      ]);
      if (productId && catalog.meta.last_page > 1) {
        const rest = await Promise.all(Array.from({ length: catalog.meta.last_page - 1 }, (_, index) => {
          const next = new URLSearchParams(query);
          next.set("page", String(index + 2));
          return laravel<CatalogPage>("publicproductVariants?" + next, { scope });
        }));
        catalog.data.push(...rest.flatMap((result) => result.data));
      }
    } else {
      catalog = { data: [], meta: { current_page: 1, last_page: 1, total: 0 } };
    }
  } catch {
    return (
      <>
        <ShopHeader signedIn={signedIn} locale={locale} />
        <main className="shell"><p className="empty" role="alert">{copy.unavailable}</p></main>
      </>
    );
  }

  if (!context) {
    if (storeSlug || requestedBranch) notFound();
    return <><ShopHeader signedIn={signedIn} locale={locale} /><main className="shell"><p className="empty">{copy.noBranches}</p></main></>;
  }

  const scope = { store: context.store.slug, branch: context.branch.slug, currency };
  const section = productId ? "/products/" + productId : "";
  const showHero = !productId && !search && !categoryId && !stock && !sort && catalog.meta.current_page === 1 && catalog.data.length > 0;
  const featuredVariant = showHero
    ? catalog.data.find((variant) => variant.available_quantity > 0 && productImageUrl(variant.product.image_url))
    : undefined;
  const featuredPhoto = featuredVariant ? productImageUrl(featuredVariant.product.image_url) : null;
  const featured = featuredVariant && featuredPhoto ? {
    name: featuredVariant.product.name,
    image: featuredPhoto,
    price: featuredVariant.price_money.local.formatted,
    href: shopHref(scope.store, scope.branch, "/products/" + featuredVariant.product.id, new URLSearchParams({ currency })),
    categoryHref: featuredVariant.product.category_id ? shopHref(scope.store, scope.branch, "", new URLSearchParams({ category: String(featuredVariant.product.category_id), currency })) : undefined,
    category: categories.find(({ id }) => id === featuredVariant.product.category_id)?.name,
  } : undefined;
  const categoryName = categories.find((category) => String(category.id) === categoryId)?.name;
  if (productId && !catalog.data.length && catalog.meta.current_page === 1) notFound();
  const catalogTitle = productId ? catalog.data[0]?.product.name ?? copy.productOptions
    : search ? copy.results : categoryName ?? copy.title;
  const Heading = showHero && featured ? "h2" : "h1";
  const filters: Record<string, string> = { branch: scope.branch, currency, ...(search ? { q: search } : {}),
    ...(categoryId ? { category: categoryId } : {}), ...(sort ? { sort } : {}), ...(stock ? { in_stock: "1" } : {}) };
  const first = catalog.data[0]?.product;
  function pageHref(target: number) {
    const navigation = new URLSearchParams({ ...filters, page: String(target) });
    return shopHref(scope.store, scope.branch, section, navigation);
  }

  return (
    <CustomerDrawerProvider>
      <ShopHeader scope={scope} name={context.store.name} signedIn={signedIn} locale={locale}
        search={{ value: search, categoryId }} cartQuantity={cartQuantity}
        catalogNavigation={{ categories, categoryId, allProductsCurrent: !categoryId && !section && !search }}
        context={signedIn ? <ContextControl stores={stores} branches={context.branches} scope={scope}
          section={section} locale={locale} currencies={currencies} categoryId={categoryId} /> : undefined} />
      <CatalogNavigation categories={categories} categoryId={categoryId} scope={scope} stores={stores}
        branches={context.branches} section={section} locale={locale} searching={Boolean(search)} currencies={currencies} signedIn={signedIn} />
      <main className={["shell", "catalog", productId && "catalog-detail", signedIn && "catalog-customer"].filter(Boolean).join(" ")}>
        {showHero && <CatalogHero locale={locale} featured={featured} />}
        {productId && first ? <>
          <Link className="text-link shop-detail-back" href={shopHref(scope.store, scope.branch, "", new URLSearchParams({ currency }))}>{copy.back}</Link>
          <ProductOptions name={first.name} description={first.description} locale={locale} scope={scope}
            fulfillment={<ProductFulfillment scope={scope} locale={locale} />}
            initialId={typeof params.variant === "string" ? Number(params.variant) : undefined}
            options={catalog.data.map((entry) => ({
              id: entry.id, sku: entry.sku, quantity: entry.available_quantity, price: entry.price_money.local.formatted,
              photos: [...new Set([entry.product.image_url, ...(entry.product.image_urls ?? [])].map(productImageUrl).filter((photo): photo is string => !!photo))],
              specs: entry.specifications ?? [],
            }))} />
        </> :
        <section id="products" aria-labelledby="products-title">
          <div className="catalog-heading">
            <div>
              <Heading id="products-title" className="catalog-title" dir="auto">{catalogTitle}</Heading>
              <p className="muted">{search && <><bdi>{search}</bdi> · </>}{displayQuantity(catalog.meta.total, locale)} {locale === "ar" ? "نتيجة" : "results"}</p>
            </div>
            <CatalogFilters action={shopHref(scope.store)} query={filters} locale={locale} />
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
              {catalog.data.map((variant) => <ProductCard key={variant.id} variant={variant} scope={scope} locale={locale} />)}
            </div>
          ) : <p className="empty">{search ? copy.noMatches : copy.noStock}</p>}
          {catalog.meta.last_page > 1 && (
            <nav className="pagination" aria-label={copy.pagination}>
              {catalog.meta.current_page > 1 && <Link className="button secondary" href={pageHref(catalog.meta.current_page - 1)}>{copy.previous}</Link>}
              <span>{copy.page(displayQuantity(catalog.meta.current_page, locale), displayQuantity(catalog.meta.last_page, locale))}</span>
              {catalog.meta.current_page < catalog.meta.last_page && <Link className="button secondary" href={pageHref(catalog.meta.current_page + 1)}>{copy.next}</Link>}
            </nav>
          )}
        </section>}
      </main>
    </CustomerDrawerProvider>
  );
}
