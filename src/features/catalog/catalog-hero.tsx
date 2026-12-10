import Image from "next/image";
import Link from "next/link";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";

type FeaturedProduct = { name: string; image: string; price: string; href: string; category?: string; categoryHref?: string };

export function CatalogHero({ locale, featured }: { locale: ShopLocale; featured?: FeaturedProduct }) {
  const { catalog } = shopMessages(locale);
  if (!featured) return null;
  return (
    <section className="shop-category-hero" aria-labelledby="storefront-title">
      <div><h1 id="storefront-title"><bdi>{featured.category ?? featured.name}</bdi></h1>
        {featured.category && <p><bdi>{featured.name}</bdi></p>}
        <Link className="button primary hero-action" href={featured.categoryHref ?? featured.href}>{catalog.browse}<span className="forward-arrow" aria-hidden="true" /></Link>
      </div>
      <Link className="shop-hero-photo" href={featured.href} aria-label={featured.name}>
        <Image unoptimized src={featured.image} alt="" width={580} height={330} preload />
      </Link>
    </section>
  );
}
