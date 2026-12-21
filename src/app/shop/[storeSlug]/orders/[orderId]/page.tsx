import { createHash } from "node:crypto";
import { expireSession, sessionLogin } from "@/features/auth/session-expired";
import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { customerCookie } from "@/features/auth/session";
import { OrderProgress } from "@/features/account/order-progress";
import { PaymentReadProvider, PaymentRefresh } from "@/features/checkout/payment-controls";
import { accountCopy } from "@/features/account/copy";
import { accountHref, customerShopHref } from "@/features/account/navigation";
import type { SearchParams } from "@/features/catalog/catalog";
import { checkoutCopy } from "@/features/checkout/copy";
import type { CustomerOrder, ShamCashState } from "@/features/checkout/order-types";
import { OrderReceipt } from "@/features/checkout/order-receipt";
import { PaymentPanel } from "@/features/checkout/payment-panel";
import { checkoutPaymentCode, type PaymentMethod } from "@/features/checkout/types";
import { missingCashAmount } from "@/features/checkout/order-eligibility";
import { methodCode, paymentRevision, paymentView } from "@/features/checkout/payment-state";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { displayQuantity } from "@/shared/i18n/locale";
import { AccountHeader } from "@/features/account/account-header";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = {
  params: Promise<{ storeSlug: string; orderId: string }>;
  searchParams: Promise<SearchParams>;
};

async function OrderContent({ params, searchParams }: Props) {
  const [{ storeSlug, orderId }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const token = jar.get(customerCookie)?.value;
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch) || !/^[1-9]\d{0,14}$/.test(orderId)) notFound();
  const scope = { store: storeSlug, branch };
  const navigationScope = { ...scope, currency: displayCurrencyCode(query.currency) };
  if (!token) redirect(sessionLogin(customerShopHref(navigationScope, "/orders/" + orderId)));
  const { back, invoices, payments } = accountCopy(locale);
  const backHref = query.from === "payments" ? accountHref(navigationScope, "payments") : query.from === "account" ? accountHref(navigationScope)
    : query.from === "invoices" ? accountHref(navigationScope, "invoices") : customerShopHref(navigationScope, "/orders");
  const backLabel = query.from === "payments" ? payments : query.from === "account" ? back : query.from === "invoices" ? invoices : checkoutCopy(locale).orders;
  const copy = checkoutCopy(locale);
  const path = "my-orders/" + orderId;
  const options = { scope, token };
  let order: CustomerOrder | null = null;
  let cashId: number | undefined;
  let transfer: ShamCashState | null = null;

  try {
    order = await laravel<CustomerOrder>(path, options);
    if (missingCashAmount(order)) {
      const methods = await laravel<PaymentMethod[]>("paymeth", options);
      cashId = methods.find(method => checkoutPaymentCode(method) === "cash")?.id;
    }
    if (methodCode(order.payment) === "sham_cash") {
      const latest = await laravel<ShamCashState>(path + "/sham-cash", options);
      // The cashier may have confirmed between the two reads. Never show a stale zero next to a new invoice.
      if (latest.verification_status === "paid" && order.payment?.status !== "paid") {
        order = await laravel<CustomerOrder>(path, options);
      }
      transfer = latest;
    }
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie, customerShopHref(navigationScope, "/orders/" + orderId));
    if (error instanceof LaravelError && error.status === 404 && !order) notFound();
  }

  const invoice = order?.invoice ?? transfer?.invoice ?? null;
  const view = order && paymentView(order.status, order.payment, transfer);
  // Keep the draft in this page's memory across failed reads. Never send the cookie to the client.
  const editorKey = createHash("sha256").update(JSON.stringify([token, storeSlug, branch, orderId])).digest("hex");

  return (
    <PaymentReadProvider key={editorKey} scope={navigationScope} orderId={Number(orderId)} snapshot={{
      missing: !order || (view?.method === "sham_cash" && !transfer),
      revision: paymentRevision(order, transfer), sham: view?.method === "sham_cash", poll: !!view?.poll,
      editable: !!(view?.complete || view?.correct), previous: transfer?.transfer_reference ?? null,
    }}>
      <AccountHeader scope={navigationScope} locale={locale} />
      <main className="shell checkout-page">
        <Link className="text-link" href={backHref}>{backLabel}</Link>
        <h1>{copy.orderTitle(displayQuantity(Number(orderId), locale))}</h1>
        {!order ? <><p className="empty" role="alert">{copy.loadError}</p><PaymentRefresh locale={locale} /></> : (
          <div className="customer-order-detail">
            <OrderProgress order={order} locale={locale} />
            <div className="order-layout">
              <PaymentPanel order={order} cashId={cashId} transfer={transfer} scope={navigationScope} locale={locale} />
              <OrderReceipt order={order} invoice={invoice} locale={locale} />
            </div>
          </div>
        )}
      </main>
    </PaymentReadProvider>
  );
}

export default function OrderPage(props: Props) {
  return <Suspense fallback={<ShopLoading />}><OrderContent {...props} /></Suspense>;
}
