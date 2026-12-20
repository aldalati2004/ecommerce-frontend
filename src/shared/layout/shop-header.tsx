import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { accountCopy } from "@/features/account/copy";
import { customerProfile, unreadNotifications } from "@/features/account/data";
import { customerShopHref, type AccountView } from "@/features/account/navigation";
import { customerCookie } from "@/features/auth/session";
import { displayCart } from "@/features/cart/api";
import type { CatalogCategory } from "@/features/catalog/categories";
import { shopHref } from "@/features/store-context/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { ThemeSwitch } from "./theme-switch";
import { LanguageSelect } from "./language-select";
import { CustomerDrawerProvider, CustomerDrawerTrigger, CustomerNavigationDrawer } from "./customer-account-drawer";
import { AccountIcon } from "@/features/account/icons";
import { SearchBox } from "@/features/catalog/search/search-box";
import { CustomerSignOut } from "./customer-sign-out";
import { GuestEntry } from "./guest-entry";
import "./guest-header.css";
import { ShopPopover } from "./shop-popover";
import { ProtectedHistory } from "@/features/panel/protected-history";

export async function ShopHeader({ scope, name, signedIn, locale, search, cartQuantity, context, catalogNavigation, accountView, unreadCount, guestProduct }: {
  scope?: ShopScope; name?: string; signedIn?: boolean; locale: ShopLocale;
  search?: { value: string; categoryId?: string; suggest?: boolean };
  guestProduct?: string;
  cartQuantity?: number;
  accountView?: AccountView;
  unreadCount?: number | null;
  context?: ReactNode;
  catalogNavigation?: { categories: CatalogCategory[]; categoryId?: string; allProductsCurrent: boolean };
}) {
  const { common, catalog } = shopMessages(locale);
  const account = accountCopy(locale);
  const requestedScope = signedIn ? scope : undefined;
  const token = requestedScope ? (await cookies()).get(customerCookie)?.value : undefined;
  const [profile, loadedCount, unread] = requestedScope && token ? await Promise.all([
    customerProfile(token, requestedScope.store, requestedScope.branch, requestedScope.currency ?? "USD").catch(() => null),
    cartQuantity === undefined ? displayCart(requestedScope, token).then((cart) => cart.total_quantity).catch(() => undefined) : cartQuantity,
    unreadCount === undefined ? unreadNotifications(requestedScope, token) : unreadCount,
  ]) : [null, cartQuantity, null];
  const customerScope = profile ? requestedScope : undefined;
  const guest = !customerScope && scope && catalogNavigation ? scope : undefined;
  const guestReturn = guest ? customerShopHref(guest, guestProduct ? "/products/" + guestProduct : "") : "/shop";
  const searchState = search ?? (customerScope ? { value: "" } : undefined);
  const count = customerScope ? loadedCount : 0;
  const displayedCount = count === undefined ? undefined : displayQuantity(count, locale);
  const signOutForm = <CustomerSignOut scope={scope} label={common.signOut} errorLabel={account.signOutError} />;
  const header = (
    <header className={guest ? "shop-header shop-header-customer guest-header" : customerScope ? "shop-header shop-header-customer" : "shop-header"}>
      {customerScope && <ProtectedHistory />}
      <div className={scope && searchState ? "shell header-inner header-with-search" : "shell header-inner"}>
        <div className="header-brand">
          <Link className="wordmark" href={guest ? customerShopHref(guest) : customerScope ? customerShopHref(customerScope) : scope ? shopHref(scope.store, scope.branch) : "/shop"}>
            <span className="wordmark-icon" aria-hidden="true">{locale === "ar" ? "م" : "S"}</span>
            <bdi>{latinDigits(name ?? common.store)}</bdi>
          </Link>
        </div>
        {scope && search?.suggest ? <SearchBox
          key={JSON.stringify([scope, search, locale])} scope={scope} locale={locale}
          query={search.value} category={search.categoryId} /> : scope && searchState && (
          <form action={shopHref(scope.store)} method="get" className="header-search" role="search">
            <input type="hidden" name="branch" value={scope.branch} />
            <input type="hidden" name="currency" value={scope.currency ?? "USD"} />
            {searchState.categoryId && <input type="hidden" name="category" value={searchState.categoryId} />}
            {!customerScope && <label className="visually-hidden" htmlFor="product-search">{catalog.searchLabel}</label>}
            <input id={customerScope ? undefined : "product-search"} aria-label={customerScope ? catalog.searchLabel : undefined}
              name="q" type="search" defaultValue={searchState.value} dir="auto"
              placeholder={catalog.searchHint} maxLength={100} />
            <button type="submit" className="header-search-button" aria-label={catalog.search} title={catalog.search}>
              <span className="search-icon" aria-hidden="true" />
            </button>
          </form>
        )}
        <nav className="header-nav" aria-label={common.navigation}>
          {!customerScope && !guest && <><LanguageSelect locale={locale} /><ThemeSwitch locale={locale} /></>}
          {customerScope ? <>
            <CustomerDrawerTrigger className="customer-menu-trigger" section="account">
              <AccountIcon name="profile" />
              <span>
                {profile?.f_name && <span className="customer-menu-greeting">{account.welcome}{locale === "ar" ? "، " : ", "}<bdi>{latinDigits(profile.f_name)}</bdi></span>}
                <strong className="customer-menu-label">{account.title}</strong>
              </span>
              <span className="customer-menu-chevron" aria-hidden="true" />
            </CustomerDrawerTrigger>
            <Link className="customer-orders-link" href={customerShopHref(customerScope, "/orders")}>{account.orders}</Link>
          </> : guest ? <ShopPopover className="guest-account" summary={<>
            <AccountIcon name="profile" />
            <span><small>{locale === "ar" ? "مرحباً، سجّل دخولك" : "Hello, Sign in"}</small>
              <strong>{locale === "ar" ? "حسابي" : "Account"} <span className="shop-menu-chevron" aria-hidden="true" /></strong>
            </span>
          </>}>
            <GuestEntry destination={guestReturn} locale={locale} />
            <div className="guest-destinations">
              <p>{locale === "ar" ? "سجّل الدخول للوصول إلى" : "Sign in to access"}</p>
              <Link href={customerShopHref(guest, "/account")} prefetch={false}><AccountIcon name="overview" />{account.overview}</Link>
              <Link href={customerShopHref(guest, "/orders")} prefetch={false}><AccountIcon name="orders" />{account.orders}</Link>
              <Link href={customerShopHref(guest, "/account", { view: "addresses" })} prefetch={false}><AccountIcon name="addresses" />{account.addresses}</Link>
            </div>
          </ShopPopover> : signedIn && !scope ? signOutForm : <Link className="button header-button" href="/login">{common.signIn}</Link>}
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
        {(customerScope || guest) && <div className="customer-header-tools">{context}<LanguageSelect locale={locale} /><ThemeSwitch locale={locale} /></div>}
      </div>
      {customerScope && <CustomerNavigationDrawer accountView={accountView} firstName={profile?.f_name} scope={customerScope} locale={locale}
        categories={catalogNavigation?.categories} unreadCount={unread} categoryId={catalogNavigation?.categoryId} allProductsCurrent={catalogNavigation?.allProductsCurrent} />}
    </header>
  );
  return customerScope && !catalogNavigation ? <CustomerDrawerProvider>{header}</CustomerDrawerProvider> : header;
}
