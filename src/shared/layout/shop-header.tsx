import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { accountCopy } from "@/features/account/copy";
import { customerProfile } from "@/features/account/data";
import { customerShopHref } from "@/features/account/navigation";
import { customerCookie } from "@/features/auth/session";
import { getCart } from "@/features/cart/api";
import { availableCategories, type CatalogCategory } from "@/features/catalog/categories";
import { shopHref } from "@/features/store-context/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { ThemeSwitch } from "./theme-switch";
import { LanguageSelect } from "./language-select";
import { CustomerDrawerProvider, CustomerDrawerTrigger, CustomerNavigationDrawer } from "./customer-account-drawer";
import { AccountIcon } from "@/features/account/icons";
import { CustomerSignOut } from "./customer-sign-out";
import { ProtectedHistory } from "@/features/panel/protected-history";

export async function ShopHeader({ scope, name, signedIn, locale, search, cartQuantity, context, catalogNavigation }: {
  scope?: ShopScope; name?: string; signedIn?: boolean; locale: ShopLocale;
  search?: { value: string; categoryId?: string };
  cartQuantity?: number;
  context?: ReactNode;
  catalogNavigation?: { categories: CatalogCategory[]; categoryId?: string; allProductsCurrent: boolean };
}) {
  const { common, catalog } = shopMessages(locale);
  const account = accountCopy(locale);
  const requestedScope = signedIn ? scope : undefined;
  const token = requestedScope ? (await cookies()).get(customerCookie)?.value : undefined;
  const [profile, loadedCount, drawerCategories] = requestedScope && token ? await Promise.all([
    customerProfile(token, requestedScope.store, requestedScope.branch, requestedScope.currency ?? "USD").catch(() => null),
    cartQuantity === undefined ? getCart(requestedScope, token).then((cart) => cart.total_quantity).catch(() => undefined) : cartQuantity,
    catalogNavigation?.categories ?? availableCategories(requestedScope).catch(() => []),
  ]) : [null, cartQuantity, []];
  const customerScope = profile ? requestedScope : undefined;
  const searchState = search ?? (customerScope ? { value: "" } : undefined);
  const count = customerScope ? loadedCount : 0;
  const displayedCount = count === undefined ? undefined : displayQuantity(count, locale);
  const signOutForm = <CustomerSignOut scope={scope} label={common.signOut} errorLabel={account.signOutError} />;
  const header = (
    <header className={customerScope ? "shop-header shop-header-customer" : "shop-header"}>
      {customerScope && <ProtectedHistory />}
      <div className={scope && searchState ? "shell header-inner header-with-search" : "shell header-inner"}>
        <div className="header-brand">
          <Link className="wordmark" href={customerScope ? customerShopHref(customerScope) : scope ? shopHref(scope.store, scope.branch) : "/shop"}>
            <span className="wordmark-icon" aria-hidden="true">{locale === "ar" ? "م" : "S"}</span>
            <bdi>{name ?? common.store}</bdi>
          </Link>
        </div>
        {scope && searchState && (
          <form action={shopHref(scope.store)} method="get" className="header-search" role="search">
            <input type="hidden" name="branch" value={scope.branch} />
            <input type="hidden" name="currency" value={scope.currency ?? "USD"} />
            {searchState.categoryId && <input type="hidden" name="category" value={searchState.categoryId} />}
            <label className="visually-hidden" htmlFor="product-search">{catalog.searchLabel}</label>
            <input id="product-search" name="q" type="search" defaultValue={searchState.value} dir="auto"
              placeholder={catalog.searchHint} maxLength={100} />
            <button type="submit" className="header-search-button" aria-label={catalog.search} title={catalog.search}>
              <span className="search-icon" aria-hidden="true" />
            </button>
          </form>
        )}
        <nav className="header-nav" aria-label={common.navigation}>
          {!customerScope && <><LanguageSelect locale={locale} /><ThemeSwitch locale={locale} /></>}
          {customerScope ? <>
            <CustomerDrawerTrigger className="customer-menu-trigger" section="account">
              <AccountIcon name="profile" />
              <span>
                {profile?.f_name && <span className="customer-menu-greeting">{account.welcome}{locale === "ar" ? "، " : ", "}<bdi>{profile.f_name}</bdi></span>}
                <strong className="customer-menu-label">{account.title}</strong>
              </span>
            </CustomerDrawerTrigger>
            <Link className="customer-orders-link" href={customerShopHref(customerScope, "/orders")}>{account.orders}</Link>
          </> : signedIn && !scope ? signOutForm : <Link className="button header-button" href="/login">{common.signIn}</Link>}
          {scope && (
            <Link className="cart-button" href={shopHref(scope.store, scope.branch, "/cart", new URLSearchParams({ currency: scope.currency ?? "USD" }))}
              aria-label={displayedCount === undefined ? common.cart : common.cartCount(displayedCount)}>
              <svg width="26" height="25" viewBox="0 0 28 26" fill="none" stroke="currentColor"
                strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2 3h4l3.1 12.5h13.8l3.2-9H7" />
                <circle cx="10.5" cy="21" r="1.7" />
                <circle cx="21.5" cy="21" r="1.7" />
              </svg>
              <span className="cart-button-label" aria-hidden="true">{common.cart}</span>
              {displayedCount !== undefined && <span className="cart-count" aria-hidden="true">{displayedCount}</span>}
            </Link>
          )}
        </nav>
        {customerScope && <div className="customer-header-tools">{context}<LanguageSelect locale={locale} /><ThemeSwitch locale={locale} /></div>}
      </div>
      {customerScope && <CustomerNavigationDrawer firstName={profile?.f_name} scope={customerScope} locale={locale}
        categories={drawerCategories} categoryId={catalogNavigation?.categoryId} allProductsCurrent={catalogNavigation?.allProductsCurrent} />}
    </header>
  );
  return customerScope && !catalogNavigation ? <CustomerDrawerProvider>{header}</CustomerDrawerProvider> : header;
}
