"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AddressForm } from "@/features/account/forms";
import { accountCopy } from "@/features/account/copy";
import type { CartItem } from "@/features/cart/api";
import { lineSnapshot } from "@/features/cart/state";
import { CatalogImage } from "@/features/catalog/catalog-image";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopHref } from "@/features/store-context/navigation";
import { useRetryDelay } from "@/features/auth/use-retry-delay";
import { checkoutAction, saveCheckoutAddress } from "./actions";
import { checkoutCopy, moneyLabel, shippingEstimate, shippingLabel } from "./copy";
import {
  checkoutPaymentCode, type Address, type CheckoutSelection, type CheckoutState, type CurrencyCode, type CurrencyOption,
  type PaymentMethod, type ShippingMethod,
} from "./types";

export function CheckoutForm({ scope, items, saved, addresses: initialAddresses, shipping, methods, currencies, locale, itemCount, selection }: {
  items: CartItem[]; saved: boolean;
  scope: ShopScope; addresses: Address[]; shipping: ShippingMethod[]; methods: PaymentMethod[];
  currencies: CurrencyOption[]; locale: ShopLocale; itemCount: number;
  selection: CheckoutSelection;
}) {
  const copy = checkoutCopy(locale);
  const [addresses, setAddresses] = useState(initialAddresses);
  const [addressId, setAddressId] = useState(selection.addressId);
  const [discarded, setDiscarded] = useState<CheckoutState["reviewed"]>();
  const [shippingId, setShippingId] = useState(selection.shippingId);
  const [paymentId, setPaymentId] = useState(selection.paymentId);
  const [shamCurrency, setShamCurrency] = useState<CurrencyCode>(
    selection.currency,
  );
  const ar = locale === "ar";
  const [editing, setEditing] = useState<"new" | "edit" | null>(addresses.length ? null : "new");
  const current = addresses.find(address => address.id === addressId);
  const [display, setDisplay] = useState({ items, quantity: itemCount });
  const [state, submit, pending] = useActionState(async (previous: CheckoutState, form: FormData) => {
    const shownCurrency = display.items[0]?.unit_price.currency;
    const visible = {
      currency: shownCurrency,
      quantity: display.quantity,
      lines: lineSnapshot(display.items, shownCurrency === form.get("currency")),
    };
    const result = await checkoutAction(scope, current, visible, previous, form);
    const updated = result.refreshedCart ?? result.reviewed;
    if (updated) setDisplay({ items: updated.items, quantity: updated.quantity });
    const fresh = result.refreshedAddresses;
    if (fresh) {
      setAddresses(fresh);
      if (!fresh.some(address => address.id === addressId)) {
        setAddressId(fresh[0]?.id ?? 0);
        if (!fresh.length) setEditing("new");
      }
    }
    return result;
  }, {});
  const waiting = useRetryDelay(state.retryAt);
  const activeMethod = methods.find((item) => item.id === paymentId);
  const sham = activeMethod?.code === "sham_cash";
  const currency = sham ? shamCurrency : "USD";
  const reviewed = state.reviewed === discarded ? undefined : state.reviewed;
  const canReview = !editing && addressId > 0 && shippingId > 0 && paymentId > 0 && (!sham || currencies.length > 0);
  const quote = reviewed?.currency === currency && reviewed.addressId === addressId && reviewed.shippingId === shippingId && reviewed.paymentId === paymentId
    ? reviewed.quote : null;
  function remember(name: string, value: string | number) {
    const next = new URL(window.location.href);
    next.searchParams.delete("saved");
    next.searchParams.set(name, String(value));
    window.history.replaceState(window.history.state, "", next.toString());
  }

  return (
    <div className="checkout-flow checkout-review">
      <div className="checkout-options">
        <section className="checkout-address checkout-card" aria-labelledby="address-heading">
          <h2 id="address-heading">{copy.address}</h2>
          {addresses.length ? (
            <label className="checkout-address-picker">{copy.choose}
              <select disabled={pending || !!editing} name="address_id" value={addressId}
                onChange={(event) => {
                  const id = Number(event.currentTarget.value);
                  setDiscarded(state.reviewed);
                  setAddressId(id);
                  remember("address", id);
                }} required>
                {addresses.map((address) => (
                  <option key={address.id} value={address.id}>{latinDigits([address.address_line, address.city, address.country, address.postal_code].join(", "))}</option>
                ))}
              </select>
            </label>
          ) : <p className="muted">{copy.noAddresses}</p>}
          {current && !editing && <p className="checkout-destination">
            <bdi>{latinDigits([current.address_line, current.city, current.country, current.postal_code].join(", "))}</bdi>
          </p>}
          {saved && !editing && !state.error && <p className="notice success" role="status">{accountCopy(locale).saved}</p>}
          {addresses.length > 0 && <div className="checkout-links">
            {editing ? <button className="button secondary" type="button" onClick={() => setEditing(null)}>{ar ? "إلغاء" : "Cancel"}</button> : <>
              <button className="button secondary" disabled={pending} type="button" onClick={() => setEditing("edit")}>{ar ? "تعديل العنوان" : "Edit address"}</button>
              <button className="button secondary" disabled={pending} type="button" onClick={() => setEditing("new")}>{copy.addAddress}</button>
            </>}
          </div>}
          {editing && <AddressForm key={editing} scope={scope} locale={locale} saveAction={saveCheckoutAddress}
            address={editing === "edit" ? current : undefined} selection={{ payment: paymentId, shipping: shippingId, currency: shamCurrency }} />}
        </section>
        <section className="checkout-card" aria-labelledby="shipping-heading">
          <h2 id="shipping-heading">{copy.shipping}</h2>
          {shipping.length ? (
            <div className="checkout-choice-list" role="group" aria-labelledby="shipping-heading">
              {shipping.map((method) => <label className="checkout-choice" key={method.id}>
                <input type="radio" disabled={pending || !!editing} name="shipping" value={method.id} checked={method.id === shippingId}
                  onChange={() => { setDiscarded(state.reviewed); setShippingId(method.id); remember("shipping", method.id); }} />
                <bdi>{shippingLabel(method, locale)}</bdi>
                <span className="muted">{shippingEstimate(method, locale)}</span>
              </label>)}
            </div>
          ) : <p className="muted">{copy.noShipping}</p>}
        </section>
        <section className="checkout-card" aria-labelledby="payment-heading">
          <h2 id="payment-heading">{copy.payment}</h2>
          {methods.length ? (
            <div className="checkout-choice-list" role="group" aria-labelledby="payment-heading">
              {methods.map((item) => <label className="checkout-choice" key={item.id}>
                <input type="radio" disabled={pending || !!editing} name="payment" value={item.id} checked={item.id === paymentId}
                  onChange={() => { setDiscarded(state.reviewed); setPaymentId(item.id); remember("payment", item.id); }} />
                <span>{checkoutPaymentCode(item) === "cash" ? copy.cash : copy.sham}</span>
              </label>)}
            </div>
          ) : <p className="muted">{copy.noPayments}</p>}
          {sham && currencies.length ? (
            <label>{copy.currency}
              <select disabled={pending || !!editing} name="currency" value={currency} onChange={(event) => {
                const next = event.currentTarget.value;
                if (next === "USD" || next === "SYP") { setDiscarded(state.reviewed); setShamCurrency(next); remember("currency", next); }
              }}>
                {currencies.map((item) => <option key={item.code} value={item.code}>{item.label} ({item.code})</option>)}
              </select>
              <span className="muted">{copy.shamAfterOrder}</span>
            </label>
          ) : null}
          {sham && !currencies.length && <p className="muted">{copy.noCurrencies}</p>}
        </section>
      </div>
      <section className="checkout-card checkout-summary" aria-labelledby="checkout-summary-label">
        <h2 id="checkout-summary-label">{copy.summary}</h2>
        <p>{copy.items} · <bdi>{displayQuantity(display.quantity, locale)}</bdi></p>
        <ul className="checkout-products">
          {display.items.map(item => <li key={item.id}>
            <CatalogImage source={item.product?.image_url ?? null} name="" width={64} height={64} />
            <div>
              <strong><bdi>{latinDigits(item.product?.name ?? item.variant?.sku ?? "")}</bdi></strong>
              {item.variant && <small><bdi>{latinDigits(item.variant.sku)}</bdi>
                {item.variant.options.map(option => <span key={JSON.stringify([option.name, option.value])}> · <bdi>
                  {latinDigits([option.name, option.value].filter(Boolean).join(" · "))}
                </bdi></span>)}
              </small>}
              <div><span>{ar ? "الكمية" : "Quantity"} <bdi>{displayQuantity(item.quantity, locale)}</bdi></span>
                {item.line_total.currency === currency && <strong><bdi dir="ltr">{moneyLabel(item.line_total.amount, currency)}</bdi></strong>}
              </div>
            </div>
          </li>)}
        </ul>
        {!quote && <p className="muted">{ar ? "احسب الإجمالي مع الشحن بعملة الدفع" : "Calculate the total including shipping in"} <bdi>{currency}</bdi></p>}
        {quote && (
          <dl className="checkout-amounts" aria-live="polite">
            <div><dt>{copy.shippingCost}</dt><dd><bdi dir="ltr">{moneyLabel(quote.shipping, quote.currency_code)}</bdi></dd></div>
            <div><dt>{copy.total}</dt><dd data-checkout-total><bdi dir="ltr">{moneyLabel(quote.total, quote.currency_code)}</bdi></dd></div>
          </dl>
        )}
        {state.error && <p className="notice error" role="alert">{state.error}</p>}
        {state.outcomeUnknown && (
          <div role="status">
            <p>{locale === "ar" ? "قد يكون الطلب انحفظ. راجع طلباتك والسلة قبل إعادة المحاولة." : "The order may have been created. Check your orders and cart before retrying."}</p>
            <Link className="text-link" href={shopHref(scope.store, scope.branch, "/orders")}>{copy.orders}</Link>{" · "}
            <Link className="text-link" href={shopHref(scope.store, scope.branch, "/cart")}>{locale === "ar" ? "عرض السلة" : "View cart"}</Link>
          </div>
        )}
        <form className="checkout-summary-form" action={submit}>
          <input type="hidden" name="address_id" value={addressId} />
          <input type="hidden" name="shipping_method_id" value={shippingId} />
          <input type="hidden" name="payment_method_id" value={paymentId} />
          <input type="hidden" name="currency" value={currency} />
          <button type="submit" name="intent" value={quote ? "place" : "review"} className="button primary" disabled={!canReview || pending || waiting || state.outcomeUnknown}>
            {pending ? copy.pending : quote ? copy.confirm : copy.review}
          </button>
        </form>
      </section>
    </div>
  );
}
