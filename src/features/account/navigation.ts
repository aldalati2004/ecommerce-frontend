import { shopHref } from "@/features/store-context/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { accountCopy } from "./copy";

export type AccountView = "overview" | "profile" | "addresses" | "invoices" | "payments" | "notifications";

export function customerShopHref(scope: ShopScope, section = "", extra: Record<string, string> = {}) {
  return shopHref(scope.store, scope.branch, section, new URLSearchParams({ currency: scope.currency ?? "USD", ...extra }));
}

export function accountHref(scope: ShopScope, view: AccountView = "overview") {
  return customerShopHref(scope, "/account", view === "overview" ? {} : { view });
}

const sections = ["overview", "orders", "invoices", "payments", "addresses", "notifications", "profile"] as const;

export function accountLinks(scope: ShopScope, locale: ShopLocale) {
  const copy = accountCopy(locale);
  return sections.map((key) => ({
    key,
    label: copy[key],
    href: key === "orders" ? customerShopHref(scope, "/orders") : accountHref(scope, key),
  }));
}
