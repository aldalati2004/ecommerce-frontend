import { expireSession } from "@/features/auth/session-expired";
import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { customerCookie } from "@/features/auth/session";
import { accountCopy } from "@/features/account/copy";
import { accountHref, customerShopHref } from "@/features/account/navigation";
import type { SearchParams } from "@/features/catalog/catalog";
import { checkoutCopy, moneyLabel, paymentLabel } from "@/features/checkout/copy";
import type { CustomerOrder, ShamCashState } from "@/features/checkout/order-types";
import { OrderReceipt } from "@/features/checkout/order-receipt";
import { OrderControls } from "@/features/checkout/order-controls";
import { PaymentRefresh, TransferForm } from "@/features/checkout/payment-controls";
import { displayCurrencyCode, isSlug, shopHref } from "@/features/store-context/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { displayQuantity } from "@/shared/i18n/locale";
import { ShopHeader } from "@/shared/layout/shop-header";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = {
  params: Promise<{ storeSlug: string; orderId: string }>;
  searchParams: Promise<SearchParams>;
};

async function OrderContent({ params, searchParams }: Props) {
  const [{ storeSlug, orderId }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const token = jar.get(customerCookie)?.value;
  if (!token) redirect("/login");
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch) || !/^[1-9]\d{0,14}$/.test(orderId)) notFound();
  const scope = { store: storeSlug, branch };
  const navigationScope = { ...scope, currency: displayCurrencyCode(query.currency) };
  const { back, invoices } = accountCopy(locale);
  const backHref = query.from === "account" ? accountHref(navigationScope)
    : query.from === "invoices" ? accountHref(navigationScope, "invoices") : customerShopHref(navigationScope, "/orders");
  const backLabel = query.from === "account" ? back : query.from === "invoices" ? invoices : checkoutCopy(locale).orders;
  const copy = checkoutCopy(locale);
  const path = "my-orders/" + orderId;
  const options = { scope, token };
  let order: CustomerOrder | null = null;
  let transfer: ShamCashState | null = null;
  let isShamCash = false;

  try {
    order = await laravel<CustomerOrder>(path, options);
    isShamCash = (order.payment?.payment_method_code ?? order.payment?.payment_method?.code) === "sham_cash";
    if (isShamCash) transfer = await laravel<ShamCashState>(path + "/sham-cash", options);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie, customerShopHref(navigationScope, "/orders/" + orderId));
    if (error instanceof LaravelError && error.status === 404 && !order) notFound();
  }

  const invoice = order?.invoice ?? transfer?.invoice ?? null;
  const paymentCode = order?.payment?.payment_method_code ?? order?.payment?.payment_method?.code;
  const paymentName = order?.payment?.payment_method_name ?? order?.payment?.payment_method?.name;
  const cash = paymentCode === "cash" || (!paymentCode && paymentName?.toLowerCase() === "cash");
  const paymentStatus = order?.status === "cancelled" ? "cancelled"
    : transfer?.verification_status ?? order?.payment?.status ?? order?.status ?? "pending";
  const orderStatus = transfer?.order_status ?? order?.status ?? "pending";
  const qrSrc = transfer?.qr_image_url ? shopHref(scope.store, scope.branch, "/orders/" + orderId + "/qr") : null;
  const refreshing = order?.status === "pending" && !invoice;

  return (
    <>
      <ShopHeader scope={navigationScope} signedIn locale={locale} />
      <main className="shell checkout-page">
        <Link className="text-link" href={backHref}>{backLabel}</Link>
        <h1>{copy.orderTitle(displayQuantity(Number(orderId), locale))}</h1>
        {!order ? <p className="empty" role="alert">{copy.loadError}</p> : (
          <div className="order-layout">
            <section className="checkout-card order-payment" aria-labelledby="payment-status-heading">
              <h2 id="payment-status-heading">{copy.paymentStatus}</h2>
              <dl className="receipt-metadata" aria-live="polite">
                <div><dt>{copy.payment}</dt>
                  <dd>{isShamCash ? copy.sham : cash ? copy.cash : paymentName}</dd>
                </div>
                <div><dt>{copy.orderStatus}</dt><dd>{paymentLabel(orderStatus, locale)}</dd></div>
                <div><dt>{copy.paymentStatus}</dt><dd data-payment-status>{paymentLabel(paymentStatus, locale)}</dd></div>
                {transfer?.transfer_reference && <div><dt>{copy.reference}</dt><dd><bdi>{transfer.transfer_reference}</bdi></dd></div>}
              </dl>
              {isShamCash && !transfer && <p className="notice error" role="alert">{copy.loadError}</p>}
              {cash && paymentStatus === "pending" && <p>{copy.cashPending}</p>}
              {transfer && paymentStatus === "awaiting_payment" && (
                <>
                  <p className="transfer-amount">{copy.amountDue} <strong><bdi>{moneyLabel(transfer.amount, transfer.currency_code)}</bdi></strong></p>
                  <TransferForm scope={scope} orderId={Number(orderId)} locale={locale} qrSrc={qrSrc} />
                </>
              )}
              {transfer && paymentStatus === "awaiting_verification" && <p>{copy.reviewing}</p>}
              {transfer?.review && paymentStatus !== "cancelled" && (
                <div className="notice error transfer-review" role="status">
                  <p>{transfer.review.message}</p>
                  <dl className="receipt-metadata">
                    <div><dt>{copy.amountDue}</dt><dd><bdi>{moneyLabel(transfer.review.required_amount, transfer.review.required_currency)}</bdi></dd></div>
                    <div><dt>{copy.received}</dt><dd><bdi>{moneyLabel(transfer.review.received_amount, transfer.review.received_currency)}</bdi></dd></div>
                    {transfer.review.shortfall !== null && (
                      <div><dt>{copy.shortfall}</dt><dd data-shortfall><bdi>{moneyLabel(transfer.review.shortfall, transfer.review.required_currency)}</bdi></dd></div>
                    )}
                  </dl>
                </div>
              )}
              {refreshing && <PaymentRefresh locale={locale} />}
              {invoice ? <Link className="text-link" href={customerShopHref(navigationScope, "/invoices/" + invoice.id)}>{copy.invoice}</Link> :
                <p className="muted">{locale === "ar" ? "تظهر الفاتورة بعد تأكيد الدفع." : "The invoice appears after payment is confirmed."}</p>}
              <OrderControls key={JSON.stringify([order.can_cancel, order.can_return, order.returns?.length])} order={order} scope={navigationScope} locale={locale} />
            </section>
            <OrderReceipt order={order} invoice={invoice} locale={locale} />
          </div>
        )}
      </main>
    </>
  );
}

export default function OrderPage(props: Props) {
  return <Suspense fallback={<ShopLoading />}><OrderContent {...props} /></Suspense>;
}
