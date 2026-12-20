import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { customerShopHref } from "@/features/account/navigation";
import { getCart, type Cart } from "@/features/cart/api";
import { moneyLabel } from "@/features/checkout/copy";
import { ContextControl } from "@/features/store-context/context-control";
import type { StoreOption } from "@/features/store-context/context-picker";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { ShopHeader } from "@/shared/layout/shop-header";
import type { SearchParams } from "../catalog";
import { availableCategories } from "../categories";
import { CustomerHome } from "../home/customer-home";
import { ProductCard } from "../home/product-card";
import { brandDirectory, results } from "./data";
import { Filters, Sorting } from "./filters";
import { clearFacets, filterCount, parseSearch, resultsHref, searchQuery, type Currency, type Facet, type Search } from "./state";
import "./search.css";

type Props = {
  locale: ShopLocale; scope: ShopScope; params: SearchParams; token?: string; unit?: Currency;
  stores: StoreOption[]; branches: StoreOption[]; storeName: string; currencies: string[];
};
type Controls = Pick<Props, "locale" | "scope" | "unit"> & { state: Search; categories: Facet[] | null; brands: Facet[] | null };

export function ResultsSkeleton({ locale }: Pick<Props, "locale">) {
  return <div className="shell discovery-loading" role="status">
    <span className="visually-hidden">{shopMessages(locale).common.waiting}</span>
    <div /><div className="product-grid">{Array.from({ length: 8 }, (_, i) => <div key={i} />)}</div>
  </div>;
}

function Chips({ state, locale, scope, categories, brands }: Controls) {
  if (!filterCount(state)) return null;
  const ar = locale === "ar";
  const { catalog } = shopMessages(locale);
  const chips: { label: string; changes: Partial<Search> }[] = [];
  for (const key of ["category", "brand"] as const) {
    const list = key === "category" ? categories : brands;
    for (const id of state[key]) {
      const label = list?.find(facet => String(facet.id) === id)?.name;
      chips.push({ label: label ? latinDigits(label) : (ar ? "خيار غير متاح" : "Unavailable option"),
        changes: { [key]: state[key].filter(value => value !== id) } });
    }
  }
  if (state.price_min || state.price_max) {
    const price = (value: string) => moneyLabel(value, scope.currency ?? "USD");
    const label = state.price_min && state.price_max
      ? price(state.price_min).split(" ")[0] + " – " + price(state.price_max)
      : state.price_min ? "≥ " + price(state.price_min) : "≤ " + price(state.price_max);
    chips.push({ label, changes: { price_min: "", price_max: "" } });
  }
  if (state.in_stock) chips.push({ label: ar ? "المتوفر فقط" : "In stock only", changes: { in_stock: false } });
  return <div className="discovery-chips">
    {chips.map(({ label, changes }) => <Link key={JSON.stringify(changes)} href={resultsHref(scope, state, changes)} prefetch={false}
      aria-label={(ar ? "إزالة " : "Remove ") + label}><bdi>{label}</bdi><span aria-hidden="true">×</span></Link>)}
    <Link className="text-link" href={resultsHref(scope, state, clearFacets)} prefetch={false}>{catalog.clearFilters}</Link>
  </div>;
}

