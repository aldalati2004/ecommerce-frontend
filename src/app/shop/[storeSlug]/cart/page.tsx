import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { BuyAgain } from "@/features/account/buy-again";
import type { OrderSummary } from "@/features/account/data";
import { customerShopHref } from "@/features/account/navigation";
import { selectionNotice } from "@/features/auth/selection";
import { customerCookie } from "@/features/auth/session";
import { expireSession } from "@/features/auth/session-expired";
import { getCart, type Cart } from "@/features/cart/api";
import { ShoppingCart } from "@/features/cart/cart-controls";
import type { SearchParams } from "@/features/catalog/catalog";
import { availableCategories } from "@/features/catalog/categories";
import { CustomerHome } from "@/features/catalog/home/customer-home";
import { ContextControl } from "@/features/store-context/context-control";
import type { StoreOption } from "@/features/store-context/context-picker";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import { getShopLocale } from "@/shared/i18n/current-locale";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { laravel, LaravelError, productImageUrl, type ShopScope } from "@/shared/api/laravel";
import { CustomerDrawerProvider } from "@/shared/layout/customer-account-drawer";
import { ShopHeader } from "@/shared/layout/shop-header";
import "@/features/cart/cart.css";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<SearchParams> };

// Cartuser omits brands. Resolve each distinct product only once, in bounded groups.
async function brandsFor(cart: Cart, scope: ShopScope) {
  const ids = new Set(cart.items.flatMap(item => item.product && item.variant ? [item.product.id] : []));
  const products = Array.from(ids);
  const labels: Record<number, string> = {};
  for (let i = 0; i < products.length; i += 4) {
    await Promise.all(products.slice(i, i + 4).map(async id => {
      const product = await laravel<{ brand?: { name: string; is_active?: boolean } | null }>(
        "productsPublic/" + id, { scope }).catch(() => null);
      if (product?.brand && product.brand.is_active !== false) labels[id] = product.brand.name;
    }));
  }
  return labels;
}

async function PreviousPurchases({ scope, token, locale }: { scope: ShopScope; token: string; locale: ShopLocale }) {
  const orders = await laravel<OrderSummary[]>("my-orders", { scope, token }).catch(() => null);
  return Array.isArray(orders) && orders.length
    ? <BuyAgain orders={orders} scope={scope} token={token} locale={locale} /> : null;
}

async function CartContent({ params, searchParams }: Props) {
  const [{ storeSlug }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const token = jar.get(customerCookie)?.value;
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch)) notFound();
  const scope = { store: storeSlug, branch, currency: displayCurrencyCode(query.currency) };
  const destination = customerShopHref(scope, "/cart");
  if (!token) redirect("/login?" + new URLSearchParams({ continue: destination }));

  const [cart, stores, choices, categories] = await Promise.all([
    getCart(scope, token).catch(async error => {
      if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie, destination);
      if (error instanceof LaravelError && error.status === 404) notFound();
      return null;
    }),
    laravel<StoreOption[]>("stores").catch(() => []),
    laravel<{ data: { code: string }[] }>("currencies", { scope }).catch(() => null),
    availableCategories(scope).catch(() => []),
  ]);
  const store = stores.find(option => option.slug === scope.store);
  const [branches, brands] = await Promise.all([
    store ? laravel<StoreOption[]>("stores/" + store.id + "/branches").catch(() => []) : [],
    cart ? brandsFor(cart, scope) : {},
  ]);
  if (cart?.currency && cart.currency !== scope.currency && displayCurrencyCode(cart.currency) !== scope.currency) {
    redirect(customerShopHref({ ...scope, currency: displayCurrencyCode(cart.currency) }, "/cart"));
  }
  const currencies = [...new Set(["USD", ...(choices?.data ?? []).map(c => c.code), scope.currency])];
  const navigation = { categories, scope, stores, branches, section: "/cart", locale, currencies, signedIn: true, searching: false };
  const header = <ShopHeader scope={scope} name={store?.name} signedIn locale={locale} cartQuantity={cart?.total_quantity}
    search={{ value: "", suggest: true }} catalogNavigation={{ categories, allProductsCurrent: false }}
    context={store && branches.length > 0 && <ContextControl scope={scope} stores={stores} branches={branches}
      locale={locale} currencies={currencies} section="/cart" storeSection="/cart" />} />;
  const copy = shopMessages(locale).cart;
  const status = query.status === "added" ? copy.added : query.status === "stock" ? copy.stockChanged
    : query.status === "check" ? copy.checkAddition : selectionNotice(query.issue, locale);
  return <CustomerDrawerProvider>
    <CustomerHome navigation={navigation} token={token} header={header} showcase={false}>
      {cart ? <ShoppingCart key={JSON.stringify([scope, locale])} scope={scope} locale={locale} brands={brands}
        added={query.status === "added"} status={status} cart={{ ...cart, items: cart.items.map(item => ({
          ...item, product: item.product && { ...item.product, image_url: productImageUrl(item.product.image_url) },
        })) }} /> : <div className="basket-empty" role="alert">
        <h1>{copy.title}</h1><p>{copy.loadFailed}</p>
        <a className="button basket-action" href={destination}>{locale === "ar" ? "إعادة المحاولة" : "Try again"}</a>
      </div>}
      {cart?.items.length === 0 && <Suspense fallback={null}>
        <PreviousPurchases scope={scope} token={token} locale={locale} />
      </Suspense>}
    </CustomerHome>
  </CustomerDrawerProvider>;
}

export default function CartPage(props: Props) {
  return <Suspense fallback={<div className="shell basket-loading loading" role="status">
    <span className="visually-hidden" lang="ar">جارٍ تحميل السلة</span>
    <span className="visually-hidden" lang="en">Loading cart</span>
    <div /><div /><div />
  </div>}><CartContent {...props} /></Suspense>;
}
