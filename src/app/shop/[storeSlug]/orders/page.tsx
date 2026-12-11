import { expireSession } from "@/features/auth/session-expired";
import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { customerCookie } from "@/features/auth/session";
import { customerShopHref } from "@/features/account/navigation";
import type { SearchParams } from "@/features/catalog/catalog";
import { checkoutCopy, moneyLabel, paymentLabel } from "@/features/checkout/copy";
import type { CustomerOrder } from "@/features/checkout/order-types";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { displayQuantity } from "@/shared/i18n/locale";
import { ShopHeader } from "@/shared/layout/shop-header";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<SearchParams> };
type OrderSummary = Pick<CustomerOrder, "id" | "status" | "total" | "total_local" | "currency_code" | "created_at">;

async function OrdersContent({ params, searchParams }: Props) {
  const [{ storeSlug }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const token = jar.get(customerCookie)?.value;
  if (!token) redirect("/login");
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch)) notFound();
  const scope = { store: storeSlug, branch, currency: displayCurrencyCode(query.currency) };
  const copy = checkoutCopy(locale);
  let orders: OrderSummary[] | null = null;
  try {
    orders = (await laravel<OrderSummary[]>("my-orders", { scope, token })).toSorted((first, second) => second.id - first.id);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie);
    if (error instanceof LaravelError && error.status === 404) notFound();
  }

  return (
    <>
      <ShopHeader scope={scope} signedIn locale={locale} />
      <main className="shell checkout-page">
        <Link className="text-link" href={customerShopHref(scope, "/cart")}>{copy.back}</Link>
        <h1>{copy.orders}</h1>
        {!orders ? <p className="empty" role="alert">{copy.loadError}</p> : !orders.length ? (
          <p className="empty">{copy.emptyOrders}</p>
        ) : (
          <ul className="checkout-card order-list">
            {orders.map((order) => (
              <li key={order.id}>
                <Link href={customerShopHref(scope, "/orders/" + order.id)}>
                  <div>
                    <strong>{copy.orderTitle(displayQuantity(order.id, locale))}</strong>
                    <p className="muted">{paymentLabel(order.status, locale)}</p>
                  </div>
                  <bdi>{moneyLabel(order.total_local ?? order.total, order.currency_code)}</bdi>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}

export default function OrdersPage(props: Props) {
  return <Suspense fallback={<ShopLoading />}><OrdersContent {...props} /></Suspense>;
}
