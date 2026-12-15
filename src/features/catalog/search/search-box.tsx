"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { customerShopHref } from "@/features/account/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { CatalogImage } from "../catalog-image";
import { suggest } from "./suggest";
import "./search.css";

type Hints = NonNullable<Awaited<ReturnType<typeof suggest>>>;

export function SearchBox({ scope, locale, query, category }: {
  scope: ShopScope; locale: ShopLocale; query: string; category?: string;
}) {
  const { catalog } = shopMessages(locale);
  const ar = locale === "ar";
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(query);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [hints, setHints] = useState<Hints>([]);
  const term = text.trim();
  const expanded = open && hints.length > 0;

  useEffect(() => {
    if (!open || !term) return;
    let current = true;
    const timer = setTimeout(async () => {
      const items = await suggest(scope, term, category).catch(() => null);
      if (current) setHints(items ?? []);
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [open, term, scope, category]);

  function dismiss() {
    setOpen(false);
    setActive(-1);
    setHints([]);
  }
  function go(index: number) {
    const item = hints[index];
    dismiss();
    router.push(item?.href ?? customerShopHref(scope, "", {
      ...(term ? { q: term } : {}), ...(category ? { category } : {}), ...(!term && !category ? { sort: "-id" } : {}),
    }));
  }

  return <form role="search" className="header-search discovery-box"
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) dismiss(); }}
    onSubmit={event => { event.preventDefault(); go(expanded ? active : -1); }}>
    <label className="visually-hidden" htmlFor={id + "-search"}>{catalog.searchLabel}</label>
    <input ref={input} id={id + "-search"} name="q" value={text} type="search" role="combobox"
      autoComplete="off" aria-autocomplete="list" aria-expanded={expanded} aria-controls={id}
      aria-activedescendant={expanded && active >= 0 ? id + "-" + active : undefined}
      dir="auto" placeholder={catalog.searchHint} maxLength={100}
      onFocus={() => setOpen(true)}
      onChange={event => {
        if (event.target.value.trim() !== term) setHints([]);
        setText(event.target.value); setActive(-1); setOpen(true);
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") { event.preventDefault(); dismiss(); return; }
        if (event.key === "Enter") { event.preventDefault(); go(expanded ? active : -1); return; }
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        if (!expanded) { setOpen(true); return; }
        const next = event.key === "ArrowDown" ? (active + 1) % (hints.length + 1)
          : (active <= 0 ? hints.length : active - 1);
        setActive(next);
        document.getElementById(id + "-" + next)?.scrollIntoView({ block: "nearest" });
      }} />
    {text && <button className="discovery-clear" type="button" aria-label={ar ? "مسح البحث" : "Clear search"}
      onClick={() => { setText(""); dismiss(); input.current?.focus(); }}>×</button>}
    <button type="submit" className="header-search-button" aria-label={catalog.search} title={catalog.search}
      onClick={() => setActive(-1)}><span className="search-icon" aria-hidden="true" /></button>
    <div role="listbox" className="discovery-suggestions" id={id} hidden={!expanded}
      aria-label={ar ? "اقتراحات البحث" : "Search suggestions"} onMouseDown={event => event.preventDefault()}>
      {hints.map((item, index) => <div role="option" key={item.href} id={id + "-" + index} aria-selected={active === index}
        onClick={() => go(index)}>
        <span className="discovery-thumb"><CatalogImage source={item.image} name="" width={54} height={54} /></span>
        <span><bdi>{item.name}</bdi>
          <small className="market-stock" data-stock={item.stock > 0}>{item.stock > 0
            ? catalog.available(displayQuantity(item.stock, locale)) : catalog.outOfStock}</small>
        </span>
        <strong dir="ltr">{item.price}</strong>
      </div>)}
      {expanded && <div role="option" id={id + "-" + hints.length} aria-selected={active === hints.length}
        className="discovery-all" onClick={() => go(-1)}>
        {ar ? "عرض كل النتائج" : "View all results"} <span aria-hidden="true">{ar ? "←" : "→"}</span>
      </div>}
    </div>
  </form>;
}