async function Results({ invalid, cart, ...props }: Controls & { invalid: boolean; cart?: Cart | null }) {
  const { scope, locale, state, categories, unit } = props;
  const ar = locale === "ar";
  const { catalog } = shopMessages(locale);
  const response = await results(scope, state, unit).catch(() => null);
  if (!response) return <div className="empty discovery-empty" role="alert">
    <h1>{ar ? "تعذّر تحميل النتائج" : "Could not load results"}</h1>
    <a className="button secondary" href={resultsHref(scope, state, { page: state.page })}>{ar ? "إعادة المحاولة" : "Try again"}</a>
    <Link href={customerShopHref(scope)} className="text-link">{catalog.browse}</Link>
  </div>;
  const { data, meta, brands } = response;
  if (state.page > meta.last_page) redirect(resultsHref(scope, state, {}));
  const category = state.category.length === 1 ? categories?.find(c => String(c.id) === state.category[0]) : null;
  const pageHref = (page: number) => resultsHref(scope, state, { page });
  const title = state.q ? (ar ? "نتائج البحث عن" : "Results for") : category ? latinDigits(category.name) : catalog.allProducts;
  const hasFilters = filterCount(state) > 0;
  const firstPage = Math.max(1, Math.min(state.page - 2, meta.last_page - 4));
  return <section className="discovery" aria-labelledby="discovery-title">
    <nav className="discovery-path" aria-label={ar ? "مسار التصفح" : "Breadcrumb"}>
      <Link href={customerShopHref(scope)}>{ar ? "الرئيسية" : "Home"}</Link>
      <span aria-hidden="true">{ar ? "‹" : "›"}</span>
      <span aria-current="page">{state.q ? catalog.results : catalog.allProducts}</span>
    </nav>
    <div className="discovery-title">
      <h1 id="discovery-title"><bdi>{title}</bdi>{state.q && <> “<bdi>{latinDigits(state.q)}</bdi>”</>}</h1>
      <p role="status"><strong>{displayQuantity(meta.total, locale)}</strong> {ar ? "نتيجة" : meta.total === 1 ? "result" : "results"}</p>
    </div>
    <Sorting scope={scope} locale={locale} state={state} />
    <Filters {...props} />
    <div className="discovery-content">
      {invalid && <p role="alert" className="notice error">{ar ? "تم تجاهل نطاق السعر غير الصحيح." : "Invalid price range was ignored."}</p>}
      <Chips {...props} />
      {data.length ? <div className="product-grid">
        {data.map(variant => <ProductCard key={variant.product.id} variant={variant} locale={locale} scope={scope}
          page={meta.current_page} brandLabel={brands?.get(variant.product.id)} cart={cart} />)}
      </div> : <div className="discovery-empty">
        <svg aria-hidden="true" width="52" height="52" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="13" cy="13" r="10" /><path d="m21 21 8 8M9 13h8" />
        </svg>
        <h2>{hasFilters ? (ar ? "لا توجد منتجات تطابق هذه الفلاتر" : "No products match these filters") : catalog.noMatches}</h2>
        <Link className="button primary" href={customerShopHref(scope)}>{ar ? "متابعة التسوّق" : "Continue shopping"}</Link>
        <div>{categories?.slice(0, 4).map(c => <Link key={c.id} className="text-link" prefetch={false}
          href={customerShopHref(scope, "", { category: String(c.id) })}><bdi>{latinDigits(c.name)}</bdi></Link>)}</div>
      </div>}
      {meta.last_page > 1 && <nav className="discovery-pages" aria-label={catalog.pagination}>
        {state.page > 1 && <Link href={pageHref(state.page - 1)} aria-label={catalog.previous} prefetch={false}>{ar ? "→" : "←"}</Link>}
        {Array.from({ length: Math.min(5, meta.last_page) }, (_, i) => firstPage + i).map(n =>
          <Link key={n} href={pageHref(n)} aria-current={n === state.page ? "page" : undefined} prefetch={false}>{n}</Link>)}
        {state.page < meta.last_page && <Link href={pageHref(state.page + 1)} aria-label={catalog.next} prefetch={false}>{ar ? "←" : "→"}</Link>}
      </nav>}
    </div>
  </section>;
}

export async function SearchPage({ locale, scope, params, unit, token, stores, branches, storeName, currencies }: Props) {
  const { state, invalid } = parseSearch(params, unit);
  const [categories, brands, cart] = await Promise.all([
    availableCategories(scope).catch(() => null),
    brandDirectory(scope).catch(() => null),
    token ? getCart(scope, token).catch(() => null) : null,
  ]);
  const categoryId = state.category.join(",") || undefined;
  const navigation = { categories: categories ?? [], categoryId, scope, stores, branches, section: "",
    locale, searching: Boolean(state.q), currencies, signedIn: !!token };
  const header = <ShopHeader scope={scope} name={storeName} signedIn={!!token} locale={locale}
    search={{ value: state.q, categoryId, suggest: true }} cartQuantity={cart?.total_quantity}
    catalogNavigation={{ categories: categories ?? [], categoryId, allProductsCurrent: !state.q && !categoryId }}
    context={<ContextControl guest={!token} stores={stores} branches={branches} scope={scope} section="" locale={locale}
      currencies={currencies} resultsQuery={searchQuery(state)} />} />;
  return <CustomerHome header={header} navigation={navigation} token={token} showcase={false}>
    <Suspense fallback={<ResultsSkeleton locale={locale} />}>
      <Results scope={scope} locale={locale} unit={unit} categories={categories} brands={brands} state={state} invalid={invalid} cart={token ? cart : undefined} />
    </Suspense>
  </CustomerHome>;
}
