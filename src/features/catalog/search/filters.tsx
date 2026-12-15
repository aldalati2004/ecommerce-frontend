"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import { latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { clearFacets, filterCount, resultsHref, validRange, type Currency, type Facet, type Search } from "./state";

type Props = {
  categories: Facet[] | null; brands: Facet[] | null; state: Search;
  locale: ShopLocale; scope: ShopScope; unit?: Currency;
};

function CheckList({ name, title, list, state, ar }: {
  name: "category" | "brand"; title: string; list: Facet[] | null; state: Search; ar: boolean;
}) {
  const [search, setSearch] = useState("");
  const match = (text: string) => text.toLowerCase().includes(search.trim().toLowerCase());
  if (list && !list.length) return null;
  return <details open>
    <summary>{title}</summary>
    {!list ? <p role="alert">{ar ? "تعذّر تحميل الخيارات" : "Options unavailable"}</p> : <>
      {list.length > 7 && <input type="search" className="discovery-find" autoComplete="off"
        aria-label={title} value={search} onChange={event => setSearch(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }}
        placeholder={ar ? "بحث ضمن " + title : "Search " + title.toLowerCase()} />}
      <div className="discovery-list">
        {list.toSorted((a, b) => Number(state[name].includes(String(b.id))) - Number(state[name].includes(String(a.id)))).map(item => <label key={item.id} hidden={!match(latinDigits(item.name))}>
          <input type="checkbox" name={name} value={item.id} defaultChecked={state[name].includes(String(item.id))} />
          <bdi>{latinDigits(item.name)}</bdi>
        </label>)}
        {!list.some(item => match(latinDigits(item.name))) && <p>{ar ? "لا توجد خيارات مطابقة" : "No matching options"}</p>}
      </div>
    </>}
  </details>;
}

function FilterForm({ scope, locale, state, brands, categories, unit, close }: Props & { close?: () => void }) {
  const { catalog } = shopMessages(locale);
  const ar = locale === "ar";
  const router = useRouter();
  const [error, setError] = useState(false);
  const [reset, setReset] = useState(0);
  function apply(changes: Partial<Search>) {
    close?.();
    router.push(resultsHref(scope, state, changes));
  }
  const current = reset ? { ...state, ...clearFacets } : state;
  return <form className="discovery-form" onSubmit={event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const price = (key: string) => latinDigits(String(values.get(key) ?? "").trim()).replace("٫", ".");
    const low = price("min"), high = price("max");
    if (unit && !validRange(low, high, unit.decimal_places)) {
      setError(true);
      event.currentTarget.querySelector<HTMLInputElement>('[name="min"]')?.focus();
      return;
    }
    apply({
      price_min: low, price_max: high, in_stock: values.has("stock"),
      brand: brands ? values.getAll("brand").map(String) : current.brand,
      category: categories ? values.getAll("category").map(String) : current.category,
    });
  }}>
    <div className="discovery-fields" key={reset}>
      <CheckList list={categories} title={catalog.categories} name="category" state={current} ar={ar} />
      <CheckList list={brands} title={ar ? "العلامات التجارية" : "Brands"} name="brand" state={current} ar={ar} />
      {unit && <details open>
        <summary>{ar ? "السعر" : "Price"} <bdi>{unit.code}</bdi></summary>
        <div className="discovery-range">
          {(["min", "max"] as const).map((bound, i) => <label key={bound}>
            {i ? (ar ? "إلى" : "Max") : (ar ? "من" : "Min")}
            <input type="text" dir="ltr" inputMode="decimal" name={bound} maxLength={22}
              defaultValue={current[i ? "price_max" : "price_min"]} aria-invalid={error}
              onChange={() => setError(false)} />
          </label>)}
        </div>
        {error && <p role="alert">{ar ? "أدخل سعراً صحيحاً. الحد الأدنى لا يتجاوز الحد الأعلى." : "Enter valid prices. Minimum cannot exceed maximum."}</p>}
      </details>}
      <details open>
        <summary>{ar ? "التوفّر" : "Availability"}</summary>
        <label><input name="stock" type="checkbox" defaultChecked={current.in_stock} />
          {ar ? "المتوفر فقط" : "In stock only"}</label>
      </details>
    </div>
    <div className="discovery-actions">
      <button type="submit" className="button primary">{ar ? "تطبيق الفلاتر" : "Apply filters"}</button>
      <button type="button" className="text-link" onClick={() => {
        setError(false);
        if (!close) apply(clearFacets);
        setReset(value => value + 1);
      }}>{catalog.clearFilters}</button>
    </div>
  </form>;
}

export function Filters(props: Props) {
  const ar = props.locale === "ar";
  const dialog = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(false);
  const count = filterCount(props.state);
  const title = ar ? "الفلاتر" : "Filters";
  return <>
    <aside className="discovery-side" aria-label={title}>
      <h2><FilterIcon />{title}</h2>
      <FilterForm {...props} />
    </aside>
    <button type="button" className="button secondary discovery-trigger" aria-haspopup="dialog" onClick={() => {
      setMounted(true); dialog.current?.showModal();
    }}><FilterIcon />{title} <span>{count}</span></button>
    <dialog className="discovery-drawer" ref={dialog} aria-label={title} onClose={() => setMounted(false)}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <header><h2><FilterIcon />{title}</h2>
        <button type="button" aria-label={ar ? "إغلاق" : "Close"} onClick={() => dialog.current?.close()}>×</button>
      </header>
      {mounted && <FilterForm {...props} close={() => dialog.current?.close()} />}
    </dialog>
  </>;
}

function FilterIcon() {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M3 7h4m6 0h8M3 17h9m6 0h3" /><circle cx="10" cy="7" r="3" /><circle cx="15" cy="17" r="3" />
  </svg>;
}

export function Sorting({ state, scope, locale }: Pick<Props, "state" | "scope" | "locale">) {
  const ar = locale === "ar";
  const router = useRouter();
  return <label className="discovery-sort">
    <span>{ar ? "ترتيب حسب" : "Sort by"}</span>
    <select value={state.sort} onChange={event => router.push(resultsHref(scope, state, { sort: event.target.value }))}>
      <option value="-id">{ar ? "الأحدث إضافةً" : "Recently added"}</option>
      <option value="price">{ar ? "السعر تصاعدياً" : "Price low to high"}</option>
      <option value="-price">{ar ? "السعر تنازلياً" : "Price high to low"}</option>
    </select>
  </label>;
}
