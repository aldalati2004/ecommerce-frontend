"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useTransition, type SetStateAction } from "react";
import { customerShopHref } from "@/features/account/navigation";
import { useRetryDelay } from "@/features/auth/use-retry-delay";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { changeCart, reviewCart, type CartResult } from "./actions";
import type { Cart, CartItem } from "./api";
import { Amount, CartLine, TrashIcon, type Edit } from "./cart-line";
import { canProceed, cartSnapshot, quantityValue } from "./state";

function Arrow() {
  return <svg className="basket-arrow" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor"
    fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12h16m-7-7 7 7-7 7" />
  </svg>;
}

type Notice = CartResult & { message?: string; line?: number };
type Intent = "update" | "remove" | "clear" | "checkout";

export function ShoppingCart({ cart, scope, locale, brands, added, status }: {
  cart: Cart; scope: ShopScope; locale: ShopLocale; brands: Record<number, string>; added: boolean; status?: string;
}) {
  const ar = locale === "ar";
  const copy = shopMessages(locale).cart;
  const [draft, setDraft] = useState<Edit | null>(null);
  const [notice, setNotice] = useState<Notice>(added ? { message: status } : { error: status });
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const waiting = useRetryDelay(notice.retryAt);
  const locked = pending || waiting;
  const line = cart.items.find(item => item.id === draft?.id);
  const next = draft && line ? quantityValue(draft.text, line.max_quantity ?? 0) : null;
  const changing = !!line && next !== line.quantity;
  const valid = canProceed(cart);
  const units = displayQuantity(cart.total_quantity, locale);
  const clear = ar ? "إفراغ السلة" : "Clear cart";
  const summary = cart.summary;
  const breakdown = summary.tax || summary.shipping || summary.total.amount !== summary.subtotal.amount;

  useEffect(() => {
    if (!status) return;
    const url = new URL(location.href);
    url.searchParams.delete("status");
    window.history.replaceState(null, "", url);
  }, [status]);

  function edit(value: SetStateAction<Edit | null>) {
    if (!busy.current && !locked) {
      setNotice({});
      setDraft(value);
    }
  }

  // Serialize writes across the entire cart. Keep prices and the counter on the
  // last confirmed server render until the mutation and revalidation finish.
  function commit(intent: Intent, item?: CartItem, quantity?: number) {
    if (busy.current || locked) return;
    busy.current = true;
    setNotice({});
    start(async () => {
      try {
        const form = new FormData();
        form.set("intent", intent);
        if (intent === "clear") form.set("confirm", "yes");
        if (quantity !== undefined) form.set("quantity", String(quantity));
        const result = intent === "checkout" ? await reviewCart(scope, cartSnapshot(cart))
          : await changeCart(scope, item?.id ?? 0, item?.variant?.id ?? null, {}, form);
        if (result.error) setNotice(result);
        else if (result.saved) setNotice(intent === "update"
          ? { line: item?.id, message: ar ? "تم تحديث الكمية" : "Quantity updated" }
          : { message: intent === "remove" ? (ar ? "تمت إزالة المنتج" : "Item removed")
            : (ar ? "تم إفراغ السلة" : "Cart cleared") });
      } catch (error) {
        unstable_rethrow(error);
        setNotice({ error: ar ? "تعذّر تأكيد التعديل. أعد تحميل السلة للتحقق." : "Update not confirmed. Reload your cart to check." });
      } finally {
        setDraft(null);
        busy.current = false;
      }
    });
  }

  const save = useEffectEvent(() => {
    if (line && changing && typeof next === "number") commit("update", line, next);
  });
  useEffect(() => {
    if (!draft || !changing || locked || typeof next !== "number") return;
    const timer = window.setTimeout(save, draft.typed ? 540 : 310);
    return () => window.clearTimeout(timer);
  }, [draft, changing, locked, next]);

  const feedback = notice.error ? <div role="alert" className="basket-warning">
    {latinDigits(notice.error)}{" "}
    <a className="text-link" href={customerShopHref(scope, "/cart")}>{ar ? "تحديث السلة" : "Reload cart"}</a>
  </div> : notice.message && !notice.line ? <p role="status" className="basket-saved">{notice.message}</p> : null;

  if (!cart.items.length) return <div className="basket-empty">
    <svg width="90" height="82" viewBox="0 0 90 82" fill="none" stroke="currentColor" strokeWidth="3"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M23 24h56l-7 26H29" fill="#60def3" stroke="none" />
      <path d="M9 16h11l10 43h42M23 24h56l-7 26H29M42 31v12m17-12-2 12" />
      <circle cx="37" cy="68" r="4"/><circle cx="66" cy="68" r="4"/>
    </svg>
    <h1>{copy.empty}</h1>
    {feedback}
    <Link className="button basket-action" href={customerShopHref(scope)}>
      {ar ? "تصفّح المنتجات" : "Browse products"} <Arrow />
    </Link>
  </div>;

  return <div className="basket">
    <div className="basket-heading">
      <h1>{copy.title} <span>({units})</span></h1>
      <Link className="text-link" href={customerShopHref(scope)}>{copy.continue}<Arrow /></Link>
    </div>
    {feedback}
    <div className="basket-grid">
      <div className="basket-list" aria-busy={pending}>
        {cart.items.map(item => <CartLine key={item.id} item={item} scope={scope} locale={locale}
          brand={item.product ? brands[item.product.id] : undefined}
          draft={draft?.id === item.id ? draft : undefined} edit={edit}
          locked={locked || (changing && draft?.id !== item.id)}
          feedback={notice.line === item.id ? notice.message : undefined}
          remove={() => commit("remove", item)} />)}
        <div className="basket-clear">
          <button className="basket-remove" type="button" disabled={locked || changing} aria-haspopup="dialog"
            onClick={() => dialog.current?.showModal()}><TrashIcon />{clear}</button>
        </div>
        <dialog ref={dialog} className="basket-dialog" aria-labelledby="clear-title" aria-describedby="clear-message">
          <h2 id="clear-title">{clear}{ar ? "؟" : "?"}</h2>
          <p id="clear-message">{ar ? "سيتم حذف كل المنتجات من سلة هذا الفرع." : "This will remove every item from this branch’s cart."}</p>
          <div>
            <button className="button secondary" type="button" onClick={() => dialog.current?.close()}>{ar ? "إلغاء" : "Cancel"}</button>
            <button className="button basket-confirm" type="button" disabled={locked || changing}
              onClick={() => { dialog.current?.close(); commit("clear"); }}>{clear}</button>
          </div>
        </dialog>
      </div>
      <aside className="basket-summary" aria-labelledby="summary-title">
        <h2 id="summary-title">{ar ? "ملخّص الطلب" : "Order summary"}</h2>
        <div className="basket-facts">
          <p><span>{ar ? "عدد القطع" : "Total units"}</span><strong>{units}</strong></p>
          {breakdown && <p><span>{ar ? "مجموع المنتجات" : "Products subtotal"}</span><Amount value={summary.subtotal} /></p>}
          {summary.shipping && <p><span>{ar ? "الشحن" : "Shipping"}</span><Amount value={summary.shipping} /></p>}
          {summary.tax && <p><span>{ar ? "الضريبة" : "Tax"}</span><Amount value={summary.tax} /></p>}
        </div>
        <div className="cart-total" aria-live="polite">
          <span>{breakdown ? copy.total : ar ? "مجموع المنتجات" : "Subtotal"}</span>
          <strong><Amount value={summary.total} /></strong>
        </div>
        {!summary.shipping && <small>{ar ? "تُحسب تكلفة الشحن عند إتمام الشراء." : "Shipping is calculated at checkout."}</small>}
        {!valid && <p className="basket-warning">{ar ? "راجع المنتجات غير المتاحة والكميات للمتابعة." : "Review stock and quantities to continue."}</p>}
        <button type="button" className="button basket-action" disabled={locked || changing || !valid}
          onClick={() => commit("checkout")}>
          {pending ? (ar ? "جارٍ التحديث…" : "Updating…") : ar ? "إتمام الشراء" : "Proceed to checkout"} <Arrow />
        </button>
      </aside>
    </div>
  </div>;
}
