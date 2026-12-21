"use client";

import Link from "next/link";
import { createContext, useContext, useId, useRef, type ReactNode, type RefObject } from "react";
import { accountCopy } from "@/features/account/copy";
import { AccountIcon } from "@/features/account/icons";
import { accountLinks, customerShopHref, type AccountView } from "@/features/account/navigation";
import type { CatalogCategory } from "@/features/catalog/categories";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { CustomerSignOut } from "./customer-sign-out";

type DrawerControl = { id: string; drawer: RefObject<HTMLDialogElement | null> };
const DrawerContext = createContext<{ account: DrawerControl; categories: DrawerControl } | null>(null);

export function CustomerDrawerProvider({ children }: { children: ReactNode }) {
  const id = useId();
  const account = useRef<HTMLDialogElement>(null);
  const categories = useRef<HTMLDialogElement>(null);
  return <DrawerContext.Provider value={{
    account: { id, drawer: account }, categories: { id: id + "-categories", drawer: categories },
  }}>{children}</DrawerContext.Provider>;
}

function useDrawer() {
  const control = useContext(DrawerContext);
  if (!control) throw new Error("Customer drawer controls need a shared drawer.");
  return control;
}

export function CustomerDrawerTrigger({ className, section, children }: {
  className: string; section: "categories" | "account"; children: ReactNode;
}) {
  const { id, drawer } = useDrawer()[section];
  return <button className={className} type="button" aria-haspopup="dialog" aria-controls={id} onClick={(event) => {
    const currentDrawer = drawer.current;
    if (!currentDrawer || currentDrawer.open) return;
    event.currentTarget.focus({ preventScroll: true });
    currentDrawer.showModal();
    currentDrawer.scrollTo({ top: 0 });
  }}>{children}</button>;
}

export function CustomerNavigationDrawer({ unreadCount, accountView, firstName, locale, scope, categories, categoryId, allProductsCurrent }: {
  accountView?: AccountView; firstName?: string; locale: ShopLocale; scope: ShopScope; categories?: CatalogCategory[]; unreadCount?: number | null;
  categoryId?: string; allProductsCurrent?: boolean;
}) {
  const { account: { id, drawer }, categories: { id: categoryIdAttr, drawer: categoryDrawer } } = useDrawer();
  const titleId = useId();
  const categoryHeading = useId();
  const account = accountCopy(locale);
  const { common, catalog } = shopMessages(locale);
  const greeting = firstName && <>{account.welcome}{locale === "ar" ? "، " : ", "}<bdi>{latinDigits(firstName)}</bdi></>;
  const links = accountLinks(scope, locale);

  return <>
  <dialog id={id} ref={drawer} className="customer-account-drawer" aria-labelledby={titleId}
    onClick={(event) => {
      if (event.target === event.currentTarget) drawer.current?.close();
    }}>
    <div className="customer-account-drawer-panel">
      <header className="customer-account-drawer-header">
        <span className="account-drawer-avatar"><AccountIcon name="profile" /></span>
        <div>
          {greeting && <p>{greeting}</p>}
          <h2 id={titleId}>{account.title}</h2>
        </div>
        <form method="dialog">
          <button type="submit" className="drawer-close" aria-label={catalog.closeMenu}>×</button>
        </form>
      </header>
      <nav className="customer-account-drawer-links" aria-labelledby={titleId}>
        {links.map(({ key, label, href }) => <Link key={key} href={href} data-account-link={key} aria-current={key === accountView ? "page" : undefined}
          onClick={() => drawer.current?.close()}>
          <AccountIcon name={key} /><span>{label}</span>
          {key === "notifications" && !!unreadCount && <bdi className="customer-unread">{displayQuantity(unreadCount, locale)}</bdi>}
          {key === "overview" && <span className="account-link-arrow" aria-hidden="true" />}
        </Link>)}
      </nav>
      <footer className="customer-account-drawer-footer">
        <CustomerSignOut scope={scope} label={common.signOut} errorLabel={account.signOutError} />
      </footer>
    </div>
  </dialog>
  {categories && <dialog id={categoryIdAttr} ref={categoryDrawer} className="customer-account-drawer customer-category-drawer"
    aria-labelledby={categoryHeading} onClick={event => {
      if (event.target === event.currentTarget) categoryDrawer.current?.close();
    }}>
    <div className="customer-account-drawer-panel">
      <header className="customer-account-drawer-header">
        <span className="account-drawer-avatar"><AccountIcon name="overview" /></span>
        <h2 id={categoryHeading}>{catalog.categories}</h2>
        <form method="dialog">
          <button type="submit" className="drawer-close" aria-label={catalog.closeMenu}>×</button>
        </form>
      </header>
      <nav className="drawer-links customer-category-drawer-links" aria-labelledby={categoryHeading}>
        <Link href={customerShopHref(scope)} aria-current={allProductsCurrent ? "page" : undefined}
          onClick={() => categoryDrawer.current?.close()}>{catalog.allProducts}<span className="account-link-arrow" aria-hidden="true" /></Link>
        {categories.map((category) => <Link key={category.id}
          href={customerShopHref(scope, "", { category: String(category.id) })}
          aria-current={String(category.id) === categoryId ? "page" : undefined}
          onClick={() => categoryDrawer.current?.close()}>
          <bdi>{latinDigits(category.name)}</bdi><span className="account-link-arrow" aria-hidden="true" />
        </Link>)}
      </nav>
    </div>
  </dialog>}
  </>;
}
