import Link from "next/link";
import { customerShopHref } from "@/features/account/navigation";
import { AddItemForm } from "@/features/cart/add-item-form";
import type { Cart } from "@/features/cart/api";
import { remaining } from "../details/variants";
import { moneyLabel } from "@/features/checkout/copy";
import { productImageUrl, type ShopScope } from "@/shared/api/laravel";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { CatalogImage } from "../catalog-image";
import type { CatalogVariant } from "../catalog";
import { brandNames } from "./home-data";

export async function ProductCard({ variant, scope, locale, page = 1, brandLabel, cart }: {
  cart: Cart | null | undefined;
  variant: CatalogVariant; scope: ShopScope; locale: ShopLocale; page?: number; brandLabel?: string;
}) {
  const { product, available_quantity: stock } = variant;
  const { amount, currency } = variant.price_money.local;
  const line = cart?.items.find(entry => entry.variant?.id === variant.id);
  const { catalog } = shopMessages(locale);
  const name = latinDigits(product.name);
  const brand = brandLabel ?? (await brandNames(scope, page)).get(product.id);
  const href = customerShopHref(scope, "/products/" + product.id, { variant: String(variant.id) });
  const options = product.variant_count !== 1;
  const ar = locale === "ar";

  return <article className="market-card">
    <Link className="market-photo" href={href} aria-label={name} prefetch={false}>
      <CatalogImage source={productImageUrl(product.image_url)} name={name} width={420} height={420} />
    </Link>
    <div className="market-info">
      {brand && <small className="market-brand"><bdi>{latinDigits(brand)}</bdi></small>}
      <h3><Link title={name} href={href} prefetch={false}><bdi>{name}</bdi></Link></h3>
      <strong className="market-price"><bdi dir="ltr">{moneyLabel(amount, currency)}</bdi></strong>
      <span className="market-stock" data-stock={stock > 0}>
        {stock > 0 ? catalog.available(displayQuantity(stock, locale)) : catalog.outOfStock}
      </span>
      {options ? <Link className="button secondary" href={href} prefetch={false}>{ar ? "اختر الخيارات" : "Choose options"}</Link>
        : stock > 0 ? <AddItemForm item={{ ...scope, productId: product.id, variantId: variant.id, amount: String(amount), currency, inCart: line?.quantity ?? 0 }}
          available={cart === null ? null : remaining(stock, line)} locale={locale} quantityPicker={false} />
        : <button type="button" className="button secondary" disabled>{ar ? "نفدت الكمية" : "Sold out"}</button>}
    </div>
  </article>;
}
