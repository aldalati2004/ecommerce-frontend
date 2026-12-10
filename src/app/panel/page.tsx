import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { managerLogout } from "@/features/panel/actions";
import { OwnerNavLink, OwnerShell } from "@/features/panel/owner-shell";
import { ownerDestinations } from "@/features/panel/owner-navigation";
import { panelTranslator } from "@/features/panel/panel-language";
import { areaPaths, type Scope } from "@/features/panel/operations-model";
import { modules, productDetailUnits } from "@/features/panel/operations-registry";
import { managerSession } from "@/features/panel/session";
import { CommerceOverview, OverviewFilters, overviewSelection } from "@/features/panel/commerce-overview";
import { getShopLocale } from "@/shared/i18n/current-locale";

type Query = Record<string, string | string[] | undefined>;

async function ManagerDashboard({ searchParams }: { searchParams: Promise<Query> }) {
  const [{ token, manager }, query, locale] = await Promise.all([managerSession(), searchParams, getShopLocale()]);
  const t = panelTranslator(locale);
  if (query.store && query.store !== manager.store.slug) notFound();
  const branch = manager.branches.find(({ slug }) => slug === query.branch);
  if (query.branch && !branch) notFound();
  const scope: Partial<Scope> = { store: manager.store.slug, branch: branch?.slug };
  const selection = overviewSelection(query);
  const entries = Object.entries(modules).filter(([key, definition]) => !definition.ownerOnly && !productDetailUnits.has(key)
    && (key !== "visa" || manager.visa_sandbox) && (!definition.permission || manager.permissions.includes(definition.permission)));
  const units = entries.map(([id]) => id);
  const operations = (unit: string, page?: string, record?: string) => {
    const params = new URLSearchParams({ store: manager.store.slug, unit });
    if (branch) params.set("branch", branch.slug);
    if (page) params.set("page", page);
    if (record) params.set("record", record);
    return areaPaths.manager + "?" + params;
  };
  const section = query.section;
  if (section !== undefined && section !== "overview") {
    if (typeof section !== "string" || !units.includes(section)) notFound();
    redirect(operations(section, typeof query.page === "string" ? query.page : undefined, typeof query.record === "string" ? query.record : undefined));
  }
  const navigation = <>
    <OwnerNavLink href={branch ? "/panel?branch=" + encodeURIComponent(branch.slug) : "/panel"} icon="overview" current>{t("نظرة عامة")}</OwnerNavLink>
    {[
      ["orders", "orders"], ["products", "products"], ["inventory", "inventory"], ["payments", "payments"],
      ["invoices", "invoices"], ["branches", "branches"], ["team", "team"], ["methods", "settings"],
    ].filter(([key]) => units.includes(key)).map(([key, icon]) => <OwnerNavLink key={key} href={operations(key)} icon={icon}>{t(modules[key].title)}</OwnerNavLink>)}
  </>;
  const pending = <p className="panel-card" role="status">{t("عم تتحمّل بيانات القسم…")}</p>;
  return <OwnerShell account={manager.user} locale={locale} navigation={navigation}
    destinations={ownerDestinations(entries, locale, scope, false, "manager")} manager={{ name: manager.store.name, logout: managerLogout }}
    notificationsHref={operations("notifications")}>
    <div className="owner-content workspace-manager-home">
      <header className="owner-operations-heading">
        <div><h1><bdi>{manager.store.name}</bdi></h1></div>
      </header>
      <OverviewFilters root="/panel" locale={locale} selection={selection} branch={branch?.slug} branches={manager.branches} />
      <Suspense key={JSON.stringify([scope, selection])} fallback={pending}>
        <CommerceOverview token={token} locale={locale} area="manager" store={manager.store.slug} branch={branch?.slug} selection={selection}
          retry={"/panel?" + new URLSearchParams({ ...selection, ...(branch ? { branch: branch.slug } : {}) })} />
      </Suspense>
    </div>
  </OwnerShell>;
}

export default function PanelPage({ searchParams }: { searchParams: Promise<Query> }) {
  return <Suspense fallback={<p className="panel-loading" role="status">عم تتحمّل لوحة الإدارة…</p>}><ManagerDashboard searchParams={searchParams} /></Suspense>;
}
