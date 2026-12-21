import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { accountCopy } from "@/features/account/copy";
import { accountHref, customerShopHref } from "@/features/account/navigation";
import { latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import type { CatalogPage } from "../catalog";
import { CatalogImage } from "../catalog-image";
import { CatalogNavigation } from "../catalog-navigation";
import { homeData } from "./home-data";
import { ProductCard } from "./product-card";
import { Showcase } from "./showcase";
import "./customer-home.css";

type Navigation = ComponentProps<typeof CatalogNavigation>;

export function HomeSkeleton({ locale }: { locale: ShopLocale }) {
  return <div className="shell market-skeleton" role="status">
    <span className="visually-hidden">{locale === "ar" ? "جاري تحميل المتجر" : "Loading store"}</span>
    <div />{Array.from({ length: 5 }, (_, index) => <div key={index} />)}
  </div>;
}

export function HomeFooter({ scope, locale, categories, stores }: Navigation) {
  const account = accountCopy(locale);
  const { catalog, common } = shopMessages(locale);
  const name = stores.find(store => store.slug === scope.store)?.name;
  return <footer className="market-footer">
    <div className="shell">
      <div>
        <Link className="wordmark" href={customerShopHref(scope)}>
          <span className="wordmark-icon" aria-hidden="true">{locale === "ar" ? "م" : "S"}</span>
          <bdi>{name && latinDigits(name)}</bdi>
        </Link>
        <a href="#store-top" className="market-top">{locale === "ar" ? "العودة للأعلى" : "Back to top"} <span aria-hidden="true">↑</span></a>
      </div>
      <nav aria-label={account.title}>
        <h3>{account.title}</h3>
        <Link href={accountHref(scope)}>{account.overview}</Link>
        <Link href={accountHref(scope, "profile")}>{account.profile}</Link>
        <Link href={accountHref(scope, "addresses")}>{account.addresses}</Link>
      </nav>
      <nav aria-label={account.orders}>
        <h3>{account.orders}</h3>
        <Link href={customerShopHref(scope, "/orders")}>{account.allOrders}</Link>
        <Link href={accountHref(scope, "invoices")}>{account.invoices}</Link>
        <Link href={customerShopHref(scope, "/cart")}>{common.cart}</Link>
      </nav>
      <nav aria-label={catalog.categories}>
        <h3>{catalog.categories}</h3>
        <Link href={customerShopHref(scope)}>{catalog.allProducts}</Link>
        {categories.slice(0, 3).map(category => <Link key={category.id} prefetch={false}
          href={customerShopHref(scope, "", { category: String(category.id) })}><bdi>{latinDigits(category.name)}</bdi></Link>)}
      </nav>
    </div>
  </footer>;
}

export async function CustomerHome({ navigation, token, catalog, header, showcase, children, notice, cart }: {
  cart?: import("@/features/cart/api").Cart | null;
  navigation: Navigation; token?: string; catalog?: CatalogPage; header: ReactNode; showcase: boolean; children: ReactNode; notice?: ReactNode;
}) {
  const { scope, locale, categories } = navigation;
  const ar = locale === "ar";
  const { featured, best, again } = showcase && catalog ? await homeData(catalog, categories, scope, token)
    : { featured: [], best: [], again: [] };
  const selections = featured.map(category => ({
    ...category, href: customerShopHref(scope, "", { category: String(category.id) }),
    audio: /سماعات|headphones|audio|earbuds/i.test(category.name),
  }));
  const audio = selections.find(category => category.audio);
  const slides = [...(audio ? [audio] : []), ...selections.filter(category => !category.audio)].slice(0, 3);
  const highlights = { best: best.length > 0, again: again.length > 0 };
  const popular = new Set(best.map(variant => variant.product.category_id));
  const links = categories.map(c => ({ ...c, name: latinDigits(c.name) })).toSorted((a, b) => Number(popular.has(b.id)) - Number(popular.has(a.id)));
  return <div id="store-top" className="market" lang={locale} dir={ar ? "rtl" : "ltr"}>
    <div className="market-bar">
      {header}
      <CatalogNavigation {...navigation} categories={links} highlights={showcase ? highlights : undefined} />
    </div>
    <main className="shell market-main">
      {notice}
      {showcase && !slides.length && <h1 className="visually-hidden">{shopMessages(locale).catalog.allProducts}</h1>}
      {slides.length > 0 && <Showcase slides={slides} locale={locale} />}
      {selections.length > 0 && <section aria-labelledby="shop-categories">
        <h2 id="shop-categories">{ar ? "تسوّق حسب القسم" : "Shop by Category"}</h2>
        <div className="market-categories">
          {selections.map(category => <Link key={category.id} href={category.href} prefetch={false}>
            <span><CatalogImage source={category.image} name="" width={112} height={112} /></span>
            <bdi>{latinDigits(category.name)}</bdi>
          </Link>)}
        </div>
      </section>}
      {highlights.best && <section id="best-sellers" aria-labelledby="best-title">
        <h2 id="best-title">{ar ? "الأكثر مبيعاً" : "Best Sellers"}</h2>
        <div className="product-grid">
          {best.map(row => <ProductCard key={row.id} variant={row} scope={scope} locale={locale} cart={cart} />)}
        </div>
      </section>}
      {highlights.again && <section id="buy-again" aria-labelledby="again-title">
        <h2 id="again-title">{ar ? "اشترِ مجدداً" : "Buy Again"}</h2>
        <div className="market-again">
          {again.map(row => <ProductCard key={row.id} variant={row} scope={scope} locale={locale} cart={cart} />)}
        </div>
      </section>}
      {children}
    </main>
    <HomeFooter {...navigation} />
  </div>;
}
