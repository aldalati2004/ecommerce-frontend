"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { ContextPicker, type StoreOption } from "@/features/store-context/context-picker";
import { shopHref } from "@/features/store-context/navigation";
import { CustomerDrawerTrigger } from "@/shared/layout/customer-account-drawer";
import type { CatalogCategory } from "./categories";

export function CatalogNavigation({ categories, categoryId, scope, stores, branches, section, locale, searching, currencies, signedIn }: {
  categories: CatalogCategory[];
  categoryId?: string;
  scope: ShopScope;
  stores: StoreOption[];
  branches: StoreOption[];
  section: string;
  locale: ShopLocale;
  searching: boolean;
  currencies: string[];
  signedIn: boolean;
}) {
  const { catalog } = shopMessages(locale);
  const drawer = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const dialogId = useId();
  const allProducts = shopHref(scope.store, scope.branch, "", new URLSearchParams({ currency: scope.currency ?? "USD" }));
  const allProductsCurrent = !categoryId && !section && !searching ? "page" : undefined;

  function categoryLink(id: number) {
    return shopHref(scope.store, scope.branch, "", new URLSearchParams({ category: String(id), currency: scope.currency ?? "USD" }));
  }

  return (
    <div className={signedIn ? "catalog-nav catalog-nav-customer" : "catalog-nav"}>
      <div className="shell catalog-nav-inner">
        {signedIn ? <CustomerDrawerTrigger className="catalog-menu-button" section="categories">
          <span className="catalog-menu-icon" aria-hidden="true" />
          {catalog.categories}
        </CustomerDrawerTrigger> : <button type="button" className="catalog-menu-button" onClick={() => drawer.current?.showModal()}
          aria-haspopup="dialog" aria-controls={dialogId}>
          <span className="catalog-menu-icon" aria-hidden="true" />
          {catalog.categories}
        </button>}
        <nav className="catalog-links" aria-label={catalog.categories}>
          <Link href={allProducts} aria-current={allProductsCurrent}>{catalog.allProducts}</Link>
          {categories.slice(0, 4).map((category) => (
            <Link key={category.id} href={categoryLink(category.id)}
              aria-current={categoryId === String(category.id) ? "page" : undefined}>
              <bdi>{category.name}</bdi>
            </Link>
          ))}
        </nav>
        {!signedIn && <ContextPicker stores={stores} branches={branches} scope={scope} section={section} locale={locale} currencies={currencies} categoryId={categoryId} />}
      </div>
      {!signedIn && <dialog id={dialogId} className="category-drawer" ref={drawer} aria-labelledby={heading}
        onClick={(event) => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}>
        <div className="drawer-inner">
          <header className="drawer-header">
            <h2 id={heading}>{catalog.categories}</h2>
            <form method="dialog">
              <button type="submit" className="drawer-close" aria-label={catalog.closeMenu}>×</button>
            </form>
          </header>
          <nav className="drawer-links" aria-label={catalog.categories}>
            <Link href={allProducts} aria-current={allProductsCurrent}
              onClick={() => drawer.current?.close()}>{catalog.allProducts}</Link>
            {categories.map((category) => (
              <Link key={category.id} href={categoryLink(category.id)} onClick={() => drawer.current?.close()}
                aria-current={categoryId === String(category.id) ? "page" : undefined}>
                <bdi>{category.name}</bdi>
              </Link>
            ))}
          </nav>
        </div>
      </dialog>}
    </div>
  );
}
