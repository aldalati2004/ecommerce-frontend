import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthForm, type AuthMode } from "./auth-form";
import { passwordResetEmailCookie, pendingSelection, verificationEmailCookie, resetCooldown, verificationCooldown } from "./session";
import { authPath, displayCurrencyCode, shopHref, shopReturn } from "@/features/store-context/navigation";
import { latinDigits } from "@/shared/i18n/locale";
import { CatalogImage } from "@/features/catalog/catalog-image";
import { moneyLabel } from "@/features/checkout/copy";
import { productImageUrl } from "@/shared/api/laravel";
import { pendingVariant } from "./pending-product";
import { checkSelection, selectionNotice } from "./selection";
import { SelectionTime } from "./selection-time";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { maskEmail } from "./presentation";
import "./auth.css";
import { ShopLoading } from "@/shared/layout/shop-loading";
import { LanguageSelect } from "@/shared/layout/language-select";
import { ThemeSwitch } from "@/shared/layout/theme-switch";
import type { SearchParams } from "@/features/catalog/catalog";
import { laravel } from "@/shared/api/laravel";

type Props = { mode: AuthMode; searchParams: Promise<SearchParams> };

async function ScreenContent({ mode, searchParams }: Props) {
  const [params, jar, locale, phonePolicy] = await Promise.all([
    searchParams, cookies(), getShopLocale(),
    mode === "register" ? laravel<{ verification_required: boolean }>("registration/phone").catch(() => undefined) : undefined,
  ]);
  const { auth, common } = shopMessages(locale);
  const verificationEmail = jar.get(verificationEmailCookie)?.value;
  const resetEmail = jar.get(passwordResetEmailCookie)?.value;
  const ar = locale === "ar";
  const adding = params.add === "1" && (typeof params.selection === "string" && params.selection || true);
  const pending = adding ? await pendingSelection() : null;
  const selection = pending?.selection === adding ? pending : null;
  const row = selection && await pendingVariant(selection);
  const issue = selection ? checkSelection(selection, row) : adding ? (pending ? "replaced" : "expired") : undefined;
  const description = row?.specifications?.map(s => s.value).filter(Boolean).join(" · ") || row?.sku;
  const amount = row?.price_money?.local;
  const destination = shopReturn(params.continue);
  const href = (path: string) => authPath(path, destination, adding);
  if (mode === "verify" && !verificationEmail) redirect(href("/login"));
  if (mode === "reset" && !resetEmail) redirect(href("/shop/forgot-password"));
  const retryAt = Number(jar.get(mode === "verify" ? verificationCooldown : resetCooldown)?.value) || undefined;
  const back = selection ? shopHref(selection.store, selection.branch, selection.productId ? "/products/" + selection.productId : "",
    new URLSearchParams({ currency: displayCurrencyCode(selection.currency), ...(selection.productId ? { variant: String(selection.variantId) } : {}) }))
    : destination?.replace(/^(\/shop\/[a-z0-9-]+)\/(?:cart|checkout|orders|account|invoices)(?:\/\d+)?\?/, "$1?") ?? "/shop";
  const titles = { login: common.signIn, register: common.signUp, verify: auth.verifyTitle, forgot: auth.forgotTitle, reset: auth.resetTitle };
  const intro = {
    login: ar ? "أهلاً بعودتك" : "Welcome back",
    register: ar ? "حساب زبون جديد" : "New customer",
    verify: ar ? "تأكيد الحساب" : "Account verification",
    forgot: ar ? "استعادة الحساب" : "Account recovery",
    reset: ar ? "استعادة الحساب" : "Account recovery",
  };
  return <div className="shop-access" dir={ar ? "rtl" : "ltr"} lang={locale}>
    <header className="access-top"><div className="shell">
      <Link className="wordmark" href={back}>
        <span className="wordmark-icon" aria-hidden="true">{ar ? "م" : "S"}</span>{common.store}
      </Link>
      <div><LanguageSelect locale={locale} /><ThemeSwitch locale={locale} /></div>
    </div></header>
    <main className="shell access-main">
      <div className="auth-card" data-mode={mode} data-choice={!!selection}>
        <div className="access-title"><p>{intro[mode]}</p><h1>{titles[mode]}</h1></div>
        {mode === "verify" && params.registered === "1" && <p className="notice success" role="status">
          {ar ? "أُنشئ حسابك. أكّد بريدك لتسجيل الدخول." : "Account created. Verify your email to sign in."}
        </p>}
        {mode === "verify" && <p className="muted">{auth.verifyPrompt} <bdi dir="ltr">{maskEmail(verificationEmail)}</bdi>.</p>}
        {mode === "forgot" && <p className="muted">{auth.resetPrompt}</p>}
        {mode === "reset" && <p className="muted">{auth.resetRequested} <bdi dir="ltr">{maskEmail(resetEmail)}</bdi>.</p>}
        {selection && row && amount && <section className="access-selection">
          <div className="selection-item">
            <Link href={back} className="selection-image" aria-label={auth.back}>
              <CatalogImage source={productImageUrl(row.product.image_url ?? row.product.image_urls?.[0] ?? null)}
                name={latinDigits(row.product.name)} width={80} height={80} />
            </Link>
            <div>
              <strong dir="auto">{latinDigits(row.product.name)}</strong>
              {description && <small dir="auto">{latinDigits(description)}</small>}
              <div className="selection-price">
                <span>{ar ? "الكمية" : "Quantity"} {selection.quantity}</span>
                <bdi dir="ltr">{moneyLabel(amount.amount, amount.currency)}</bdi>
                <span>{ar ? "للقطعة" : "each"}</span>
              </div>
            </div>
          </div>
          {!issue && <SelectionTime until={selection.expiresAt} ar={ar} replaced={selection.replaced} />}
        </section>}
        {issue && <p className="notice error" role="alert">{selectionNotice(issue, locale)}</p>}
        {mode === "login" && params.verified === "1" && <p className="notice success" role="status">{auth.verified}</p>}
        {mode === "login" && params.password === "reset" && <p className="notice success" role="status">{auth.resetSuccess}</p>}
        {mode === "login" && params.expired === "1" && <p className="notice" role="status">{locale === "ar" ? "انتهت صلاحية الجلسة. سجّل دخولك من جديد." : "Your session expired. Please sign in again."}</p>}
        {mode === "login" && params.denied === "1" && <p className="notice error" role="alert">{locale === "ar" ? "ما عندك صلاحية الوصول لهاللوحة." : "This account cannot access that dashboard."}</p>}
        {mode === "verify" && params.delivery === "unavailable" && (
          <p className="notice error" role="alert">{auth.deliveryUnavailable}</p>
        )}
        <AuthForm mode={mode} locale={locale} phoneVerificationRequired={phonePolicy?.verification_required}
          adding={adding} blocked={issue} continueTo={destination} resendAt={retryAt} forgotHref={href("/shop/forgot-password")} />
        {mode === "reset" && <Link className="text-link auth-alternative" href={href("/shop/forgot-password")}>{auth.resetChangeEmail}</Link>}
        <div className="access-secondary">
          {mode === "login" ? <>
            <span>{ar ? "جديد في المتجر؟" : "New to the store?"}</span>
            <Link className="text-link" href={href("/shop/register")}>{common.signUp}</Link>
          </> : <Link className="text-link" href={href("/login")}>{auth.backToLogin}</Link>}
        </div>
      </div>
      <Link className="access-back text-link" href={back}><span aria-hidden="true">{ar ? "→" : "←"}</span>{auth.back}</Link>
    </main>
  </div>;
}

export function AuthScreen(props: Props) {
  return <Suspense fallback={<ShopLoading />}><ScreenContent {...props} /></Suspense>;
}
