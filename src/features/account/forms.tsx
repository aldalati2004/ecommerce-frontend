"use client";

import { useActionState } from "react";
import { checkoutCopy } from "@/features/checkout/copy";
import type { Address } from "@/features/checkout/types";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { saveAddress, saveProfile, type AccountState } from "./actions";
import { accountCopy } from "./copy";
import type { CustomerProfile } from "./data";

function SaveFeedback({ state, pending, label, locale }: { state: AccountState; pending: boolean; label: string; locale: ShopLocale }) {
  const copy = accountCopy(locale);
  return <div className="account-form-footer">
    <button className="button primary" disabled={pending}>{pending ? copy.saving : label}</button>
    {state.error && <p className="notice error" role="alert">{state.error}</p>}
    {state.saved && <p className="notice success" role="status">{copy.saved}</p>}
  </div>;
}

export function ProfileForm({ scope, locale, profile }: { scope: ShopScope; locale: ShopLocale; profile: CustomerProfile }) {
  const copy = accountCopy(locale);
  const [state, submit, pending] = useActionState(saveProfile.bind(null, scope), {});
  return <form className="auth-form account-form" action={submit}>
    <div className="form-columns">
      {([{ name: "f_name", label: copy.firstName, autocomplete: "given-name" },
        { name: "l_name", label: copy.lastName, autocomplete: "family-name" }] as const).map(({ name, label, autocomplete }) => {
        const error = state.fieldErrors?.[name];
        return <div key={name} className="account-name-field">
          <label>{label}<input name={name} defaultValue={state.values?.[name] ?? profile[name]}
            autoComplete={autocomplete} maxLength={50} dir="auto" required aria-invalid={Boolean(error)}
            aria-describedby={error ? name + "-error" : undefined} /></label>
          {error && <span id={name + "-error"} className="account-field-error" role="alert">{error}</span>}
        </div>;
      })}
    </div>
    <dl className="account-contact">
      <div><dt>{copy.email}</dt><dd><bdi dir="ltr">{profile.email}</bdi></dd></div>
      <div><dt>{copy.phone}</dt><dd>{profile.phone ? <bdi dir="ltr">{profile.phone}</bdi> : copy.missingPhone}</dd></div>
    </dl>
    <SaveFeedback state={state} pending={pending} label={copy.save} locale={locale} />
  </form>;
}

export function AddressForm({ scope, locale, address }: { scope: ShopScope; locale: ShopLocale; address?: Address }) {
  const copy = checkoutCopy(locale);
  const [state, submit, pending] = useActionState(saveAddress.bind(null, scope, address?.id ?? null), {});
  return <form className="auth-form account-form" action={submit}>
    <label>{copy.addressLine}<input name="address_line" defaultValue={address?.address_line} autoComplete="street-address" maxLength={255} dir="auto" required /></label>
    <div className="form-columns">
      <label>{copy.city}<input name="city" defaultValue={address?.city} autoComplete="address-level2" maxLength={255} dir="auto" required /></label>
      <label>{copy.country}<input name="country" defaultValue={address?.country} autoComplete="country-name" maxLength={255} dir="auto" required /></label>
    </div>
    <label>{copy.postalCode}<input name="postal_code" defaultValue={address?.postal_code} autoComplete="postal-code" maxLength={255} dir="auto" required /></label>
    <SaveFeedback state={state} pending={pending} label={copy.saveAddress} locale={locale} />
  </form>;
}
