"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useId, useState, type ComponentProps } from "react";
import { latinDigits } from "@/shared/i18n/locale";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { login, register, resendCode, sendRegistrationPhoneCode, verifyEmail } from "./actions";
import { requestPasswordReset, resendPasswordReset, resetPassword } from "./password-reset-actions";
import { pastedCode } from "./selection";
import { useRetryDelay } from "./use-retry-delay";

export type AuthMode = "login" | "register" | "verify" | "forgot" | "reset";

const actions = { login, register, verify: verifyEmail, forgot: requestPasswordReset, reset: resetPassword };

function AuthField({ label, message, hint, ar, ...input }: ComponentProps<"input"> & {
  label: string; message?: string; hint?: string; ar: boolean;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  const [invalid, setInvalid] = useState("");
  const secret = input.type === "password";
  const error = invalid || message;
  function validation(field: HTMLInputElement) {
    const state = field.validity;
    if (state.valueMissing) return ar ? "هذا الحقل مطلوب." : "This field is required.";
    if (state.typeMismatch) return ar ? "أدخل بريداً إلكترونياً صالحاً." : "Enter a valid email address.";
    if (field.name === "code" && state.patternMismatch) return ar ? "أدخل 12 محرفاً من الأحرف الإنجليزية والأرقام و _ فقط." : "Use exactly 12 letters (A–Z, a–z), digits or underscores.";
    if (state.tooShort || state.patternMismatch) return hint ?? (ar ? "راجع القيمة المدخلة." : "Check this value.");
    if (field.name === "password_confirmation" && field.form && new FormData(field.form).get("password") !== field.value) {
      return ar ? "كلمتا المرور غير متطابقتين." : "The passwords must match.";
    }
    return "";
  }
  return <div className="access-field">
    <label htmlFor={id}>{label}</label>
    <div className={secret ? "access-secret" : undefined}>
      <input {...input} onPaste={event => {
        if (input.name !== "code") return;
        const code = pastedCode(event.clipboardData.getData("text"));
        event.preventDefault();
        if (!code) {
          setInvalid(ar ? "انسخ الرمز كاملاً من البريد دون نص إضافي." : "Copy the complete 12-character code without extra text.");
          return;
        }
        setInvalid("");
        input.onPaste?.(event);
      }} id={id} type={secret && show ? "text" : input.type} required
        aria-invalid={!!error} aria-describedby={error || hint ? id + "-hint" : undefined}
        onInvalid={event => setInvalid(validation(event.currentTarget))}
        onBlur={event => { if (event.currentTarget.value) setInvalid(validation(event.currentTarget)); }}
        onChange={event => {
          if (input.type === "tel" || input.name === "phone_code") event.currentTarget.value = latinDigits(event.currentTarget.value);
          setInvalid("");
          input.onChange?.(event);
        }} />
      {secret && <button className="access-eye" type="button" aria-pressed={show} aria-controls={id}
        aria-label={show ? (ar ? "إخفاء كلمة السر" : "Hide password") : (ar ? "إظهار كلمة السر" : "Show password")}
        onClick={() => setShow(!show)}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" /><circle cx="12" cy="12" r="3.1" />
          {show && <path d="M3 3L21 21" />}
        </svg>
      </button>}
    </div>
    {error ? <small className="access-error" role="alert" id={id + "-hint"}>{latinDigits(error)}</small>
      : hint && <small className="muted" id={id + "-hint"}>{hint}</small>}
  </div>;
}

function ResendTime({ until }: { until?: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!until) return;
    const update = () => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setSeconds(left);
      if (!left) clearInterval(timer);
    };
    const timer = window.setInterval(update, 1000);
    update();
    return () => clearInterval(timer);
  }, [until]);
  return seconds > 0 ? <bdi dir="ltr"> ({seconds})</bdi> : null;
}

