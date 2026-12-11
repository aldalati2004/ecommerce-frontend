"use client";

import { useActionState, useState } from "react";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { ConfirmAccountAction } from "@/features/account/forms";
import { useRetryDelay } from "@/features/auth/use-retry-delay";
import { changeCart } from "./actions";

export function CartControls({ scope, id, variantId, quantity, max, locale }: {
  scope: ShopScope; id: number; variantId: number | null; quantity: number; max: number | null; locale: ShopLocale;
}) {
  const [state, submit, pending] = useActionState(changeCart.bind(null, scope, id, variantId), {});
  const [draft, setDraft] = useState(String(quantity));
  const waiting = useRetryDelay(state.retryAt);
  const ar = locale === "ar";
  return <form action={submit} className="cart-item-controls">
    {max !== null && max > 0 && <>
      <label>{ar ? "الكمية" : "Quantity"} <input name="quantity" type="number" min={1} max={max} step={1} value={draft}
        onChange={(event) => setDraft(event.currentTarget.value)} disabled={pending} required /></label>
      <button type="button" className="button secondary" aria-label={ar ? "إنقاص الكمية" : "Decrease quantity"}
        disabled={pending || Number(draft) <= 1} onClick={() => setDraft(String(Math.max(1, Number(draft) - 1)))}>−</button>
      <button type="button" className="button secondary" aria-label={ar ? "زيادة الكمية" : "Increase quantity"}
        disabled={pending || Number(draft) >= max} onClick={() => setDraft(String(Math.min(max, Number(draft) + 1)))}>+</button>
      <button name="intent" value="update" className="button secondary" disabled={pending || waiting || Number(draft) === quantity}>
        {ar ? "تحديث الكمية" : "Update quantity"}
      </button>
    </>}
    <button name="intent" value="remove" formNoValidate className="button secondary" disabled={pending || waiting}>{ar ? "إزالة" : "Remove"}</button>
    {state.error && <p role="alert" className="notice error">{state.error}</p>}
  </form>;
}

export function ClearCart({ scope, locale }: { scope: ShopScope; locale: ShopLocale }) {
  const ar = locale === "ar";
  return <ConfirmAccountAction locale={locale} label={ar ? "إفراغ السلة" : "Clear cart"}
    message={ar ? "إزالة جميع العناصر من سلة هذا الفرع." : "Remove every item from this branch’s cart."}
    action={(state, form) => {
      form.set("intent", "clear");
      return changeCart(scope, 0, null, state, form);
    }} />;
}
