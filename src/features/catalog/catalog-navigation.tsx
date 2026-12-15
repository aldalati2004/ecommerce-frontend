"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import type { ShopScope } from "@/shared/api/laravel";
import { latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import type { StoreOption } from "@/features/store-context/context-picker";
import { shopHref } from "@/features/store-context/navigation";
import { CustomerDrawerTrigger } from "@/shared/layout/customer-account-drawer";
import type { CatalogCategory } from "./categories";

export function CatalogNavigation({ categories, categoryId, scope, section, locale, searching, signedIn, highlights }: {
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
  highlights?: { best: boolean; again: boolean };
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
    <div className="catalog-nav catalog-nav-customer">
      <div className="shell catalog-nav-inner">
        {signedIn ? <CustomerDrawerTrigger className="catalog-menu-button" section="categories">
          <span className="catalog-menu-icon" aria-hidden="true" />
          {highlights ? (locale === "ar" ? "كل الأقسام" : "All categories") : catalog.categories}
        </CustomerDrawerTrigger> : <button type="button" className="catalog-menu-button" onClick={() => drawer.current?.showModal()}
          aria-haspopup="dialog" aria-controls={dialogId}>
          <span className="catalog-menu-icon" aria-hidden="true" />
          {catalog.categories}
        </button>}
        <nav className="catalog-links" aria-label={catalog.categories} onKeyDown={event => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          const links = Array.from(event.currentTarget.querySelectorAll("a"));
          const index = links.indexOf(event.target as HTMLAnchorElement);
          if (index < 0) return;
          event.preventDefault();
          links[index + ((event.key === "ArrowRight") === (locale === "en") ? 1 : -1)]?.focus();
        }}>
          <Link href={highlights ? "#products" : allProducts} aria-current={allProductsCurrent}>{catalog.allProducts}</Link>
          {highlights?.best && <a href="#best-sellers">{locale === "ar" ? "الأكثر مبيعاً" : "Best Sellers"}</a>}
          {highlights?.again && <a href="#buy-again">{locale === "ar" ? "اشترِ مجدداً" : "Buy Again"}</a>}
          {categories.slice(0, 4).map((category) => (
            <Link key={category.id} href={categoryLink(category.id)}
              aria-current={categoryId === String(category.id) ? "page" : undefined}>
              <bdi>{latinDigits(category.name)}</bdi>
            </Link>
          ))}
        </nav>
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
                <bdi>{latinDigits(category.name)}</bdi>
              </Link>
            ))}
          </nav>
        </div>
      </dialog>}
    </div>
  );
}
