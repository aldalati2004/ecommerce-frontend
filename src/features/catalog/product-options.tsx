"use client";

import { useState, type ReactNode } from "react";
import { AddItemForm } from "@/features/cart/add-item-form";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { ProductGallery } from "./product-gallery";

export type ProductOption = {
  id: number; productId: number; sku: string; quantity: number; limit: number; inCart: number;
  price: string; amount: string; currency: string; photos: string[]; specs: { name: string; value: string }[];
};

export function ProductOptions({ name, description, options, initialId, scope, locale, fulfillment }: {
  name: string; description: string | null; options: ProductOption[]; initialId?: number; scope: ShopScope; locale: ShopLocale;
  fulfillment: ReactNode;
}) {
  const [active, setActive] = useState(initialId ?? options.find(({ quantity }) => quantity > 0)?.id ?? options[0]?.id);
  const item = options.find(({ id }) => id === active) ?? options[0];
  const { catalog } = shopMessages(locale);
  if (!item) return null;
  const available = item.quantity > 0;
  return <article className="product-card product-detail-card">
    <ProductGallery key={item.photos.join("|")} photos={item.photos} name={name} locale={locale} />
    <div className="product-body">
      <h1 id="products-title" dir="auto">{name}</h1>
      <p className="price"><bdi dir="ltr">{latinDigits(item.price)}</bdi></p>
      {options.length > 1 && <label>{catalog.productOptions}
        <select name="product-option" value={item.id} onChange={(event) => setActive(Number(event.currentTarget.value))}>
          {options.map((option) => <option value={option.id} key={option.id}>
            {option.specs.length ? option.specs.map(({ value }) => value).join(" · ") + " — " : ""}{option.sku}
          </option>)}
        </select>
      </label>}
      <div className="shop-product-status" aria-live="polite">
        <span className={available ? "stock" : "stock stock-empty"}><span aria-hidden="true" />
          {available ? catalog.available(displayQuantity(item.quantity, locale)) : catalog.outOfStock}</span>
        <bdi className="sku" dir="ltr">{item.sku}</bdi>
      </div>
      {available && <AddItemForm key={item.id} item={{ ...scope, productId: item.productId, variantId: item.id,
        amount: item.amount, currency: item.currency, inCart: item.inCart }} available={item.limit} locale={locale} />}
      {fulfillment}
      {description && <p className="product-description" dir="auto">{description}</p>}
      {!!item.specs.length && <dl className="shop-specifications">
        {item.specs.map(({ name, value }, index) => <div key={name + index}><dt><bdi>{name}</bdi></dt><dd><bdi>{value}</bdi></dd></div>)}
      </dl>}
    </div>
  </article>;
}
