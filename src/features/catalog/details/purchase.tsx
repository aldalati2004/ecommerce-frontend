"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { customerShopHref } from "@/features/account/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import type { Option } from "./product-view";
import { addSelection } from "./add";
import { Icon } from "./icon";

export function Availability({ option, locale }: { option: Option; locale: ShopLocale }) {
  const { catalog } = shopMessages(locale);
  return <span className="market-stock" data-stock={option.quantity > 0}>
    {option.quantity > 0 ? catalog.available(displayQuantity(option.quantity, locale)) : catalog.outOfStock}
  </span>;
}

export function Purchase({ option, scope, locale, cartReady }: {
  option: Option; scope: ShopScope; locale: ShopLocale; cartReady: boolean;
}) {
  const ar = locale === "ar";
  const { cart, common } = shopMessages(locale);
  const { limit, quantity: stock, price } = option;
  const [count, setCount] = useState(1);
  const quantity = Math.max(1, Math.min(count, limit));
  const [result, submit, pending] = useActionState(addSelection.bind(null, {
    ...scope, variantId: option.id, productId: option.productId, amount: option.amount,
    currency: option.currency, inCart: option.inCart,
  }), {});
  const action = useRef<HTMLButtonElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const [offscreen, setOffscreen] = useState(false);
  const cartUrl = customerShopHref(scope, "/cart");

  useEffect(() => {
    if (!action.current || !limit) return;
    const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting));
    observer.observe(action.current);
    return () => observer.disconnect();
  }, [limit]);

  useEffect(() => {
    if (result.added || result.error) message.current?.scrollIntoView({ block: "nearest" });
  }, [result]);

  const label = pending ? common.waiting : !stock ? (ar ? "نفدت الكمية" : "Sold out") : cart.add;

  return <form action={submit} className="pd-form">
    <div className="pd-summary">
      <strong className="pd-price" dir="ltr">{price}</strong>
      <Availability option={option} locale={locale} />
    </div>
    {limit > 0 && <div className="pd-quantity">
      <span>{common.quantity}</span>
      <div role="group" dir="ltr" aria-label={common.quantity}>
        <button type="button" aria-label={ar ? "إنقاص الكمية" : "Decrease quantity"} disabled={pending || quantity <= 1}
          onClick={() => setCount(quantity - 1)}><Icon name="minus" /></button>
        <output aria-live="polite">{quantity}</output>
        <input type="hidden" name="quantity" value={quantity} />
        <button type="button" aria-label={ar ? "زيادة الكمية" : "Increase quantity"} disabled={pending || quantity >= limit}
          onClick={() => setCount(quantity + 1)}><Icon name="plus" /></button>
      </div>
    </div>}
    {!cartReady && <p role="alert">{cart.loadFailed}</p>}
    {!!option.inCart && <p className="pd-in-cart">
      <Link className="text-link" href={cartUrl}>{ar ? "في السلة" : "In cart"} · {option.inCart}</Link>
      {!limit && stock > 0 && <span>{ar ? "وصلت للحد الأقصى" : "Limit reached"}</span>}
    </p>}
    <button className="button pd-add" ref={action} disabled={!limit || pending} type="submit">
      <Icon name="cart" />{label}
    </button>
    {offscreen && limit > 0 && !result.added && !result.error && <div className="pd-dock">
      <strong dir="ltr">{price}</strong>
      <button className="button pd-add" disabled={pending} type="submit"><Icon name="cart" />{label}{quantity > 1 && " × " + quantity}</button>
    </div>}
    <div ref={message} className="pd-feedback" aria-live="polite">
      {!pending && result.error && <p role="alert">{result.error} <Link className="text-link" href={cartUrl}>{common.cart}</Link></p>}
      {!pending && !!result.added && <>
        <p role="status"><Icon name="check" />{ar ? "تمت الإضافة إلى السلة" : "Added to cart"} · {result.added}</p>
        <Link href={cartUrl} className="button secondary">{ar ? "عرض السلة" : "View cart"}</Link>
        <Link href={customerShopHref(scope)} className="text-link">{ar ? "متابعة التسوّق" : "Continue shopping"}</Link>
      </>}
    </div>
  </form>;
}
