import { expireSession } from "@/features/auth/session-expired";
import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { customerCookie } from "@/features/auth/session";
import { customerShopHref } from "@/features/account/navigation";
import type { SearchParams } from "@/features/catalog/catalog";
import { checkoutCopy, moneyLabel } from "@/features/checkout/copy";
import { AccountRetry } from "@/features/account/retry";
import { listedPayment } from "@/features/checkout/payment-data";
import { OrderBadges } from "@/features/account/order-progress";
import type { OrderSummary } from "@/features/account/data";
import type { PaymentEntry } from "@/features/account/ledger";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { displayQuantity, latinDigits } from "@/shared/i18n/locale";
import { AccountHeader } from "@/features/account/account-header";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<SearchParams> };

async function OrdersContent({ params, searchParams }: Props) {
  const [{ storeSlug }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const token = jar.get(customerCookie)?.value;
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch)) notFound();
  const scope = { store: storeSlug, branch, currency: displayCurrencyCode(query.currency) };
  const destination = customerShopHref(scope, "/orders");
  if (!token) redirect("/login?" + new URLSearchParams({ continue: destination }));
  const copy = checkoutCopy(locale);
  let orders: OrderSummary[] | null = null;
  const statuses = new Map<number, Awaited<ReturnType<typeof listedPayment>>>();
  try {
    const [history, payments] = await Promise.all([
      laravel<OrderSummary[]>("my-orders", { scope, token }),
      laravel<{ payment: PaymentEntry[] }>("paymentuser", { scope, token }).catch(() => null),
    ]);
    orders = history.toSorted((first, second) => second.id - first.id);
    if (Array.isArray(payments?.payment)) {
      const records = new Map(payments.payment.toSorted((a, b) => a.id - b.id).map(p => [p.sale_order_id, p]));
      await Promise.all(orders.map(async order => {
        const record = records.get(order.id);
        if (record) statuses.set(order.id, await listedPayment(scope, token, order.id, order.status, record));
      }));
    }
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie, destination);
    if (error instanceof LaravelError && error.status === 404) notFound();
  }

  return (
    <>
      <AccountHeader scope={scope} locale={locale} />
      <main className="shell checkout-page">
        <Link className="text-link" href={customerShopHref(scope, "/cart")}>{copy.back}</Link>
        <h1>{copy.orders}</h1>
        {!orders ? <><p className="empty" role="alert">{copy.loadError}</p><AccountRetry locale={locale} /></> : !orders.length ? (
          <p className="empty">{copy.emptyOrders}</p>
        ) : (
          <ul className="checkout-card order-list">
            {orders.map((order) => (
              <li key={order.id}>
                <Link href={customerShopHref(scope, "/orders/" + order.id)}>
                  <div>
                    <strong>{copy.orderTitle(displayQuantity(order.id, locale))}</strong>
                    <OrderBadges order={order} payment={statuses.get(order.id)?.state} locale={locale} />
                  </div>
                  <div className="history-amount"><bdi dir="ltr">{latinDigits(moneyLabel(order.total_local ?? order.total, order.total_local == null ? "USD" : order.currency_code))}</bdi>
                    {statuses.get(order.id)?.complete && <strong className="text-link">{locale === "ar" ? "إتمام الدفع" : "Complete payment"}</strong>}
                  </div>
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
