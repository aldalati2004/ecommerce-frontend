import type { SetStateAction } from "react";
import Link from "next/link";
import { customerShopHref } from "@/features/account/navigation";
import { CatalogImage } from "@/features/catalog/catalog-image";
import { moneyLabel } from "@/features/checkout/copy";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import type { CartItem, CartMoney } from "./api";
import { availability, quantityValue, stepQuantity } from "./state";

export function Amount({ value }: { value: CartMoney }) {
  return <bdi dir="ltr">{moneyLabel(value.amount, value.currency)}</bdi>;
}

export function TrashIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7" />
  </svg>;
}

export type Edit = { id: number; text: string; typed: boolean };

export function CartLine({ item, brand, scope, locale, draft, edit, remove, locked, feedback }: {
  item: CartItem; brand?: string; scope: ShopScope; locale: ShopLocale;
  draft?: Edit; edit: (value: SetStateAction<Edit | null>) => void; remove: () => void; locked: boolean;
  feedback?: string;
}) {
  const ar = locale === "ar";
  const { cart, common } = shopMessages(locale);
  const { product, variant, quantity, max_quantity: max } = item;
  const stock = availability(item);
  const unavailable = stock === "unavailable" || stock === "soldOut";
  const name = latinDigits(product?.name ?? cart.unavailableItem);
  const href = product && variant && stock !== "unavailable"
    ? customerShopHref(scope, "/products/" + product.id, { variant: String(variant.id) }) : null;
  const image = <CatalogImage source={product?.image_url ?? null} name="" width={168} height={168} />;
  const text = draft?.text ?? String(quantity);
  const parsed = quantityValue(text, max ?? 0);
  const current = parsed === "invalid" ? quantity : Number(text);
  const limit = max && displayQuantity(max, locale);
  const warning = draft && parsed === "invalid" ? cart.invalidQuantity
    : draft && parsed === "excess" ? (ar ? "الكمية المطلوبة تتجاوز الحد المتاح لهذا الصنف. الحد الأقصى " : "Quantity exceeds the available limit. Maximum ") + limit
    : stock === "short" ? (ar ? "الكمية في السلة أكبر من المخزون. خفّضها إلى " + limit + " أو أقل." : "Not enough stock. Reduce the quantity to " + limit + " or less.")
    : stock === "review" ? latinDigits(item.issues[0].message) : null;
  const availabilityText = stock === "unavailable" ? cart.unavailableItem
    : stock === "soldOut" ? (ar ? "نفدت الكمية في هذا الفرع" : "Out of stock at this branch")
    : stock === "short" || stock === "low" ? (ar ? "كمية محدودة" : "Low stock") : (ar ? "متوفر" : "In stock");
  const noteId = "cart-warning-" + item.id;
  const selection = (value: number) => value === quantity ? null : { id: item.id, text: String(value), typed: false };
  function step(delta: number) {
    if (!max) return;
    edit(previous => {
      const value = previous?.id === item.id ? quantityValue(previous.text, Number.MAX_SAFE_INTEGER) : quantity;
      const start = typeof value === "number" ? value : quantity;
      return selection(stepQuantity(start, delta, max));
    });
  }
  return <article className="cart-line" aria-labelledby={"cart-name-" + item.id}>
    {href ? <Link className="basket-photo" href={href} tabIndex={-1} aria-hidden="true" prefetch={false}>{image}</Link>
      : <div className="basket-photo">{image}</div>}
    <div className="basket-info">
      <div className="basket-meta">
        {brand && <bdi>{latinDigits(brand)}</bdi>}
        <span className="market-stock" data-stock={!unavailable} data-low={stock === "low" || stock === "short"}>{availabilityText}</span>
      </div>
      <h2 id={"cart-name-" + item.id}>{href ? <Link href={href} prefetch={false}><bdi>{name}</bdi></Link> : <bdi>{name}</bdi>}</h2>
      {variant && <div className="basket-attributes">
        {variant.options.map(({ name: label, value }, index) => <span key={index}>
          {label && <><bdi>{latinDigits(label)}</bdi> </>}<bdi>{latinDigits(value)}</bdi>
        </span>)}
        {variant.sku && <span><bdi dir="ltr">SKU {latinDigits(variant.sku)}</bdi></span>}
      </div>}
      {variant && <p className="basket-unit">{ar ? "سعر القطعة" : "Unit price"} <Amount value={item.unit_price} /></p>}
    </div>
    {variant && <div className="basket-line-total">
      <small>{ar ? "المجموع" : "Subtotal"}</small><strong><Amount value={item.line_total} /></strong>
    </div>}
    <div className="basket-row-actions">
      {!unavailable && max !== null ? <div className="cart-item-controls" dir="ltr" role="group" aria-label={common.quantity}>
        <button type="button" aria-label={ar ? "إنقاص الكمية" : "Decrease quantity"} disabled={locked || current <= 1}
          onClick={() => step(-1)}>−</button>
        <input name="quantity" type="text" inputMode="numeric" value={text} autoComplete="off"
          aria-label={common.quantity} aria-invalid={!!warning} aria-describedby={warning ? noteId : undefined}
          readOnly={locked} onFocus={event => event.currentTarget.select()}
          onChange={event => edit({ id: item.id, text: latinDigits(event.target.value), typed: true })}
          onKeyDown={event => {
            if (locked) return;
            if (event.key === "Escape") edit(null);
            if (event.key === "Enter" && typeof parsed === "number") edit(selection(parsed));
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              step(event.key === "ArrowUp" ? 1 : -1);
            }
          }} />
        <button type="button" aria-label={ar ? "زيادة الكمية" : "Increase quantity"} disabled={locked || current >= max}
          onClick={() => step(1)}>+</button>
      </div> : <span>{common.quantity} {displayQuantity(quantity, locale)}</span>}
      <button type="button" className="basket-remove" disabled={locked} onClick={remove}>
        <TrashIcon />{ar ? "إزالة" : "Remove"}
      </button>
      {draft && typeof parsed !== "number" && <button className="basket-reset" type="button" onClick={() => edit(null)}>
        {ar ? "تراجع" : "Reset"}
      </button>}
      {feedback && <small className="basket-saved" role="status">{feedback}</small>}
    </div>
    {warning && <p className="basket-warning" id={noteId} role="alert">{warning}</p>}
  </article>;
}
