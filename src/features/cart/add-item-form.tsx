"use client";

import { useActionState } from "react";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { addItem } from "./actions";

export function AddItemForm({ scope, variantId, available, locale, productId, unitPrice, quantityPicker = true }: {
  scope: ShopScope; variantId: number; available: number; locale: ShopLocale; quantityPicker?: boolean;
  productId?: number; unitPrice?: string;
}) {
  const [error, submit, pending] = useActionState(addItem, "");
  const { common, cart } = shopMessages(locale);
  return (
    <form action={submit} className={quantityPicker ? "add-form" : "add-form add-form-compact"}>
      <input type="hidden" name="store" value={scope.store} />
      <input type="hidden" name="branch" value={scope.branch} />
      {productId && <input type="hidden" name="productId" value={productId} />}
      {unitPrice && <input type="hidden" name="unitPrice" value={unitPrice} />}
      <input type="hidden" name="variantId" value={variantId} />
      <input type="hidden" name="currency" value={scope.currency ?? "USD"} />
      {quantityPicker ? <label>{common.quantity}<input type="number" name="quantity" inputMode="numeric"
        min={1} max={available} defaultValue={1} required /></label> : <input type="hidden" name="quantity" value="1" />}
      <button className="button primary" disabled={pending}>{pending ? common.waiting : cart.add}</button>
      {error && <p className="notice error" role="alert">{error}</p>}
    </form>
  );
}
