"use client";

import Link from "next/link";
import { useState } from "react";
import { displayDate, displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { panelTranslator } from "./panel-language";

export type CommercePoint = { date: string; orders: number | null; sales: string | null };

export function CommerceSparkline({ series }: { series: CommercePoint[] }) {
  if (!series.length || series.some((point) => point.sales === null)) return null;
  const values = series.map(({ sales }) => Number(sales));
  const max = Math.max(...values, 1);
  const y = (value: number) => 83 - value / max * 67;
  const points = values.length === 1 ? `1,${y(values[0])} 99,${y(values[0])}` :
    values.map((value, index) => `${1 + index / (values.length - 1) * 98},${y(value)}`).join(" ");
  return <svg className="owner-sales-sparkline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <polygon points={points + " 99,100 1,100"} className="chart-area" />
    <polyline points={points} className="chart-line" vectorEffect="non-scaling-stroke" />
  </svg>;
}

export function CommerceChart({ series, currency, locale, owner, longerPeriodHref }: {
  series: CommercePoint[]; currency: string; locale: ShopLocale; owner?: boolean; longerPeriodHref?: string;
}) {
  const t = panelTranslator(locale);
  const hasSales = series.some((point) => point.sales !== null);
  const hasOrders = series.some((point) => point.orders !== null);
  const [metric, setMetric] = useState<"orders" | "sales">(hasOrders ? "orders" : "sales");
  const [active, setActive] = useState<number | null>(null);
  const values = series.flatMap((point, index) => point[metric] === null && owner ? [] :
    [{ date: point.date, value: Number(point[metric] ?? 0), index }]);
  const max = Math.max(...values.map(({ value }) => value), 0);
  const scale = max > 0 ? 10 ** Math.floor(Math.log10(max)) : 1;
  const top = owner && metric === "orders" ? Math.max(4, Math.ceil(max / 4) * 4) : max > 0 ? Math.ceil(max / scale) * scale : 1;
  const x = (index: number) => series.length < 2 ? 50 : 1 + 98 * index / (series.length - 1);
  const y = (value: number) => 95 - (value / top) * 87;
  const points = values.map(({ value, index }) => x(index) + "," + y(value)).join(" ");
  const interval = Math.max(1, Math.ceil((series.length - 1) / 5));
  const title = metric === "orders" ? t("الطلبات خلال الفترة") : t("المبيعات المؤكدة");
  const currencyLabel = owner && locale === "ar" ? (currency === "SYP" ? "ليرة سورية" : "دولار أمريكي") : currency;
  const ordersLabel = owner && locale === "en" ? "Number of orders" : "عدد الطلبات";
  const shortDate = (value: string) => displayDate(value + "T12:00:00Z", locale, { day: "numeric", month: "short" });
  const detailDate = (value: string) => owner ? displayDate(value + "T12:00:00Z", locale) : shortDate(value);
  const valueLabel = (value: number) => new Intl.NumberFormat(locale === "ar" ? "ar-SY" : "en", {
    numberingSystem: "latn", maximumFractionDigits: metric === "orders" && owner ? 0 : 4,
  }).format(value) + (metric === "sales" ? " " + currencyLabel : "");
  const point = active === null ? undefined : values.find(({ index }) => index === active);
  return <section className="commerce-chart commerce-card" data-owner-chart={owner || undefined} aria-label={title}>
    <header><div><h2>{title}</h2><p>{metric === "sales" ? currencyLabel : ordersLabel}</p></div>
      {hasOrders && hasSales && <div className="chart-options" aria-label={t("وحدة الرسم")}>
        {(["orders", "sales"] as const).map((key) => <button key={key} type="button" aria-pressed={metric === key}
          onClick={() => { setMetric(key); setActive(null); }}>{key === "orders" && owner && locale === "en" ? "Orders" : t(key === "orders" ? "الطلبات" : "المبيعات")}</button>)}
      </div>}
    </header>
    {max === 0 ? <div className="chart-empty">
      <p>{t(owner && !values.length ? "بيانات هذا المخطط غير متاحة." : "ما في حركة مسجّلة بهالفترة.")}</p>
      {longerPeriodHref && values.length > 0 && <Link className="button secondary" href={longerPeriodHref} scroll={false}>{t("عرض آخر 30 يوماً")}</Link>}
    </div> : <div className="chart-grid" dir="ltr">
      <div className="chart-ticks" aria-hidden="true">{[top, top * .75, top * .5, top * .25, 0].map((tick, index) =>
        <span key={tick} style={{ top: 8 + index * (87 / 4) + "%" }}>{displayQuantity(metric === "orders" ? Math.round(tick) : tick, locale)}</span>)}</div>
      <div className="chart-plot" onPointerLeave={owner ? (event) => {
        if (event.pointerType === "mouse" && !event.currentTarget.contains(document.activeElement)) setActive(null);
      } : undefined}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {[8, 29.75, 51.5, 73.25, 95].map((row) => <line key={row} x1="0" x2="100" y1={row} y2={row} vectorEffect="non-scaling-stroke" className="chart-guide" />)}
          {values.length > 1 && <><polygon points={points + ` ${x(values.at(-1)!.index)},95 ${x(values[0].index)},95`} className="chart-area" /><polyline points={points} vectorEffect="non-scaling-stroke" className="chart-line" /></>}
          {values.length === 1 && <line x1={Math.max(1, x(values[0].index) - 7)} x2={Math.min(99, x(values[0].index) + 7)} y1={y(values[0].value)} y2={y(values[0].value)} vectorEffect="non-scaling-stroke" className="chart-line" />}
        </svg>
        {values.map(({ date, value, index }, position) => <button
          key={date} type="button" className="chart-target"
          style={{ left: (position / values.length) * 100 + "%", width: 100 / values.length + "%" }}
          aria-label={detailDate(date) + (owner && locale === "ar" ? "، " : ", ") + valueLabel(value)} aria-pressed={active === index}
          tabIndex={index === (active ?? values.at(-1)?.index) ? 0 : -1}
          onPointerEnter={() => setActive(index)} onClick={() => setActive(index)} onFocus={() => setActive(index)}
          onKeyDown={(event) => {
            if (event.key === "Escape") { setActive(null); return; }
            if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
            event.preventDefault();
            const sibling = event.key === "ArrowRight" ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling;
            if (sibling instanceof HTMLButtonElement) sibling.focus();
          }} />)}
        {point && <><span className="chart-marker" style={{ left: x(point.index) + "%", top: y(point.value) + "%" }} />
          <div className="chart-tooltip" role="status" dir={locale === "ar" ? "rtl" : "ltr"} style={{ left: owner
            ? `clamp(4.5rem, ${x(point.index)}%, calc(100% - 4.5rem))` : Math.min(83, Math.max(17, x(point.index))) + "%" }}>
            <span>{detailDate(point.date)}</span><strong><bdi dir={owner ? undefined : "ltr"}>{valueLabel(point.value)}</bdi></strong>
          </div></>}
      </div>
      <div className="chart-dates" aria-hidden="true">{series.map((point, index) => (index % interval === 0 || index === series.length - 1) &&
        <span key={point.date} style={{ left: x(index) + "%" }}>{shortDate(point.date)}</span>)}</div>
    </div>}
  </section>;
}
