"use client";

import { clearGuestChoice } from "@/features/auth/actions";
import { latinDigits } from "@/shared/i18n/locale";
import { useRouter } from "next/navigation";
import { shopHref } from "./navigation";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";

export type StoreOption = { id: number; slug: string; name: string };

export function ContextPicker({ guest, stores, branches, scope, section, locale, currencies, categoryId, storeSection = "", keepCurrency, preserveVariant, resultsQuery }: {
  guest?: boolean;
  stores: StoreOption[];
  branches: StoreOption[];
  scope: ShopScope;
  section: string;
  locale: ShopLocale;
  currencies?: string[];
  categoryId?: string;
  storeSection?: string;
  keepCurrency?: boolean;
  preserveVariant?: boolean;
  resultsQuery?: Record<string, string>;
}) {
  const router = useRouter();
  const { common } = shopMessages(locale);
  async function changeContext(href: string) {
    if (guest) await clearGuestChoice();
    router.push(href);
  }

  function query(currency = scope.currency ?? "USD") {
    const params = new URLSearchParams({ currency, ...(categoryId ? { category: categoryId } : {}) });
    if (resultsQuery) {
      for (const [key, value] of Object.entries(resultsQuery)) {
        if (key === "page" || (currency !== scope.currency && key.startsWith("price_"))) continue;
        params.set(key, value);
      }
    }
    if (preserveVariant) {
      const variant = new URLSearchParams(window.location.search).get("variant");
      if (variant && /^[1-9]\d{0,14}$/.test(variant)) params.set("variant", variant);
    }
    return params;
  }
  return (
    <div className="context-picker">
      <label>{common.store}
        <select value={scope.store} dir="auto" title={stores.find(({ slug }) => slug === scope.store)?.name} onChange={(event) => changeContext(
          shopHref(event.currentTarget.value, undefined, storeSection, keepCurrency ? new URLSearchParams({ currency: scope.currency ?? "USD", ...(resultsQuery?.q ? { q: resultsQuery.q } : {}) }) : undefined)
        )}>
          {stores.map((store) => <option key={store.id} value={store.slug}>{latinDigits(store.name)}</option>)}
        </select>
      </label>
      <label>{common.branch}
        <select value={scope.branch} dir="auto" title={branches.find(({ slug }) => slug === scope.branch)?.name} onChange={(event) => changeContext(shopHref(scope.store, event.currentTarget.value, section, query()))}>
          {branches.map((branch) => <option key={branch.id} value={branch.slug}>{latinDigits(branch.name)}</option>)}
        </select>
      </label>
      {!!currencies?.length && <label>{locale === "ar" ? "العملة" : "Currency"}
        <select value={scope.currency ?? "USD"} dir="ltr" onChange={(event) => changeContext(shopHref(scope.store, scope.branch, section, query(event.currentTarget.value)))}>
          {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
        </select>
      </label>}
    </div>
  );
}
