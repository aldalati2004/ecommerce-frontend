"use client";

import { useId, useState, type ReactNode } from "react";
import type { ShopLocale } from "@/shared/i18n/locale";
import { PanelIcon } from "./display";
import { OwnerDialog } from "./owner-dialog";
import { panelTranslator } from "./panel-language";

export function WorkspaceFrame({ locale, brand, navigation, account, topbar, children, owner }: {
  locale: ShopLocale; brand: ReactNode; navigation: ReactNode; account: ReactNode; topbar: ReactNode; children: ReactNode; owner?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const sidebarId = useId();
  const t = panelTranslator(locale);
  const menu = t("قائمة الإدارة");
  return <div className="owner-console" data-owner={owner || undefined} data-sidebar-collapsed={collapsed} lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
    <aside className="owner-sidebar" id={sidebarId}>
      {brand}
      <nav className="owner-navigation" aria-label={menu}>{navigation}</nav>
      {account}
    </aside>
    <main className="owner-main">
      <header className="owner-topbar">
        <button className="owner-icon-button workspace-desktop-menu" type="button" aria-label={menu}
          aria-expanded={!collapsed} aria-controls={sidebarId} onClick={() => setCollapsed(!collapsed)}><PanelIcon name="menu" /></button>
        <OwnerDialog locale={locale} title={menu} icon="menu" className="owner-icon-button workspace-mobile-menu"
          triggerContent={<PanelIcon name="menu" />} triggerLabel={menu}>
          <nav className="workspace-mobile-nav" aria-label={menu}>{navigation}</nav>
          {account}
        </OwnerDialog>
        {topbar}
      </header>
      {children}
    </main>
  </div>;
}
