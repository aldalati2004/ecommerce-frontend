"use client";

import { useActionState, useState } from "react";
import { ConfirmAccountAction } from "@/features/account/forms";
import { useRetryDelay } from "@/features/auth/use-retry-delay";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { cancelCustomerOrder, requestCustomerReturn } from "./order-actions";
import type { CustomerOrder } from "./order-types";
import { returnableItems } from "./order-eligibility";

export function OrderControls({ order, scope, locale }: { order: CustomerOrder; scope: ShopScope; locale: ShopLocale }) {
  const ar = locale === "ar";
  const items = order.can_return ? returnableItems(order.sale_order_items, order.returns ?? []) : [];
  return <>
    {order.can_cancel && <ConfirmAccountAction locale={locale} action={cancelCustomerOrder.bind(null, scope, order.id)}
      label={ar ? "إلغاء الطلب" : "Cancel order"}
      message={ar ? "أكد إلغاء الطلب وإرجاع الكمية المحجوزة للمخزون." : "Confirm cancellation and release the reserved items."} />}
    {items.length > 0 && <ReturnForm scope={scope} orderId={order.id} items={items} locale={locale} />}
  </>;
}

function ReturnForm({ scope, orderId, items, locale }: {
  scope: ShopScope; orderId: number; items: ReturnType<typeof returnableItems>; locale: ShopLocale;
}) {
  const ar = locale === "ar";
  const [state, submit, pending] = useActionState(requestCustomerReturn.bind(null, scope, orderId), {});
  const [selected, setSelected] = useState(items[0].id);
  const retrying = useRetryDelay(state.retryAt);
  const item = items.find(({ id }) => id === selected) ?? items[0];
  const blocked = pending || retrying;
  return <details className="checkout-return-form">
    <summary>{ar ? "طلب إرجاع منتج" : "Request a return"}</summary>
    <form action={submit} className="auth-form">
      <label>{ar ? "المنتج" : "Item"}
        <select name="sale_order_item_id" value={item.id} onChange={(event) => setSelected(Number(event.currentTarget.value))}>
          {items.map((value) => <option key={value.id} value={value.id}>{value.product_name ?? value.sku}</option>)}
        </select>
        {state.fieldErrors?.sale_order_item_id && <small role="alert">{state.fieldErrors.sale_order_item_id}</small>}
      </label>
      <label>{ar ? "الكمية" : "Quantity"}
        <input name="quantity" type="number" min={1} max={item.remaining} defaultValue={state.values?.quantity ?? 1} required />
        {state.fieldErrors?.quantity && <small role="alert">{state.fieldErrors.quantity}</small>}
      </label>
      <label>{ar ? "سبب الإرجاع" : "Reason"}
        <textarea name="reason" defaultValue={state.values?.reason} required maxLength={500} rows={3} />
        {state.fieldErrors?.reason && <small role="alert">{state.fieldErrors.reason}</small>}
      </label>
      <button className="button primary" disabled={blocked}>{pending ? "…" : ar ? "إرسال الطلب" : "Submit return request"}</button>
      {state.error && <p className="notice error" role="alert">{state.error}</p>}
      {state.saved && <p className="notice success" role="status">{ar ? "تم إرسال طلب الإرجاع." : "Return requested."}</p>}
    </form>
  </details>;
}
