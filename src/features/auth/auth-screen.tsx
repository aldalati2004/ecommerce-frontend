import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthForm, type AuthMode } from "./auth-form";
import { passwordResetEmailCookie, pendingSelection, verificationEmailCookie } from "./session";
import { shopHref, shopReturn } from "@/features/store-context/navigation";
import { displayQuantity } from "@/shared/i18n/locale";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { ShopHeader } from "@/shared/layout/shop-header";
import { ShopLoading } from "@/shared/layout/shop-loading";
import { LanguageSelect } from "@/shared/layout/language-select";
import { ThemeSwitch } from "@/shared/layout/theme-switch";
import { PanelIcon } from "@/features/panel/display";
import type { SearchParams } from "@/features/catalog/catalog";
import { laravel } from "@/shared/api/laravel";

type Props = { mode: AuthMode; searchParams: Promise<SearchParams> };

async function ScreenContent({ mode, searchParams }: Props) {
  const [params, selection, jar, locale, phonePolicy] = await Promise.all([
    searchParams, pendingSelection(), cookies(), getShopLocale(),
    mode === "register" ? laravel<{ verification_required: boolean }>("registration/phone").catch(() => undefined) : undefined,
  ]);
  const { auth, common } = shopMessages(locale);
  const verificationEmail = jar.get(verificationEmailCookie)?.value;
  const resetEmail = jar.get(passwordResetEmailCookie)?.value;
  if (mode === "verify" && !verificationEmail) redirect("/login");
  if (mode === "reset" && !resetEmail) redirect("/shop/forgot-password");

  const back = selection ? shopHref(selection.store, selection.branch) : "/shop";
  const login = mode === "login";
  const titles = { login: common.signIn, register: common.signUp, verify: auth.verifyTitle, forgot: auth.forgotTitle, reset: auth.resetTitle };
  return (
    <>
      {login ? <header className="auth-workspace-bar">
        <Link href={back}><PanelIcon name="store" />{auth.back}</Link>
        <div><LanguageSelect locale={locale} /><ThemeSwitch locale={locale} /></div>
      </header> : <ShopHeader locale={locale} />}
      <main className={login ? "shell auth-page auth-workspace" : "shell auth-page"}>
        <div className="auth-card">
          {!login && <Link className="text-link" href={back}>{auth.back}</Link>}
          <h1>{titles[mode]}</h1>
          {mode === "verify" && <p className="muted">{auth.verifyPrompt} <bdi>{verificationEmail}</bdi>.</p>}
          {mode === "forgot" && <p className="muted">{auth.resetPrompt}</p>}
          {mode === "reset" && <p className="muted">{auth.resetRequested} <bdi>{resetEmail}</bdi>.</p>}
          {selection && (
            <p className="notice">{auth.pendingItem(displayQuantity(selection.quantity, locale))}</p>
          )}
          {mode === "login" && params.verified === "1" && <p className="notice success" role="status">{auth.verified}</p>}
          {mode === "login" && params.password === "reset" && <p className="notice success" role="status">{auth.resetSuccess}</p>}
          {mode === "login" && params.expired === "1" && <p className="notice" role="status">{locale === "ar" ? "انتهت صلاحية الجلسة. سجّل دخولك من جديد." : "Your session expired. Please sign in again."}</p>}
          {mode === "login" && params.denied === "1" && <p className="notice error" role="alert">{locale === "ar" ? "ما عندك صلاحية الوصول لهاللوحة." : "This account cannot access that dashboard."}</p>}
          {mode === "verify" && params.delivery === "unavailable" && (
            <p className="notice error" role="alert">{auth.deliveryUnavailable}</p>
          )}
          <AuthForm mode={mode} locale={locale} phoneVerificationRequired={phonePolicy?.verification_required}
            continueTo={mode === "login" ? shopReturn(params.continue) : undefined} />
          {login && <Link className="text-link auth-alternative" href="/shop/forgot-password">{auth.forgotTitle}</Link>}
          {mode === "reset" && <Link className="text-link auth-alternative" href="/shop/forgot-password">{auth.resetChangeEmail}</Link>}
          {mode === "login" ? <Link className="button secondary auth-alternative" href="/shop/register">{common.signUp}</Link> :
            <Link className="text-link auth-alternative" href="/login">{auth.backToLogin}</Link>}
        </div>
      </main>
    </>
  );
}

export function AuthScreen(props: Props) {
  return <Suspense fallback={<ShopLoading />}><ScreenContent {...props} /></Suspense>;
}
