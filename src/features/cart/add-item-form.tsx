"use client";

import { useActionState } from "react";
import type { AdditionSelection } from "./api";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { addItem } from "./actions";

export function AddItemForm({ item, available, locale, quantityPicker = true }: {
  item: AdditionSelection; available: number | null; locale: ShopLocale; quantityPicker?: boolean;
}) {
  const [error, submit, pending] = useActionState(addItem.bind(null, item), "");
  const { common, cart } = shopMessages(locale);
  const limit = locale === "ar" ? "وصلت للحد الأقصى" : "Limit reached";
  return (
    <form action={submit} className={quantityPicker ? "add-form" : "add-form add-form-compact"}>
      {quantityPicker && available ? <label>{common.quantity}<input type="number" name="quantity" inputMode="numeric"
        min={1} max={available} defaultValue={1} required /></label> : <input type="hidden" name="quantity" value="1" />}
      <button className="button primary" disabled={pending || !available}>{pending ? common.waiting : available === 0 ? limit : cart.add}</button>
      {available === null && <p className="notice error" role="alert">{cart.loadFailed}</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
    </form>
  );
}
