"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type KeyboardEvent } from "react";
import type { ShopLocale } from "@/shared/i18n/locale";
import { PanelIcon } from "./display";
import { OwnerDialog } from "./owner-dialog";
import type { OwnerDestination } from "./owner-navigation";
import { panelTranslator } from "./panel-language";

function normalized(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/ـ/g, "").replace(/ى/g, "ي").replace(/ة/g, "ه");
}

export function OwnerQuickNavigation({ locale, destinations }: { locale: ShopLocale; destinations: OwnerDestination[] }) {
  const t = panelTranslator(locale);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const terms = normalized(query).split(/\s+/).filter(Boolean);
  const matches = destinations.filter(({ title, group, keywords }) => {
    const searchable = normalized(title + " " + group + " " + keywords);
    return terms.every((term) => searchable.includes(term));
  });

  function moveFocus(event: KeyboardEvent) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const links = Array.from(list.current?.querySelectorAll("a") ?? []);
    if (!links.length) return;
    event.preventDefault();
    const current = links.findIndex((link) => link === event.target);
    if (event.key === "ArrowUp" && current <= 0) input.current?.focus();
    else links[Math.min(links.length - 1, current + (event.key === "ArrowDown" ? 1 : -1))]?.focus();
  }

  return <OwnerDialog locale={locale} title={t("انتقال سريع")} icon="search" className="owner-quick-trigger" shortcut onOpen={() => {
    setQuery("");
    input.current?.focus();
  }}>
    <div className="owner-quick-body" onKeyDown={moveFocus}>
      <form className="owner-quick-search" role="search" onSubmit={(event) => {
        event.preventDefault();
        if (!matches[0]) return;
        event.currentTarget.closest("dialog")?.close();
        router.push(matches[0].href);
      }}>
        <PanelIcon name="search" />
        <input ref={input} type="search" aria-label={t("ابحث عن قسم")} placeholder={t("ابحث عن قسم")}
          value={query} onChange={(event) => setQuery(event.target.value)} />
      </form>
      {matches.length ? <ul ref={list} className="owner-quick-results" aria-label={t("نتائج الأقسام")}>
        {matches.map(({ href, title, group, icon }) => <li key={href}>
          <Link href={href} prefetch={false} onClick={(event) => event.currentTarget.closest("dialog")?.close()}>
            <span className="owner-quick-icon"><PanelIcon name={icon} /></span>
            <span><strong>{title}</strong><small>{group}</small></span><PanelIcon name="next" />
          </Link>
        </li>)}
      </ul> : <p className="owner-empty" role="status">{t("ما لقينا قسم مطابق.")}</p>}
    </div>
  </OwnerDialog>;
}
