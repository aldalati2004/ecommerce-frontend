import { ContextControl } from "@/features/store-context/context-control";
import type { StoreOption } from "@/features/store-context/context-picker";
import { laravel, type ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { ShopHeader } from "@/shared/layout/shop-header";
import type { AccountView } from "./navigation";

async function accountContext(scope: ShopScope) {
  const stores = await laravel<StoreOption[]>("stores");
  const store = stores.find(({ slug }) => slug === scope.store);
  if (!store) return null;
  const [branches, currencies] = await Promise.all([
    laravel<StoreOption[]>("stores/" + store.id + "/branches"),
    laravel<{ data: { code: string }[] }>("currencies", { scope }),
  ]);
  return { stores, store, branches, currencies: [...new Set(["USD", ...currencies.data.map(({ code }) => code)])] };
}

export async function AccountHeader({ scope, locale, accountView, unreadCount, checkoutQuantity }: {
  scope: ShopScope; locale: ShopLocale; accountView?: AccountView; unreadCount?: number | null; checkoutQuantity?: number;
}) {
  const context = await accountContext(scope).catch(() => null);
  // A context change must never carry an order or invoice ID to another branch.
  const section = checkoutQuantity !== undefined ? "/checkout" : accountView ? "/account" : "/orders";
  return <ShopHeader scope={scope} name={context?.store.name} signedIn accountView={accountView}
    unreadCount={unreadCount} cartQuantity={checkoutQuantity} locale={locale} search={{ value: "" }}
    context={context && <ContextControl stores={context.stores} branches={context.branches} currencies={context.currencies}
      scope={scope} section={section} storeSection={section} locale={locale} />} />;
}
