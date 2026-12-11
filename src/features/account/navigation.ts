import { shopHref } from "@/features/store-context/navigation";
import type { ShopScope } from "@/shared/api/laravel";

export type AccountView = "overview" | "profile" | "addresses" | "invoices" | "payments" | "notifications";

export function customerShopHref(scope: ShopScope, section = "", extra: Record<string, string> = {}) {
  return shopHref(scope.store, scope.branch, section, new URLSearchParams({ currency: scope.currency ?? "USD", ...extra }));
}

export function accountHref(scope: ShopScope, view: AccountView = "overview") {
  return customerShopHref(scope, "/account", view === "overview" ? {} : { view });
}
