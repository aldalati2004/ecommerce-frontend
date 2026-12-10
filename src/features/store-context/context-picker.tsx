"use client";

import { useRouter } from "next/navigation";
import { shopHref } from "./navigation";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";

export type StoreOption = { id: number; slug: string; name: string };

export function ContextPicker({ stores, branches, scope, section, locale, currencies, categoryId, storeSection = "", keepCurrency }: {
  stores: StoreOption[];
  branches: StoreOption[];
  scope: ShopScope;
  section: string;
  locale: ShopLocale;
  currencies?: string[];
  categoryId?: string;
  storeSection?: string;
  keepCurrency?: boolean;
}) {
  const router = useRouter();
  const { common } = shopMessages(locale);
  function query(currency = scope.currency ?? "USD") {
    return new URLSearchParams({ currency, ...(categoryId ? { category: categoryId } : {}) });
  }
  return (
    <div className="context-picker">
      <label>{common.store}
        <select value={scope.store} dir="auto" title={stores.find(({ slug }) => slug === scope.store)?.name} onChange={(event) => router.push(
          shopHref(event.currentTarget.value, undefined, storeSection, keepCurrency ? new URLSearchParams({ currency: scope.currency ?? "USD" }) : undefined)
        )}>
          {stores.map((store) => <option key={store.id} value={store.slug}>{store.name}</option>)}
        </select>
      </label>
      <label>{common.branch}
        <select value={scope.branch} dir="auto" title={branches.find(({ slug }) => slug === scope.branch)?.name} onChange={(event) => router.push(shopHref(scope.store, event.currentTarget.value, section, query()))}>
          {branches.map((branch) => <option key={branch.id} value={branch.slug}>{branch.name}</option>)}
        </select>
      </label>
      {!!currencies?.length && <label>{locale === "ar" ? "العملة" : "Currency"}
        <select value={scope.currency ?? "USD"} dir="ltr" onChange={(event) => router.push(shopHref(scope.store, scope.branch, section, query(event.currentTarget.value)))}>
          {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
        </select>
      </label>}
    </div>
  );
}