export function AuthForm({ mode, locale, continueTo, phoneVerificationRequired, adding, blocked, forgotHref, resendAt }: {
  adding: boolean | string; blocked?: string; forgotHref: string; resendAt?: number;
  mode: AuthMode; locale: ShopLocale; continueTo?: string; phoneVerificationRequired?: boolean;
}) {
  const action = actions[mode];
  const [state, submit, pending] = useActionState(action, {});
  const [resendState, resend, resending] = useActionState(mode === "reset" ? resendPasswordReset : resendCode, {});
  const [phoneState, sendPhone, sendingPhone] = useActionState(sendRegistrationPhoneCode, {});
  const waiting = useRetryDelay(state.retryAt);
  const until = resendState.retryAt ?? resendAt;
  const resendWaiting = useRetryDelay(until);
  const phoneWaiting = useRetryDelay(phoneState.retryAt);
  const { common, auth } = shopMessages(locale);
  const ar = locale === "ar";
  const [loginMethod, setLoginMethod] = useState<"email" | "phone">("email");
  const [values, setValues] = useState<Record<string, string>>({});
  const signingIn = mode === "login";
  const registering = mode === "register";
  const codeEntry = mode === "verify" || mode === "reset";
  const needsPhoneCode = registering && (phoneVerificationRequired || !!state.phoneCodeError);
  const labels = { login: common.signIn, register: common.signUp, verify: auth.verify, forgot: auth.sendResetCode, reset: auth.changePassword };
  const passwordHint = mode === "reset" ? (ar ? "8 محارف على الأقل، بحد أقصى 72 بايت." : "At least 8 characters, up to 72 bytes.")
    : (ar ? "8 محارف على الأقل." : "At least 8 characters.");
  // Field errors belong to the submitted values, not the shopper's next correction.
  const [edited, setEdited] = useState<Record<string, typeof state>>({});
  function field(name: string, label: string, autoComplete: string, props: ComponentProps<"input"> & { hint?: string } = {}) {
    const error = edited[name] === state ? undefined : state.fields?.[name] ?? (name === "phone" ? state.phoneError : undefined);
    // Preserve text or autofill entered before hydration. The last edit is also the
    // form reset value when a server action returns field errors.
    return <AuthField key={name} label={label} name={name} autoComplete={autoComplete} ar={ar}
      message={error ?? (name === "phone" ? phoneState.phoneError : undefined)} {...props} defaultValue={values[name] ?? ""}
      onPaste={event => {
        const code = pastedCode(event.clipboardData.getData("text"));
        if (code) {
          event.currentTarget.value = code;
          setValues(previous => ({ ...previous, code }));
          setEdited(previous => ({ ...previous, code: state }));
        }
      }}
      onChange={event => {
        const value = event.currentTarget.value;
        if (error) setEdited(previous => ({ ...previous, [name]: state }));
        setValues(previous => ({ ...previous, [name]: value }));
      }} />;
  }

  function requestPhoneCode(form: HTMLFormElement | null) {
    if (!form) return;
    const data = new FormData();
    data.set("email", form.querySelector<HTMLInputElement>('input[name="email"]')?.value ?? "");
    data.set("phone", form.querySelector<HTMLInputElement>('input[name="phone"]')?.value ?? "");
    startTransition(() => sendPhone(data));
  }

  return <>
    <form className="auth-form" action={submit} aria-busy={pending}>
      {continueTo && <input type="hidden" name="continue" value={continueTo} />}
      {adding && <input type="hidden" name="add" value="1" />}
      {typeof adding === "string" && <input type="hidden" name="selection" value={adding} />}
      {blocked && <input type="hidden" name="blocked" value={blocked} />}
      {registering && <div className="form-columns">
        {field("f_name", auth.firstName, "given-name", { maxLength: 50, dir: "auto" })}
        {field("l_name", auth.lastName, "family-name", { maxLength: 50, dir: "auto" })}
      </div>}
      {signingIn && <>
        <input type="hidden" name="login_method" value={loginMethod} />
        <fieldset className="auth-login-method">
          <legend className="visually-hidden">{auth.loginMethod}</legend>
          <button type="button" disabled={pending} aria-pressed={loginMethod === "email"} onClick={() => setLoginMethod("email")}>{auth.email}</button>
          <button type="button" disabled={pending} aria-pressed={loginMethod === "phone"} onClick={() => setLoginMethod("phone")}>{auth.phone}</button>
        </fieldset>
      </>}
      {codeEntry ? field("code", auth.code, "one-time-code", {
        dir: "ltr", minLength: 12, maxLength: 12, pattern: "[A-Za-z0-9_]{12}", autoCapitalize: "none", autoCorrect: "off", inputMode: "text", enterKeyHint: mode === "reset" ? "next" : "done", spellCheck: false,
        hint: ar ? "12 محرفاً مع مراعاة حالة الأحرف. الرمز صالح لمدة 10 دقائق." : "12 characters, case-sensitive. Valid for 10 minutes.",
      }) : loginMethod === "email" && field("email", auth.email, signingIn ? "username" : "email", {
        type: "email", dir: "ltr", maxLength: 255, autoCapitalize: "none", spellCheck: false,
      })}
      {(registering || loginMethod === "phone") && field("phone", auth.phone, signingIn ? "username" : "tel", {
        dir: "ltr", type: "tel", maxLength: 40, placeholder: "+963…",
        hint: signingIn ? (ar ? "الدخول بالهاتف متاح لحسابات الزبائن فقط." : "Phone sign-in is for customers only.") : auth.phoneHint,
      })}
      {needsPhoneCode && <>
        <button type="button" className="button secondary" onClick={event => requestPhoneCode(event.currentTarget.form)} disabled={pending || sendingPhone || phoneWaiting}>
          {sendingPhone ? common.waiting : auth.sendSms}
        </button>
        {phoneState.notice && <p className="notice" role="status">{phoneState.notice}</p>}
        {phoneState.error && <p className="notice error" role="alert">{phoneState.error}</p>}
        {field("phone_code", auth.phoneCode, "one-time-code", { dir: "ltr", inputMode: "numeric", pattern: "[0-9]{6}", maxLength: 6 })}
      </>}
      {(signingIn || registering || mode === "reset") && <>
        {field("password", mode === "reset" ? auth.newPassword : auth.password, signingIn ? "current-password" : "new-password", {
          type: "password", dir: "ltr", minLength: 8, hint: signingIn ? undefined : passwordHint,
        })}
        {signingIn ? <Link className="access-forgot text-link" href={forgotHref}>{auth.forgotTitle}</Link>
          : field("password_confirmation", auth.passwordConfirmation, "new-password", { type: "password", dir: "ltr", minLength: 8 })}
      </>}
      {state.error && <p className="notice error" role="alert">{latinDigits(state.error)}{waiting && <ResendTime until={state.retryAt} />}</p>}
      <button className="button primary" disabled={pending || resending || sendingPhone || waiting}>
        {pending ? common.waiting : labels[mode]}
      </button>
    </form>
    {codeEntry && <form action={resend} className="resend">
      <button type="submit" className="button secondary" disabled={pending || resending || resendWaiting}>
        {resending ? auth.resending : auth.resend}{resendWaiting && <ResendTime until={until} />}
      </button>
      {resendState.notice && <p className="notice" role="status">{resendState.notice}</p>}
      {resendState.error && <p className="notice error" role="alert">{resendState.error}</p>}
    </form>}
  </>;
}
