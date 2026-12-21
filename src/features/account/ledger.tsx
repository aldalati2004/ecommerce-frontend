import Link from "next/link";
import type { ShopScope } from "@/shared/api/laravel";
import { displayDate, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { checkoutCopy, moneyLabel } from "@/features/checkout/copy";
import { listedPayment } from "@/features/checkout/payment-data";
import { paymentName } from "@/features/checkout/payment-state";
import type { CustomerOrder } from "@/features/checkout/order-types";
import { purchaseDetail, type AccountInvoice, type OrderSummary } from "./data";
import { refundSummary } from "./refund-summary";
import { fulfillmentState, statusText } from "./order-state";
import { customerShopHref } from "./navigation";
import { AccountRetry } from "./retry";
import { NotificationRead } from "./notification-controls";

export type PaymentEntry = NonNullable<CustomerOrder["payment"]> & {
  id: number; sale_order_id: number; created_at: string; paid_at?: string | null; amount: string | number;
};
type Notification = { id: number; title: string; message: string; order_id: number | null; read_at: string | null; created_at: string };
export type NotificationPage = { data: Notification[]; unread_count: number; current_page: number; last_page: number };

type HistoryProps = {
  data: PaymentEntry[] | null; orders: OrderSummary[] | null; invoices: AccountInvoice[] | null;
  scope: ShopScope; token: string; locale: ShopLocale; page: number;
};

export async function PaymentHistory({ data, orders, invoices, scope, token, locale, page }: HistoryProps) {
  const ar = locale === "ar";
  const copy = checkoutCopy(locale);
  const byOrder = new Map(orders?.map(order => [order.id, order]));
  const byInvoice = new Map(invoices?.map(invoice => [invoice.sale_order_id, invoice]));
  // The API returns the entire ledger. Bound the extra verification and refund reads to visible rows.
  const size = 6;
  const pages = Math.max(1, Math.ceil((data?.length ?? 0) / size));
  const current = Math.min(page, pages);
  const href = (index: number) => customerShopHref(scope, "/account", { view: "payments", page: String(index) });
  const rows = await Promise.all((data ?? []).toSorted((a, b) => b.id - a.id)
    .slice((current - 1) * size, current * size).map(async payment => {
      const id = payment.sale_order_id;
      const order = byOrder.get(id);
      const status = order?.status;
      const { state, complete, transfer } = await listedPayment(scope, token, id, status ?? "unavailable", payment);
      const invoice = byInvoice.get(id) ?? transfer?.invoice;
      const reference = transfer?.transfer_reference ?? payment.transfer_reference;
      const currency = payment.currency_code;
      const date = payment.paid_at ?? payment.created_at;
      // Returns require delivery. Keep the detail fallback if the order list failed.
      const canReturn = !order || ["delivered", "returned"].includes(fulfillmentState(order));
      const detail = payment.status === "paid" && canReturn ? await purchaseDetail(scope, token, id) : null;
      const refund = currency && detail ? refundSummary(detail.returns ?? [], payment, currency) : null;
      const orderUrl = customerShopHref(scope, "/orders/" + id, { from: "payments" });
      return <li key={payment.id} data-payment-id={payment.id}>
        <div>
          <strong>{paymentName(payment, locale)} · <bdi>#{payment.id}</bdi></strong>
          <p className="muted"><time dateTime={date}>{displayDate(date, locale)}</time></p>
          {reference && <p>{copy.reference} · <bdi dir="ltr">{latinDigits(reference)}</bdi></p>}
          {refund && currency && <p>{ar ? "المسترد" : "Refunded"} · <bdi dir="ltr">{moneyLabel(refund.refunded, currency)}</bdi></p>}
        </div>
        <div className="history-amount">
          <strong><bdi dir="ltr">{currency ? moneyLabel(payment.amount, currency) : latinDigits(String(payment.amount))}</bdi></strong>
          <span className="account-order-status" data-status={state}>{statusText(state, locale)}</span>
        </div>
        <div className="history-links">
          <Link href={orderUrl} className="text-link">{ar ? "عرض الطلب" : "View order"} <bdi>#{id}</bdi></Link>
          {complete && <Link href={orderUrl + "#payment"} className="button secondary">{ar ? "إتمام الدفع" : "Complete payment"}</Link>}
          {invoice && <Link href={customerShopHref(scope, "/invoices/" + invoice.id)} className="text-link">{copy.invoice} · <bdi>{latinDigits(invoice.invoice_number)}</bdi></Link>}
        </div>
      </li>;
    }));
  return <section className="customer-account-card account-section">
    <h2>{ar ? "المدفوعات" : "Payments"}</h2>
    {data === null ? <><p role="alert">{ar ? "تعذّر تحميل المدفوعات." : "Payments could not be loaded."}</p><AccountRetry locale={locale} /></>
      : !rows.length ? <p>{ar ? "لا توجد دفعات بعد." : "No payments yet."}</p> : <>
        {(!orders || !invoices) && <><p role="alert">{copy.loadError}</p><AccountRetry locale={locale} /></>}
        <ul className="account-invoice-list payment-history">{rows}</ul>
        {pages > 1 && <nav className="checkout-links" aria-label={ar ? "صفحات الدفعات" : "Payment pages"}>
          {current > 1 && <Link className="text-link" href={href(current - 1)}>{ar ? "السابق" : "Previous"}</Link>}
          <bdi>{current} / {pages}</bdi>
          {current < pages && <Link className="text-link" href={href(current + 1)}>{ar ? "التالي" : "Next"}</Link>}
        </nav>}
      </>}
  </section>;
}

export function NotificationInbox({ data, scope, locale }: { data: NotificationPage | null; scope: ShopScope; locale: ShopLocale }) {
  const ar = locale === "ar";
  const pageHref = (page: number) => customerShopHref(scope, "/account", { view: "notifications", page: String(page) });
  return <section className="customer-account-card account-section">
    <h2>{ar ? "الإشعارات" : "Notifications"}</h2>
    {data === null ? <><p role="alert">{ar ? "تعذّر تحميل الإشعارات." : "Notifications could not be loaded."}</p><AccountRetry locale={locale} /></> : <>
      <p data-unread-count={data.unread_count}>{ar ? "غير مقروءة" : "Unread"} · <bdi>{data.unread_count}</bdi></p>
      {data.unread_count > 0 && <NotificationRead scope={scope} id={null} label={ar ? "تعليم الكل كمقروء" : "Mark all as read"} />}
      {data.data.length === 0 ? <p>{ar ? "لا توجد إشعارات في هذه الصفحة." : "No notifications on this page."}</p>
        : <ul className="account-invoice-list">{data.data.map((notice) => <li key={notice.id} data-unread={!notice.read_at}>
          <div>
            <strong>{latinDigits(notice.title)}</strong>
            <p>{latinDigits(notice.message)}</p>
            <p className="muted"><bdi>{displayDate(notice.created_at, locale)}</bdi> · {notice.read_at ? (ar ? "مقروء" : "Read") : (ar ? "جديد" : "Unread")}</p>
            {notice.order_id && notice.order_id > 0 && <Link className="text-link" href={customerShopHref(scope, "/orders/" + notice.order_id)}>
              {ar ? "عرض الطلب" : "View order"} <bdi>#{notice.order_id}</bdi>
            </Link>}
          </div>
          {!notice.read_at && <NotificationRead scope={scope} id={notice.id} label={ar ? "تعليم كمقروء" : "Mark as read"} />}
        </li>)}</ul>}
      {data.last_page > 1 && <nav className="checkout-links" aria-label={ar ? "صفحات الإشعارات" : "Notification pages"}>
        {data.current_page > 1 && <Link href={pageHref(data.current_page - 1)}>{ar ? "السابق" : "Previous"}</Link>}
        <bdi>{data.current_page} / {data.last_page}</bdi>
        {data.current_page < data.last_page && <Link href={pageHref(data.current_page + 1)}>{ar ? "التالي" : "Next"}</Link>}
      </nav>}
    </>}
  </section>;
}
