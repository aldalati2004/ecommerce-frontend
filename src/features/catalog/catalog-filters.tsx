"use client";

import { useId, useRef } from "react";
import type { ShopLocale } from "@/shared/i18n/locale";

export function CatalogFilters({ action, query, locale }: { action: string; query: Record<string, string>; locale: ShopLocale }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const ar = locale === "ar";
  const title = ar ? "الفرز والتصفية" : "Sort and filter";
  return <>
    <button className="button secondary" type="button" onClick={() => ref.current?.showModal()} aria-haspopup="dialog">{title}</button>
    <dialog className="category-drawer" ref={ref} aria-labelledby={id} onClick={(event) => {
      if (event.target === event.currentTarget) ref.current?.close();
    }} onKeyDown={(event) => { if (event.key === "Escape") ref.current?.close(); }}>
      <div className="drawer-inner">
        <div className="drawer-header"><h2 id={id}>{title}</h2><button type="button" className="drawer-close" aria-label={ar ? "إغلاق" : "Close"} onClick={() => ref.current?.close()}>×</button></div>
        <form className="shop-filter-form" action={action} method="get">
          {Object.entries(query).filter(([key]) => key !== "sort" && key !== "in_stock").map(([key, value]) =>
            <input type="hidden" name={key} value={value} key={key} />)}
          <label>{ar ? "الترتيب" : "Sort"}
            <select name="sort" defaultValue={query.sort ?? ""}>
              <option value="">{ar ? "الأحدث" : "Newest"}</option>
              <option value="price">{ar ? "السعر من الأقل للأعلى" : "Price low to high"}</option>
              <option value="-price">{ar ? "السعر من الأعلى للأقل" : "Price high to low"}</option>
            </select>
          </label>
          <label className="shop-option-check"><input type="checkbox" name="in_stock" value="1" defaultChecked={query.in_stock === "1"} />
            {ar ? "المنتجات المتوفرة فقط" : "In stock only"}</label>
          <button className="button primary">{ar ? "عرض النتائج" : "Show results"}</button>
        </form>
      </div>
    </dialog>
  </>;
}
