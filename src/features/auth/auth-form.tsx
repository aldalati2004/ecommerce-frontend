"use client";

import { startTransition, useActionState, useState, type ChangeEvent } from "react";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { login, register, resendCode, sendRegistrationPhoneCode, verifyEmail } from "./actions";
import { requestPasswordReset, resendPasswordReset, resetPassword } from "./password-reset-actions";
import { useRetryDelay } from "./use-retry-delay";

export type AuthMode = "login" | "register" | "verify" | "forgot" | "reset";

const actions = { login, register, verify: verifyEmail, forgot: requestPasswordReset, reset: resetPassword };

export function AuthForm({ mode, locale, continueTo, phoneVerificationRequired }: {
  mode: AuthMode; locale: ShopLocale; continueTo?: string; phoneVerificationRequired?: boolean;
}) {
  const action = actions[mode];
  const [state, submit, pending] = useActionState(action, {});
  const [resendState, resend, resending] = useActionState(mode === "reset" ? resendPasswordReset : resendCode, {});
  const [phoneState, sendPhone, sendingPhone] = useActionState(sendRegistrationPhoneCode, {});
  const waiting = useRetryDelay(state.retryAt);
  const resendWaiting = useRetryDelay(resendState.retryAt);
  const phoneWaiting = useRetryDelay(phoneState.retryAt);
  const { common, auth } = shopMessages(locale);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [loginMethod, setLoginMethod] = useState<"email" | "phone">("email");
  const [loginPhone, setLoginPhone] = useState("");
  const [signup, setSignup] = useState({ f_name: "", l_name: "", email: "", phone: "", phone_code: "", password: "", password_confirmation: "" });
  const signingIn = mode === "login";
  const signingInByPhone = signingIn && loginMethod === "phone";
  const registering = mode === "register";
  const codeEntry = mode === "verify" || mode === "reset";
  const needsPhoneCode = registering && (phoneVerificationRequired || !!state.phoneCodeError);
  const phoneError = state.phoneError ?? phoneState.phoneError;
  const labels = { login: common.signIn, register: common.signUp, verify: auth.verify, forgot: auth.sendResetCode, reset: auth.changePassword };

  function signupInput(name: keyof typeof signup) {
    if (!registering) return {};
    return {
      value: signup[name],
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const value = event.currentTarget.value;
        setSignup((previous) => ({ ...previous, [name]: value }));
      },
    };
  }

  function requestPhoneCode() {
    const data = new FormData();
    data.set("email", signup.email);
    data.set("phone", signup.phone);
    startTransition(() => sendPhone(data));
  }

  return (
    <>
      <form className="auth-form" action={submit}>
        {continueTo && <input type="hidden" name="continue" value={continueTo} />}
        {registering && (
          <div className="form-columns">
            <label>{auth.firstName}<input name="f_name" autoComplete="given-name" maxLength={50} required {...signupInput("f_name")} /></label>
            <label>{auth.lastName}<input name="l_name" autoComplete="family-name" maxLength={50} required {...signupInput("l_name")} /></label>
          </div>
        )}
        {signingIn && (
          <>
            <input type="hidden" name="login_method" value={loginMethod} />
            <fieldset className="auth-login-method">
              <legend>{auth.loginMethod}</legend>
              <button type="button" aria-pressed={loginMethod === "email"} onClick={() => setLoginMethod("email")}>{auth.email}</button>
              <button type="button" aria-pressed={loginMethod === "phone"} onClick={() => setLoginMethod("phone")}>{auth.phone}</button>
            </fieldset>
          </>
        )}
        {codeEntry ? (
          <label>{auth.code}
            <input name="code" dir="ltr" autoComplete="one-time-code" minLength={12} maxLength={12}
              pattern="[A-Za-z0-9_]{12}" autoCapitalize="none" spellCheck={false} required />
          </label>
        ) : signingInByPhone ? (
          <label key="login-phone">{auth.phone}
            <input type="tel" name="phone" dir="ltr" autoComplete="username" maxLength={40} placeholder="+963…" required
              value={loginPhone} onChange={(event) => setLoginPhone(event.currentTarget.value)}
              aria-invalid={!!state.phoneError} aria-describedby={state.phoneError ? "login-phone-error" : "login-phone-hint"} />
            {state.phoneError ? <small id="login-phone-error" className="panel-field-error" role="alert">{state.phoneError}</small>
              : <small id="login-phone-hint" className="muted">{auth.phoneHint}</small>}
          </label>
        ) : <label key="auth-email">{auth.email}<input type="email" name="email" dir="ltr" autoComplete={signingIn ? "username" : "email"} maxLength={255} required {...signupInput("email")} /></label>}
        {registering && <label>{auth.phone}
          <input type="tel" name="phone" dir="ltr" autoComplete="tel" maxLength={40} required
            placeholder="+963…" aria-invalid={!!phoneError} aria-describedby={phoneError ? "signup-phone-error" : "signup-phone-hint"} {...signupInput("phone")} />
          {phoneError ? <small id="signup-phone-error" className="panel-field-error" role="alert">{phoneError}</small>
            : <small id="signup-phone-hint" className="muted">{auth.phoneHint}</small>}
        </label>}
        {needsPhoneCode && <>
          <button type="button" className="button secondary" onClick={requestPhoneCode} disabled={pending || sendingPhone || phoneWaiting}>
            {sendingPhone ? common.waiting : auth.sendSms}
          </button>
          {phoneState.notice && <p className="notice" role="status">{phoneState.notice}</p>}
          {phoneState.error && <p className="notice error" role="alert">{phoneState.error}</p>}
          <label>{auth.phoneCode}
            <input name="phone_code" dir="ltr" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required
              aria-invalid={!!state.phoneCodeError} aria-describedby={state.phoneCodeError ? "signup-phone-code-error" : undefined} {...signupInput("phone_code")} />
            {state.phoneCodeError && <small id="signup-phone-code-error" className="panel-field-error" role="alert">{state.phoneCodeError}</small>}
          </label>
        </>}
        {(mode === "login" || mode === "reset" || registering) && <>
          <label>{mode === "reset" ? auth.newPassword : auth.password}
            <input type={mode === "login" && passwordVisible ? "text" : "password"} name="password" dir="ltr" minLength={8}
              autoComplete={mode === "login" ? "current-password" : "new-password"} required {...signupInput("password")} />
          </label>
          {mode === "login" && <button type="button" className="auth-password-toggle" aria-pressed={passwordVisible}
            onClick={() => setPasswordVisible(!passwordVisible)}>
            {passwordVisible ? (locale === "ar" ? "إخفاء كلمة السر" : "Hide password") : (locale === "ar" ? "إظهار كلمة السر" : "Show password")}
          </button>}
          {(registering || mode === "reset") && (
            <label>{auth.passwordConfirmation}
              <input type="password" name="password_confirmation" dir="ltr" minLength={8} autoComplete="new-password" required {...signupInput("password_confirmation")} />
            </label>
          )}
        </>}
        {state.error && <p className="notice error" role="alert">{state.error}</p>}
        <button className="button primary" disabled={pending || sendingPhone || waiting}>
          {pending ? common.waiting : labels[mode]}
        </button>
      </form>
      {codeEntry && (
        <form action={resend} className="resend">
          <button type="submit" className="button secondary" disabled={resending || resendWaiting}>
            {resending ? auth.resending : auth.resend}
          </button>
          {resendState.notice && <p role="status">{resendState.notice}</p>}
          {resendState.error && <p className="notice error" role="alert">{resendState.error}</p>}
        </form>
      )}
    </>
  );
}
