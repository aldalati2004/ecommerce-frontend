import Link from "next/link";
import type { ShopScope } from "@/shared/api/laravel";
import { displayDate, type ShopLocale } from "@/shared/i18n/locale";
import { moneyLabel, paymentLabel } from "@/features/checkout/copy";
import { customerShopHref } from "./navigation";
import { AccountRetry } from "./retry";
import { NotificationRead } from "./notification-controls";

export type PaymentEntry = {
  id: number; sale_order_id: number; payment_method_name: string | null; payment_method: { name: string } | null;
  status: string; created_at: string; paid_at?: string | null; currency_code: string | null; amount: string | number;
};
type Notification = { id: number; title: string; message: string; order_id: number | null; read_at: string | null; created_at: string };
export type NotificationPage = { data: Notification[]; unread_count: number; current_page: number; last_page: number };

export function PaymentHistory({ data, scope, locale }: { data: PaymentEntry[] | null; scope: ShopScope; locale: ShopLocale }) {
  const ar = locale === "ar";
  return <section className="customer-account-card account-section">
    <h2>{ar ? "المدفوعات" : "Payments"}</h2>
    {data === null ? <><p role="alert">{ar ? "تعذّر تحميل المدفوعات." : "Payments could not be loaded."}</p><AccountRetry locale={locale} /></>
      : data.length === 0 ? <p>{ar ? "لا توجد دفعات بعد." : "No payments yet."}</p>
      : <ul className="account-invoice-list">{data.toSorted((a, b) => b.id - a.id).map((payment) => <li key={payment.id}>
        <div>
          <strong><bdi>#{payment.id}</bdi> · {payment.payment_method_name ?? payment.payment_method?.name ?? (ar ? "طريقة دفع غير متاحة" : "Payment method unavailable")}</strong>
          <p>{paymentLabel(payment.status, locale)} · <bdi>{displayDate(payment.paid_at ?? payment.created_at, locale)}</bdi></p>
          <p><bdi>{payment.currency_code ? moneyLabel(payment.amount, payment.currency_code) : String(payment.amount)}</bdi></p>
        </div>
        {payment.sale_order_id > 0 && <Link href={customerShopHref(scope, "/orders/" + payment.sale_order_id)} className="text-link">
          {ar ? "عرض الطلب" : "View order"} <bdi>#{payment.sale_order_id}</bdi>
        </Link>}
      </li>)}</ul>}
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
            <strong>{notice.title}</strong>
            <p>{notice.message}</p>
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
