import type { ReactNode } from "react";
import Link from "next/link";
import { ownerPath } from "@/features/auth/session";
import { ThemeSwitch } from "@/shared/layout/theme-switch";
import { LanguageSelect } from "@/shared/layout/language-select";
import type { ShopLocale } from "@/shared/i18n/locale";
import { PanelIcon } from "./display";
import { ownerLogout } from "./owner-actions";
import { OwnerQuickNavigation } from "./owner-quick-navigation";
import { OwnerDialog } from "./owner-dialog";
import type { OwnerDestination } from "./owner-navigation";
import { panelTranslator } from "./panel-language";
import type { Manager } from "./types";
import { WorkspaceFrame } from "./workspace-frame";

type Props = {
  account: Manager["user"];
  locale: ShopLocale;
  navigation: ReactNode;
  destinations: OwnerDestination[];
  children: ReactNode;
  manager?: { name: string; logout: () => Promise<void> };
  storeName?: string;
  section?: string;
  notificationsHref?: string;
};

export function OwnerShell({ account, locale, navigation, destinations, children, manager, storeName, section, notificationsHref }: Props) {
  const t = panelTranslator(locale);
  const name = [account.f_name, account.l_name].filter(Boolean).join(" ");
  const initials = [account.f_name, account.l_name].filter(Boolean).map((part) => Array.from(part)[0]).join("");
  const root = manager ? "/panel" : ownerPath;
  const role = t(manager ? "مدير المتجر" : "السوبر أدمن");
  const label = manager?.name ?? t("إدارة المنصة");
  const accountDetails = <>
    <p className="workspace-account-email"><bdi dir="ltr">{account.email}</bdi></p>
    <p className="muted">{role}</p>
    {!manager && <Link className="button secondary" href={ownerPath + "/account"}><PanelIcon name="team" /> {t("حسابي")}</Link>}
    <form action={manager?.logout ?? ownerLogout}>
      <button type="submit" className="button secondary"><PanelIcon name="exit" /> {t("تسجيل الخروج")}</button>
    </form>
  </>;

  const brand = <Link href={root} className="owner-brand">
        <span className="owner-brand-icon"><PanelIcon name="store" /></span>
        <span><strong><bdi>{manager ? label : "Ecommerce"}</bdi></strong><small>{role}</small></span>
      </Link>;
  const accountMenu = <footer className="owner-account">
    <OwnerDialog locale={locale} title={t("الحساب")} icon="team" className="workspace-account-button" triggerLabel={t("الحساب")}
      triggerContent={<><span className="owner-avatar" aria-hidden="true">{initials || <PanelIcon name="team" />}</span>
        <span className="workspace-account-label"><strong><bdi>{name || account.email}</bdi></strong><small><bdi dir="ltr">{account.email}</bdi></small></span>
        <PanelIcon name="more" /></>}>
      {accountDetails}
    </OwnerDialog>
  </footer>;
  const topbar = <>
        <div className="workspace-home"><Link href={root}><bdi>{label}</bdi></Link>
          {storeName && !manager && <><PanelIcon name="next" /><bdi>{storeName}</bdi></>}
          {section && <><PanelIcon name="next" /><bdi>{section}</bdi></>}
        </div>
        <OwnerQuickNavigation locale={locale} destinations={destinations} />
        <div className="owner-topbar-actions">
          <LanguageSelect locale={locale} />
          <ThemeSwitch locale={locale} />
          {notificationsHref && <Link href={notificationsHref} className="owner-icon-button" aria-label={t("الإشعارات")} title={t("الإشعارات")}><PanelIcon name="bell" /></Link>}
          <OwnerDialog locale={locale} title={t("الحساب")} icon="team" className="owner-icon-button workspace-top-account"
            triggerContent={<PanelIcon name="team" />} triggerLabel={t("الحساب")}>{accountDetails}</OwnerDialog>
          <Link href="/shop" className="button secondary"><PanelIcon name="external" /> {t("واجهة المتجر")}</Link>
        </div>
  </>;
  return <WorkspaceFrame owner={!manager} locale={locale} brand={brand} navigation={navigation} account={accountMenu} topbar={topbar}>{children}</WorkspaceFrame>;
}

export function OwnerNavLink({ href, icon, current = false, children }: { href: string; icon: string; current?: boolean; children: ReactNode }) {
  return <Link href={href} aria-current={current ? "page" : undefined} className="owner-nav-link"><PanelIcon name={icon} />{children}</Link>;
}
