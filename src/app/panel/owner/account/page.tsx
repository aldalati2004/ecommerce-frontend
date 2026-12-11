import { Suspense } from "react";
import { OwnerProfileForm } from "@/features/panel/owner-forms";
import { PasswordForm } from "@/features/account/forms";
import { expireSession } from "@/features/auth/session-expired";
import { ownerCookie } from "@/features/auth/session";
import { ownerDestinations } from "@/features/panel/owner-navigation";
import { ownerSession } from "@/features/panel/owner-session";
import { OwnerNavLink, OwnerShell } from "@/features/panel/owner-shell";
import { modules } from "@/features/panel/operations-registry";
import { panelTranslator } from "@/features/panel/panel-language";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { ShopLoading } from "@/shared/layout/shop-loading";

async function Account() {
  const [{ owner, token }, locale] = await Promise.all([ownerSession(), getShopLocale()]);
  const t = panelTranslator(locale);
  const profile = await laravel<{ f_name: string; l_name: string; email: string; phone: string | null }>("userme", { token }).catch(async (error: unknown) => {
    if (error instanceof LaravelError && error.status === 401) await expireSession(ownerCookie);
    if (error instanceof LaravelError && error.status === 403) return null;
    throw error;
  });
  const operations = "/panel/owner/operations?unit=";
  const destinations = ownerDestinations([["users", modules.users], ["platform-notifications", modules["platform-notifications"]]], locale);
  return <OwnerShell account={owner.user} locale={locale} destinations={destinations}
    section={t("حسابي")} notificationsHref={operations + "platform-notifications"} navigation={<>
      <OwnerNavLink href="/panel/owner" icon="overview">{t("نظرة عامة")}</OwnerNavLink>
      <OwnerNavLink href="/panel/owner?view=stores" icon="store">{t("المتاجر")}</OwnerNavLink>
      <OwnerNavLink href={operations + "users"} icon="team">{t("المستخدمون")}</OwnerNavLink>
      <OwnerNavLink href={operations + "platform-notifications"} icon="bell">{t("إشعارات المنصة")}</OwnerNavLink>
    </>}>
    <div className="owner-content">
      <header className="owner-operations-heading"><h1>{t("حسابي")}</h1></header>
      <section className="panel-card owner-profile">
        {profile ? <>
          <OwnerProfileForm locale={locale} profile={profile} />
          <h2>{locale === "ar" ? "كلمة المرور" : "Password"}</h2>
          <PasswordForm scope={null} locale={locale} />
        </> : <p role="alert" className="notice error">{t("ما عندك صلاحية لهالإجراء.")}</p>}
      </section>
    </div>
  </OwnerShell>;
}

export default function OwnerAccountPage() {
  return <Suspense fallback={<ShopLoading />}><Account /></Suspense>;
}
