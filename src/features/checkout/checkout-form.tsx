"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { shopHref } from "@/features/store-context/navigation";
import { useRetryDelay } from "@/features/auth/use-retry-delay";
import { checkoutAction, saveCheckoutAddress } from "./actions";
import { checkoutCopy, moneyLabel, shippingEstimate, shippingLabel } from "./copy";
import {
  checkoutPaymentCode, type Address, type CheckoutSelection, type CheckoutState, type CurrencyCode, type CurrencyOption,
  type PaymentMethod, type ShippingMethod,
} from "./types";

export function CheckoutForm({ scope, addresses, shipping, methods, currencies, locale, itemCount, selection }: {
  scope: ShopScope; addresses: Address[]; shipping: ShippingMethod[]; methods: PaymentMethod[];
  currencies: CurrencyOption[]; locale: ShopLocale; itemCount: number;
  selection: CheckoutSelection;
}) {
  const copy = checkoutCopy(locale);
  const [addressId, setAddressId] = useState(selection.addressId);
  const [shippingId, setShippingId] = useState(selection.shippingId);
  const [paymentId, setPaymentId] = useState(selection.paymentId);
  const [shamCurrency, setShamCurrency] = useState<CurrencyCode>(
    selection.currency,
  );
  const [addressState, saveAddress, savingAddress] = useActionState(saveCheckoutAddress.bind(null, scope), {});
  const [state, submit, pending] = useActionState(checkoutAction.bind(null, scope), {} as CheckoutState);
  const waiting = useRetryDelay(state.retryAt);
  const activeMethod = methods.find((item) => item.id === paymentId);
  const sham = activeMethod?.code === "sham_cash";
  const currency = sham ? shamCurrency : "USD";
  const reviewed = state.reviewed;
  const canReview = addressId > 0 && shippingId > 0 && paymentId > 0 && (!sham || currencies.length > 0);
  const quote = reviewed?.currency === currency && reviewed.addressId === addressId && reviewed.shippingId === shippingId && reviewed.paymentId === paymentId
    ? reviewed.quote : null;
  function remember(name: string, value: string | number) {
    const next = new URL(window.location.href);
    next.searchParams.set(name, String(value));
    window.history.replaceState(window.history.state, "", next.toString());
  }

  return (
    <div className="checkout-flow">
      <section className="checkout-address checkout-card" aria-labelledby="address-heading">
        <h2 id="address-heading">{copy.address}</h2>
        {addresses.length ? (
          <label className="checkout-address-picker">{copy.choose}
            <select name="address_id" value={addressId}
              onChange={(event) => { const id = Number(event.currentTarget.value); setAddressId(id); remember("address", id); }} required>
              {addresses.map((address) => (
                <option key={address.id} value={address.id}>{address.address_line}, {address.city}, {address.country}</option>
              ))}
            </select>
          </label>
        ) : <p className="muted">{copy.noAddresses}</p>}
        <details open={addresses.length === 0 || Boolean(addressState.error)}>
          <summary>{copy.addAddress}</summary>
          <form action={saveAddress} className="auth-form">
            <input type="hidden" name="shipping" value={shippingId} />
            <input type="hidden" name="payment" value={paymentId} />
            <input type="hidden" name="currency" value={shamCurrency} />
            <label>{copy.addressLine}<input name="address_line" autoComplete="street-address" maxLength={255} required /></label>
            <div className="form-columns">
              <label>{copy.city}<input name="city" autoComplete="address-level2" maxLength={255} required /></label>
              <label>{copy.country}<input name="country" autoComplete="country-name" maxLength={255} required /></label>
            </div>
            <label>{copy.postalCode}<input name="postal_code" autoComplete="postal-code" maxLength={255} required /></label>
            {addressState.error && <p className="notice error" role="alert">{addressState.error}</p>}
            <button className="button secondary" disabled={savingAddress}>{savingAddress ? copy.pending : copy.saveAddress}</button>
          </form>
        </details>
      </section>
      <div className="checkout-form">
        <div className="checkout-options">
          <section className="checkout-card" aria-labelledby="shipping-heading">
            <h2 id="shipping-heading">{copy.shipping}</h2>
            {shipping.length ? (
              <div className="checkout-choice-list" role="group" aria-labelledby="shipping-heading">
                {shipping.map((method) => <label className="checkout-choice" key={method.id}>
                  <input type="radio" name="shipping" value={method.id} checked={method.id === shippingId}
                    onChange={() => { setShippingId(method.id); remember("shipping", method.id); }} />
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
                  <input type="radio" name="payment" value={item.id} checked={item.id === paymentId}
                    onChange={() => { setPaymentId(item.id); remember("payment", item.id); }} />
                  <span>{checkoutPaymentCode(item) === "cash" ? copy.cash : copy.sham}</span>
                </label>)}
              </div>
            ) : <p className="muted">{copy.noPayments}</p>}
            {sham && currencies.length ? (
              <label>{copy.currency}
                <select name="currency" value={currency} onChange={(event) => {
                  const next = event.currentTarget.value;
                  if (next === "USD" || next === "SYP") { setShamCurrency(next); remember("currency", next); }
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
          <p>{copy.items} <bdi>{displayQuantity(itemCount, locale)}</bdi></p>
          {quote && (
            <dl className="checkout-amounts" aria-live="polite">
              <div><dt>{copy.shippingCost}</dt><dd><bdi>{moneyLabel(quote.shipping, quote.currency_code)}</bdi></dd></div>
              <div><dt>{copy.total}</dt><dd data-checkout-total><bdi>{moneyLabel(quote.total, quote.currency_code)}</bdi></dd></div>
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
    </div>
  );
}
