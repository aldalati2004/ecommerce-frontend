"use client";

import Link from "next/link";
import { createContext, useContext, useId, useRef, type ReactNode, type RefObject } from "react";
import { accountCopy } from "@/features/account/copy";
import { AccountIcon, type AccountIconName } from "@/features/account/icons";
import { accountHref, customerShopHref } from "@/features/account/navigation";
import type { CatalogCategory } from "@/features/catalog/categories";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { CustomerSignOut } from "./customer-sign-out";

const DrawerContext = createContext<{ id: string; drawer: RefObject<HTMLDialogElement | null> } | null>(null);

export function CustomerDrawerProvider({ children }: { children: ReactNode }) {
  const id = useId();
  const drawer = useRef<HTMLDialogElement>(null);
  return <DrawerContext.Provider value={{ id, drawer }}>{children}</DrawerContext.Provider>;
}

function useDrawer() {
  const control = useContext(DrawerContext);
  if (!control) throw new Error("Customer drawer controls need a shared drawer.");
  return control;
}

export function CustomerDrawerTrigger({ className, section, children }: {
  className: string; section: "categories" | "account"; children: ReactNode;
}) {
  const { id, drawer } = useDrawer();
  return <button className={className} type="button" aria-haspopup="dialog" aria-controls={id} onClick={(event) => {
    const currentDrawer = drawer.current;
    if (!currentDrawer || currentDrawer.open) return;
    event.currentTarget.focus({ preventScroll: true });
    currentDrawer.showModal();
    currentDrawer.scrollTo({ top: 0 });
    if (section === "account") {
      const account = currentDrawer.querySelector<HTMLElement>("[data-drawer-account-title]");
      account?.focus({ preventScroll: true });
      account?.scrollIntoView({ block: "start" });
    }
  }}>{children}</button>;
}

export function CustomerNavigationDrawer({ firstName, locale, scope, categories, categoryId, allProductsCurrent }: {
  firstName?: string; locale: ShopLocale; scope: ShopScope; categories: CatalogCategory[];
  categoryId?: string; allProductsCurrent?: boolean;
}) {
  const { id, drawer } = useDrawer();
  const titleId = useId();
  const accountId = useId();
  const account = accountCopy(locale);
  const { common, catalog } = shopMessages(locale);
  const greeting = firstName && <>{account.welcome}{locale === "ar" ? "، " : ", "}<bdi>{firstName}</bdi></>;
  const links: { icon: AccountIconName; label: string; href: string }[] = [
    { icon: "overview", label: account.overview, href: accountHref(scope) },
    { icon: "orders", label: account.orders, href: customerShopHref(scope, "/orders") },
    { icon: "addresses", label: account.addresses, href: accountHref(scope, "addresses") },
    { icon: "invoices", label: account.invoices, href: accountHref(scope, "invoices") },
    { icon: "invoices", label: locale === "ar" ? "المدفوعات" : "Payments", href: accountHref(scope, "payments") },
    { icon: "overview", label: locale === "ar" ? "الإشعارات" : "Notifications", href: accountHref(scope, "notifications") },
    { icon: "profile", label: account.profile, href: accountHref(scope, "profile") },
  ];

  return <dialog id={id} ref={drawer} className="customer-account-drawer" aria-labelledby={titleId}
    onClick={(event) => {
      if (event.target === event.currentTarget) drawer.current?.close();
    }}>
    <div className="customer-account-drawer-panel">
      <header className="customer-account-drawer-header">
        <h2 id={titleId}>{catalog.categories}</h2>
        <form method="dialog">
          <button type="submit" className="drawer-close" aria-label={catalog.closeMenu}>×</button>
        </form>
      </header>
      <nav className="drawer-links customer-category-drawer-links" aria-labelledby={titleId}>
        <Link href={customerShopHref(scope)} aria-current={allProductsCurrent ? "page" : undefined}
          onClick={() => drawer.current?.close()}>{catalog.allProducts}</Link>
        {categories.map((category) => <Link key={category.id}
          href={customerShopHref(scope, "", { category: String(category.id) })}
          aria-current={String(category.id) === categoryId ? "page" : undefined}
          onClick={() => drawer.current?.close()}>
          <bdi>{category.name}</bdi><span className="account-link-arrow" aria-hidden="true" />
        </Link>)}
      </nav>
      <section className="customer-account-drawer-section" aria-labelledby={accountId}>
        <div className="customer-account-drawer-identity">
          <span className="account-drawer-avatar"><AccountIcon name="profile" /></span>
          <div>
            <h2 id={accountId} data-drawer-account-title tabIndex={-1}>{account.title}</h2>
            {greeting && <p>{greeting}</p>}
          </div>
        </div>
        <nav className="customer-account-drawer-links" aria-labelledby={accountId}>
          {links.map(({ icon, label, href }) => <Link key={href} href={href} onClick={() => drawer.current?.close()}>
            <AccountIcon name={icon} /><span>{label}</span><span className="account-link-arrow" aria-hidden="true" />
          </Link>)}
        </nav>
      </section>
      <footer className="customer-account-drawer-footer">
        <CustomerSignOut scope={scope} label={common.signOut} errorLabel={account.signOutError} />
      </footer>
    </div>
  </dialog>;
}

