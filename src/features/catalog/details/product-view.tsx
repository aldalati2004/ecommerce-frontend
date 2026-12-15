"use client";

import { useState, type ReactNode } from "react";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import type { ProductOption } from "../product-options";
import { attributes, choose, dimensions, matches, swatch } from "./variants";
import { Gallery } from "./gallery";
import { Availability, Purchase } from "./purchase";

export type Option = ProductOption & { productId: number; limit: number; inCart: number };

export function ProductView({ options, initialId, name, category, brand, locale, description, scope, fulfillment, cartReady }: {
  options: Option[]; initialId?: number; name: string; category: string | null; brand: string | null;
  locale: ShopLocale; description: string | null; scope: ShopScope; fulfillment: ReactNode; cartReady: boolean;
}) {
  const ar = locale === "ar";
  const { catalog } = shopMessages(locale);
  const groups = dimensions(options);
  const rows = options.map(option => attributes(option, groups));
  const [selection, setSelection] = useState(() => ({
    id: initialId ?? options.find(o => o.quantity > 0)?.id ?? options[0].id,
    partial: [] as string[],
  }));
  const item = options.find(o => o.id === selection.id);
  const values = item ? attributes(item, groups) : selection.partial;
  const photos = (item ?? options[0]).photos;
  const facts = [
    ...(brand ? [{ name: ar ? "العلامة التجارية" : "Brand", value: brand }] : []),
    ...(category ? [{ name: ar ? "القسم" : "Category", value: category }] : []),
  ];
  const specs = item?.specs ?? [];
  const highlights = specs.filter(spec => !groups.some(group => group.name === spec.name)).slice(0, 3);
  const needsChoice = !item && !values.length;

  function select(id: number, partial: string[] = []) {
    setSelection({ id, partial });
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("variant", String(id));
    else url.searchParams.delete("variant");
    window.history.replaceState(null, "", url);
  }
  function pick(index: number, value: string) {
    const next = choose(rows, values, index, value);
    const exact = next.length === groups.length ? options.find((_, i) => matches(rows[i], next)) : undefined;
    select(exact?.id ?? 0, next);
  }

  return <article>
    <div className="pd-grid">
      <div className="pd-title">
        {brand && <strong className="pd-brand"><bdi>{brand}</bdi></strong>}
        <h1><bdi>{name}</bdi></h1>
        {item?.sku && <p className="pd-sku">{ar ? "رمز المنتج" : "SKU"} <bdi dir="ltr">{item.sku}</bdi></p>}
      </div>
      <Gallery key={JSON.stringify(photos)} photos={photos} name={name} locale={locale} />
      <div className="pd-info">
        <div className="pd-pricing" aria-live="polite">
          {item ? <>
            <strong className="pd-price" dir="ltr">{item.price}</strong>
            <Availability option={item} locale={locale} />
          </> : <p className="muted">{needsChoice
            ? (ar ? "الصنف المطلوب غير متاح. اختر صنفاً آخر." : "This option is unavailable. Choose another.")
            : (ar ? "أكمل اختيار المواصفات لعرض السعر والتوفّر." : "Finish choosing options to see price and availability.")}</p>}
        </div>
        {!!highlights.length && <dl className="pd-highlights">
          {highlights.map(({ name, value }, i) => <div key={i}><dt><bdi>{name}</bdi></dt><dd><bdi>{value}</bdi></dd></div>)}
        </dl>}
        {groups.map(({ name, values: choices }, index) => <fieldset className="pd-options" key={name}>
          <legend><bdi>{name}</bdi></legend>
          <div>{choices.map(value => {
            const prefix = [...values.slice(0, index), value];
            const possible = index <= values.length && rows.some(row => matches(row, prefix));
            const stocked = possible && rows.some((row, i) => matches(row, prefix) && options[i].quantity > 0);
            const color = swatch(name, value);
            return <button key={value} type="button" aria-pressed={values[index] === value}
              disabled={!possible} onClick={() => pick(index, value)}>
              {color && <span className="pd-swatch" style={{ backgroundColor: color }} />}
              <bdi>{value}</bdi>
              {possible && !stocked && <small>{ar ? "نفد" : "Sold out"}</small>}
            </button>;
          })}</div>
        </fieldset>)}
        {!groups.length && (options.length > 1 || !item) &&
          <fieldset className="pd-options">
            <legend>{catalog.productOptions}</legend>
            <div>{options.map(o => <button type="button" key={o.id} aria-pressed={o.id === item?.id} onClick={() => select(o.id)}>
              <bdi>{o.sku || o.specs.map(s => s.value).join(" · ")}</bdi>
              <bdi dir="ltr">{o.price}</bdi>
              {!o.quantity && <small>{ar ? "نفد" : "Sold out"}</small>}
            </button>)}</div>
          </fieldset>}
      </div>
      <aside className="pd-buy" aria-label={ar ? "خيارات الشراء" : "Purchase options"}>
        {item ? <Purchase key={item.id} option={item} scope={scope} locale={locale} cartReady={cartReady} />
          : <p>{ar ? "اختر الصنف أولاً" : "Select an option first"}</p>}
        {fulfillment}
      </aside>
    </div>
    <div className="pd-more">
      {description && <section>
        <h2>{ar ? "وصف المنتج" : "Product description"}</h2>
        <p><bdi>{description}</bdi></p>
      </section>}
      {(!!facts.length || !!specs.length) && <section>
        <h2 id="pd-specs">{ar ? "المواصفات التقنية" : "Technical specifications"}</h2>
        <table aria-labelledby="pd-specs">
          {[facts, specs].map((group, i) => group.length ? <tbody key={i}>
            <tr><th colSpan={2} scope="rowgroup">{i ? (ar ? "مواصفات الصنف المختار" : "Selected option")
              : (ar ? "بيانات المنتج" : "Product information")}</th></tr>
            {group.map(({ name, value }, j) =>
              <tr key={j}><th scope="row"><bdi>{name}</bdi></th><td><bdi>{value}</bdi></td></tr>)}
          </tbody> : null)}
        </table>
      </section>}
    </div>
  </article>;
}
