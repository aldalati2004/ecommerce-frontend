import type { ReactNode } from "react";
import Link from "next/link";
import { panelHref, type Page, type Section } from "./types";
import { panelTranslator } from "./panel-language";
import { displayDate, type ShopLocale } from "@/shared/i18n/locale";

const statusLabels: Record<string, string> = {
  pending: "بانتظار الدفع", awaiting_payment: "بانتظار الدفع", paid: "مدفوع", failed: "تعذّر الدفع",
  awaiting_verification: "بانتظار التحقق", awaiting_review: "للمراجعة", underpaid: "المبلغ ناقص",
  cancelled: "ملغى", unstarted: "بانتظار التجهيز", ready: "جاهز للشحن", shipped: "تم الشحن",
  out_for_delivery: "خرج للتسليم", delivered: "تم التسليم", active: "نشط", inactive: "غير نشط",
  requested: "طلب جديد", approved: "مقبول", rejected: "مرفوض", received: "تم الاستلام", refunded: "تم الاسترداد",
};

export function Status({ value, locale = "ar" }: { value: string; locale?: ShopLocale }) {
  let tone = "waiting";
  if (["paid", "delivered", "active"].includes(value)) tone = "positive";
  if (["underpaid", "cancelled", "failed", "inactive"].includes(value)) tone = "negative";
  return <span className="panel-status" data-tone={tone}>{statusLabel(value, locale)}</span>;
}

export function statusLabel(value: string, locale: ShopLocale) {
  return panelTranslator(locale)(statusLabels[value] ?? value);
}

export function amount(value: string | number, currency: string) {
  const [whole, fraction] = String(value).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return <bdi dir="ltr">{grouped}{fraction === undefined ? "" : "." + fraction} {currency}</bdi>;
}
export function date(value: string | null | undefined, locale: ShopLocale = "ar") {
  return value ? displayDate(value, locale) : "—";
}

export function Table({ title, headings, children, empty, locale = "ar", footer }: {
  title: string; headings: string[]; children: ReactNode; empty: boolean; locale?: ShopLocale; footer?: ReactNode;
}) {
  return (
    <section className={footer ? "inventory-results work-results" : "panel-card"}>
      <h2 className={footer ? "panel-visually-hidden" : undefined}>{title}</h2>
      {empty ? <p className="panel-empty">{panelTranslator(locale)("ما في سجلات بهالقسم حاليًا.")}</p> : (
        <div className="panel-table-wrap" tabIndex={0} role="region" aria-label={title}>
          <table><thead><tr>{headings.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{children}</tbody></table>
        </div>
      )}
      {footer}
    </section>
  );
}

export function Pages({ result, section, branch }: { result: Page<unknown>; section: Section; branch: string }) {
  const current = result.meta?.current_page ?? result.current_page ?? 1;
  const last = result.meta?.last_page ?? result.last_page ?? 1;
  if (last < 2 && current === 1) return null;
  return (
    <nav className="pagination" aria-label="صفحات النتائج">
      {current > 1 && <Link className="button secondary" href={panelHref(branch, section, Math.min(current - 1, last))}>السابق</Link>}
      <span className="muted">صفحة {current} من {last}</span>
      {current < last && <Link className="button secondary" href={panelHref(branch, section, current + 1)}>التالي</Link>}
    </nav>
  );
}

export function PanelIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    orders: "M4 5h16v16H4z M8 5V3h8v2 M8 10h8 M8 15h8",
    payments: "M3 5h18v14H3z M3 10h18 M7 15h4",
    invoices: "M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6",
    products: "M5 8h14l2 13H3z M8 8V7a4 4 0 0 1 8 0v1",
    inventory: "M12 3 3 8v9l9 5 9-5V8z M3 8l9 5 9-5 M12 13v9 M8 5l9 5",
    team: "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21v-2a6 6 0 0 1 12 0v2 M16 4a3 3 0 1 1 0 6 M17 14a5 5 0 0 1 5 5v2",
    store: "M3 9 5 4h14l2 5v2c0 2-3 3-4.5 1-1 2-3.5 2-4.5 0-1 2-3.5 2-4.5 0C6 14 3 13 3 11z M5 13v7h14v-7 M10 20v-4h4v4",
    branches: "M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M6 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M18 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M6 8v8c0-7 12-1 12-8",
    settings: "M5 6h14 M5 12h14 M5 18h14 M8 4v4 M15 10v4 M10 16v4",
    plus: "M12 5v14 M5 12h14",
    search: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M15 15l4 4",
    next: "M14 7l-5 5 5 5",
    back: "M10 7l5 5-5 5",
    check: "m5 12 4 4L19 6",
    exit: "M11 5H5v14h6 M10 12h10 M16 8l4 4-4 4",
    attention: "M12 4 2.5 20h19z M12 9v4 M12 16v.2",
    external: "M13 4h7v7 M20 4l-9 9 M17 13v7H4V7h7",
    close: "M6 6l12 12 M18 6 6 18",
    edit: "M5 15v4h4L20 8l-4-4z M13 7l4 4",
    menu: "M4 6h16 M4 12h16 M4 18h16",
    more: "M5 12h.1 M12 12h.1 M19 12h.1",
    bell: "M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z M10 20a2 2 0 0 0 4 0",
  };
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-icon={name}><path d={paths[name]} /></svg>;
}
