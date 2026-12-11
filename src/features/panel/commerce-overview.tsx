import Link from "next/link";
import { laravel, LaravelError, productImageUrl } from "@/shared/api/laravel";
import { panelSessionCookie } from "@/features/auth/session";
import { expireSession } from "@/features/auth/session-expired";
import { displayDate, displayPercent, displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { CommerceChart, CommerceSparkline, type CommercePoint } from "./commerce-chart";
import { amount, PanelIcon, statusLabel, Status } from "./display";
import { areaPaths } from "./operations-model";
import { panelTranslator } from "./panel-language";
import { ProductThumbnail } from "./product-thumbnail";

type Period = "today" | "7d" | "30d";
type Currency = "USD" | "SYP";
type Trend = { kind: "up" | "down"; percent: string } | { kind: "steady" | "no_baseline" | "missing" };
type Metric = "sales" | "orders" | "buyers" | "verification";
type Overview = {
  currency: Currency; period: Period;
  metrics: Record<Metric, [number | string | null, number | string | null]>;
  trends: Partial<Record<Metric, Trend>>;
  window: { from: string; to: string; previous_from: string; previous_to: string };
  series: CommercePoint[];
  recent_orders: { id: number; store: string; branch: string; status: string; total: string; total_local: string | null; currency_code: string }[];
  order_statuses: Record<string, number>;
  top_products: { id: number; name: string; units: number; image: string | null }[];
};
type Selection = { period: Period; currency: Currency; branch?: string };
export function overviewSelection(query: Record<string, unknown>): Omit<Selection, "branch"> {
  return { period: query.period === "today" || query.period === "30d" ? query.period : "7d", currency: query.currency === "SYP" ? "SYP" : "USD" };
}

const metricDetails: [Metric, string, string][] = [
  ["sales", "المبيعات المؤكدة", "payments"], ["orders", "الطلبات خلال الفترة", "orders"],
  ["buyers", "العملاء المشترون", "team"], ["verification", "حوالات بانتظار التحقق", "attention"],
];

function reportMoney(value: string | number, currency: Currency) {
  const [whole, raw] = String(value).split(".");
  const significant = raw?.replace(/0+$/, "") ?? "";
  const fraction = currency === "USD" ? significant.padEnd(2, "0") : significant;
  return amount(fraction ? whole + "." + fraction : whole, currency);
}

function metricTrend(trend: Trend | undefined, period: Period, locale: ShopLocale, owner = false) {
  const t = panelTranslator(locale);
  if (!trend || trend.kind === "missing") return t("المقارنة غير متاحة");
  if (trend.kind === "steady") return t("دون تغيّر");
  if (trend.kind === "no_baseline") return t(owner ? "لا توجد قيمة في الفترة السابقة" : "لم تُسجّل قيمة في الفترة السابقة");
  const compare = period === "today" ? "مقارنة بالوقت نفسه أمس" : period === "30d" ? "مقارنة بالـ30 يوم السابقة" : "مقارنة بالـ7 أيام السابقة";
  return "percent" in trend ? <><bdi className="trend-number" dir="ltr">{trend.kind === "up" ? "↑" : "↓"} {displayPercent(Number(trend.percent), locale, true)}</bdi> {t(compare)}</> : null;
}

export function OverviewFilters({ root, locale, selection, branch, store, branches }: {
  root: string; locale: ShopLocale; selection: Omit<Selection, "branch">; branch?: string; store?: string;
  branches?: { slug: string; name: string }[];
}) {
  const t = panelTranslator(locale);
  return <form action={root} method="get" className="commerce-filters" key={JSON.stringify([selection, store, branch])}>
    {store && <input type="hidden" name="store" value={store} />}
    {!!branches?.length && <label>{t("الفرع")}<select name="branch" defaultValue={branch ?? ""}>
      <option value="">{t("كل الفروع")}</option>{branches.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
    </select></label>}
    <label>{t("الفترة")}<select name="period" defaultValue={selection.period}>
      <option value="today">{t("اليوم حتى الآن")}</option><option value="7d">{t("آخر 7 أيام")}</option><option value="30d">{t("آخر 30 يوماً")}</option>
    </select></label>
    <label>{t("العملة")}<select name="currency" defaultValue={selection.currency} dir="ltr"><option>USD</option><option>SYP</option></select></label>
    <button className="button secondary" type="submit">{t("تطبيق")}</button>
  </form>;
}

const stateColors = ["#0e90b6", "#49bfdc", "#365fa1", "#cc9347", "#b85f72", "#649c8d"];

function Distribution({ statuses, locale }: { statuses: Overview["order_statuses"]; locale: ShopLocale }) {
  const t = panelTranslator(locale);
  const values = Object.entries(statuses).filter(([, count]) => count > 0);
  const total = values.reduce((sum, [, count]) => sum + Number(count), 0);
  let offset = 0;
  const stops = values.map(([, count], index) => {
    const start = offset;
    offset += (count / total) * 100;
    return stateColors[index % stateColors.length] + " " + start + "% " + offset + "%";
  });
  return <section className="commerce-card commerce-lower"><h2>{t("توزيع الطلبات حسب الحالة")}</h2>
    {total ? <div className="commerce-distribution">
      <div className="commerce-donut" aria-hidden="true" style={{ background: "conic-gradient(" + stops.join(",") + ")" }}><strong>{displayQuantity(total, locale)}</strong></div>
      <ul>{values.map(([status, count], index) => <li key={status}>
        <i aria-hidden="true" style={{ backgroundColor: stateColors[index % stateColors.length] }} /><span>{statusLabel(status, locale)}</span>
        <bdi dir="ltr">{displayQuantity(Number(count), locale)} · {displayPercent(count / total * 100, locale)}</bdi>
      </li>)}</ul>
    </div> : <p className="muted">{t("ما في طلبات بهالفترة.")}</p>}
  </section>;
}

export async function CommerceOverview({ token, locale, area, store, branch, selection, retry, directoryStoreCount }: {
  token: string; locale: ShopLocale; area: "owner" | "manager"; store?: string; branch?: string;
  selection: Omit<Selection, "branch">; retry: string; directoryStoreCount?: number;
}) {
  const t = panelTranslator(locale);
  const params = new URLSearchParams(selection);
  if (store) params.set("store_slug", store);
  if (branch) params.set("branch_slug", branch);
  let data: Overview | undefined;
  try {
    data = await laravel<Overview>("admin/overview?" + params, { token });
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(panelSessionCookie[area]);
  }
  if (!data && directoryStoreCount !== undefined) return <div className="owner-directory-metrics">
    <div><span>{t("المتاجر")}</span><strong>{displayQuantity(directoryStoreCount, locale)}</strong><small>{t("العدد الحالي لكل المتاجر")}</small></div>
    <div role="alert"><span>{t("تعذّر تحميل الإحصائيات.")}</span><a className="text-link" href={retry}>{t("إعادة المحاولة")}</a></div>
  </div>;
  if (!data) return <div className="commerce-card"><p role="alert">{t("تعذّر تحميل الإحصائيات.")}</p>
    <a className="text-link" href={retry}>{t("إعادة المحاولة")}</a></div>;
  const report = data;
  if (directoryStoreCount !== undefined) {
    const [orders] = report.metrics.orders;
    const [sales] = report.metrics.sales;
    return <section className="owner-directory-metrics" aria-label={t("ملخّص المتاجر")}>
      <div><span>{t("المتاجر")}</span><strong>{displayQuantity(directoryStoreCount, locale)}</strong><small>{t("العدد الحالي لكل المتاجر")}</small></div>
      <div><span>{t("الطلبات خلال الفترة")}</span>
        <strong>{orders === null ? "—" : displayQuantity(Number(orders), locale)}</strong>
        <small data-tone={report.trends.orders?.kind}>{metricTrend(report.trends.orders, report.period, locale, true)}</small></div>
      <div className="owner-directory-sales">
        <div><span>{t("المبيعات المؤكدة")} · <bdi>{report.currency}</bdi></span>
          <strong>{sales === null ? "—" : reportMoney(sales, report.currency)}</strong>
          <small data-tone={report.trends.sales?.kind}>{metricTrend(report.trends.sales, report.period, locale, true)}</small></div>
        <CommerceSparkline series={report.series} />
      </div>
    </section>;
  }
  const drill = (key: Metric) => {
    if (!store || !branch || key === "buyers") return null;
    const params = new URLSearchParams({ store, branch, unit: key === "orders" ? "orders" : "payments",
      report: selection.period, currency: selection.currency, reportStore: store, reportBranch: branch });
    if (key === "orders") {
      params.set("filter[created_from]", report.window.from);
      params.set("filter[created_to]", report.window.to);
    } else if (key === "sales") {
      params.set("filter[paid_from]", report.window.from);
      params.set("filter[paid_to]", report.window.to);
      params.set("filter[status]", "paid");
      params.set("filter[currency_code]", report.currency);
    } else params.set("filter[verification_status]", "awaiting_verification");
    return areaPaths[area] + "?" + params;
  };
  const owner = area === "owner";
  const longerPeriod = new URLSearchParams({ ...selection, period: "30d" });
  if (store) longerPeriod.set("store", store);
  if (branch) longerPeriod.set("branch", branch);
  return <div className="commerce-overview">
    <div className="commerce-period-note">
      <span>{t("الفترة المعروضة")}</span> <bdi>{displayDate(report.window.from, locale)} – {displayDate(report.period === "today" ? report.window.to : new Date(Date.parse(report.window.to) - 1000).toISOString(), locale)}</bdi>
    </div>
    <div className="commerce-metrics">
      {metricDetails.map(([key, title, icon]) => {
        const [value] = report.metrics[key];
        const trend = report.trends[key];
        const comparison = key === "orders" || key === "sales";
        const href = drill(key);
        const body = <><span className="commerce-metric-label"><span><PanelIcon name={icon} /></span>{t(title)}</span>
          <strong>{value === null ? "—" : key === "sales" ? reportMoney(value, report.currency) : <bdi>{displayQuantity(Number(value), locale)}</bdi>}</strong>
          {(!owner || comparison || key === "verification") && <small
            data-tone={(key === "sales" || (owner && comparison)) && trend?.kind === "up" ? "good" :
              (key === "sales" || (owner && comparison)) && trend?.kind === "down" ? "bad" : undefined}>
            {key === "verification" && value !== null ? t("حالياً") : metricTrend(trend, report.period, locale, owner)}</small>}</>;
        return href ? <Link key={key} className="commerce-card commerce-metric" href={href}>{body}</Link>
          : <div key={key} className="commerce-card commerce-metric">{body}</div>;
      })}
    </div>
    <CommerceChart series={report.series} currency={report.currency} locale={locale}
      owner={owner} longerPeriodHref={owner && selection.period !== "30d" ? "/panel/owner?" + longerPeriod : undefined} />
    <div className="commerce-lower-row">
      <section className="commerce-card commerce-lower"><h2>{t("آخر الطلبات")}</h2>
        {report.recent_orders.length ? <ul className="commerce-list">{report.recent_orders.map((order) => {
          const path = areaPaths[area] + "?" + new URLSearchParams({ store: order.store, branch: order.branch, unit: "orders", record: String(order.id),
            report: selection.period, currency: selection.currency, ...(store ? { reportStore: store } : {}), ...(branch ? { reportBranch: branch } : {}) });
          return <li key={order.id}><Link className="work-record-link" href={path}><bdi>#{order.id}</bdi></Link>
            {amount(order.total_local ?? order.total, order.currency_code)}<Status value={order.status} locale={locale} /></li>;
        })}</ul> : <p className="muted">{t("ما في طلبات بهالفترة.")}</p>}
      </section>
      <section className="commerce-card commerce-lower"><h2>{t("الأكثر مبيعاً")}</h2>
        {report.top_products.length ? <ul className="commerce-leaders">{report.top_products.map((item) => <li key={item.id}>
          <ProductThumbnail source={productImageUrl(item.image)} /><div><bdi>{item.name}</bdi>
            <progress max={report.top_products[0].units} value={item.units} aria-label={item.name} /></div><bdi>{displayQuantity(item.units, locale)}</bdi>
        </li>)}</ul> : <p className="muted">{t("ما في مبيعات مؤكدة بهالفترة.")} <bdi>{report.currency}</bdi></p>}
      </section>
      <Distribution statuses={report.order_statuses} locale={locale} />
    </div>
  </div>;
}
