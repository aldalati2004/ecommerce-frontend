"use client";

import { useActionState, useId, useRef, useState } from "react";
import { checkoutCopy } from "@/features/checkout/copy";
import type { Address } from "@/features/checkout/types";
import type { ShopScope } from "@/shared/api/laravel";
import { latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { changeAccountPassword, saveAddress, saveProfile, type AccountState } from "./actions";
import { useRetryDelay } from "@/features/auth/use-retry-delay";
import { accountCopy } from "./copy";
import type { CustomerProfile } from "./data";

function SaveFeedback({ state, pending, label, locale }: { state: AccountState; pending: boolean; label: string; locale: ShopLocale }) {
  const copy = accountCopy(locale);
  const waiting = useRetryDelay(state.retryAt);
  return <div className="account-form-footer">
    <button className="button primary" disabled={pending || waiting}>{pending ? copy.saving : label}</button>
    {state.error && <p className="notice error" role="alert">{state.error}</p>}
    {state.saved && <p className="notice success" role="status">{copy.saved}</p>}
  </div>;
}

export function ProfileForm({ scope, locale, profile }: { scope: ShopScope; locale: ShopLocale; profile: CustomerProfile }) {
  const copy = accountCopy(locale);
  const [state, submit, pending] = useActionState(saveProfile.bind(null, scope), {});
  return <form className="auth-form account-form" action={submit}>
    <div className="form-columns">
      {([{ name: "f_name", label: copy.firstName, autocomplete: "given-name", type: "text", max: 50, required: true },
        { name: "l_name", label: copy.lastName, autocomplete: "family-name", type: "text", max: 50, required: true },
        { name: "email", label: copy.email, autocomplete: "email", type: "email", max: 255, required: true },
        { name: "phone", label: copy.phone, autocomplete: "tel", type: "tel", max: 72, required: false }] as const).map(({ name, label, autocomplete, type, max, required }) => {
        const error = state.fieldErrors?.[name];
        return <div key={name} className="account-name-field">
          <label>{label}<input name={name} type={type} defaultValue={name === "phone" ? latinDigits(state.values?.[name] ?? profile[name] ?? "") : state.values?.[name] ?? profile[name] ?? ""}
            onInput={name === "phone" ? e => { e.currentTarget.value = latinDigits(e.currentTarget.value); } : undefined}
            autoComplete={autocomplete} maxLength={max} dir="auto" required={required} aria-invalid={Boolean(error)}
            aria-describedby={error ? name + "-error" : undefined} /></label>
          {error && <span id={name + "-error"} className="account-field-error" role="alert">{error}</span>}
        </div>;
      })}
    </div>
    {profile.phone_verified_at && <p className="muted">{locale === "ar" ? "رقم الهاتف مؤكّد" : "Phone verified"}</p>}
    <SaveFeedback state={state} pending={pending} label={copy.save} locale={locale} />
  </form>;
}

export function AddressForm({ scope, locale, address, saveAction = saveAddress, selection }: {
  scope: ShopScope; locale: ShopLocale; address?: Address; saveAction?: typeof saveAddress;
  selection?: { payment: number; shipping: number; currency: string };
}) {
  const copy = checkoutCopy(locale);
  const [state, submit, pending] = useActionState(saveAction.bind(null, scope, address?.id ?? null), {});
  const prefix = useId();
  const fields = [
    ["address_line", copy.addressLine, "street-address"], ["city", copy.city, "address-level2"],
    ["country", copy.country, "country-name"], ["postal_code", copy.postalCode, "postal-code"],
  ] as const;
  return <form className="auth-form account-form" action={submit}>
    {selection && Object.entries(selection).map(([name, value]) => <input type="hidden" key={name} name={name} value={value} />)}
    {fields.map(([name, label, autocomplete]) => <label key={name}>{label}
      <input name={name} defaultValue={state.values?.[name] ?? address?.[name]} autoComplete={autocomplete} maxLength={255} dir="auto" required
        aria-invalid={!!state.fieldErrors?.[name]} aria-describedby={state.fieldErrors?.[name] ? prefix + name : undefined} />
      {state.fieldErrors?.[name] && <span id={prefix + name} role="alert" className="account-field-error">{state.fieldErrors[name]}</span>}
    </label>)}
    <SaveFeedback state={state} pending={pending} label={copy.saveAddress} locale={locale} />
  </form>;
}

export function PasswordForm({ scope, locale }: { scope: ShopScope | null; locale: ShopLocale }) {
  const [state, submit, pending] = useActionState(changeAccountPassword.bind(null, scope), {});
  const [visible, setVisible] = useState(false);
  const prefix = useId();
  const ar = locale === "ar";
  const fields = [
    ["current_password", ar ? "كلمة المرور الحالية" : "Current password", "current-password"],
    ["password", ar ? "كلمة المرور الجديدة" : "New password", "new-password"],
    ["password_confirmation", ar ? "تأكيد كلمة المرور" : "Confirm password", "new-password"],
  ] as const;
  return <form className="auth-form account-form" action={submit}>
    {fields.map(([name, label, autocomplete]) => <label key={name}>{label}
      <input type={visible ? "text" : "password"} name={name} dir="ltr" autoComplete={autocomplete} required
        minLength={name === "current_password" ? undefined : 8} aria-invalid={!!state.fieldErrors?.[name]}
        aria-describedby={state.fieldErrors?.[name] ? prefix + name : undefined} />
      {state.fieldErrors?.[name] && <span id={prefix + name} className="account-field-error" role="alert">{state.fieldErrors[name]}</span>}
    </label>)}
    <button type="button" className="button secondary" aria-pressed={visible} onClick={() => setVisible(!visible)}>
      {ar ? (visible ? "إخفاء كلمات المرور" : "إظهار كلمات المرور") : (visible ? "Hide passwords" : "Show passwords")}
    </button>
    <SaveFeedback state={state} pending={pending} label={ar ? "تغيير كلمة المرور" : "Change password"} locale={locale} />
  </form>;
}

export function ConfirmAccountAction({ action, label, message, locale }: {
  action: (state: AccountState, form: FormData) => Promise<AccountState>;
  label: string; message: string; locale: ShopLocale;
}) {
  const [state, submit, pending] = useActionState(action, {});
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const waiting = useRetryDelay(state.retryAt);
  return <>
    <button type="button" className="button secondary" onClick={() => dialog.current?.showModal()}>{label}</button>
    <dialog ref={dialog} className="account-confirm" aria-labelledby={heading}>
      <h3 id={heading}>{label}</h3>
      <p>{message}</p>
      <form action={submit}>
        <input type="hidden" name="confirm" value="yes" />
        <button type="button" className="button secondary" disabled={pending} onClick={() => dialog.current?.close()}>{locale === "ar" ? "إلغاء" : "Cancel"}</button>
        <button className="button primary" disabled={pending || waiting || state.saved}>{pending ? "…" : state.saved ? (locale === "ar" ? "تم" : "Done") : label}</button>
      </form>
      {state.error && <p className="notice error" role="alert">{state.error}</p>}
    </dialog>
  </>;
}
