import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ownerPath } from "@/features/auth/session";
import { PanelIcon } from "@/features/panel/display";
import { AssignManagerForm, CreateManagerForm, RenameStoreForm, StoreForm } from "@/features/panel/owner-forms";
import { ownerSession, type ManagedStore } from "@/features/panel/owner-session";
import { OwnerNavLink, OwnerShell } from "@/features/panel/owner-shell";
import { ownerDestinations } from "@/features/panel/owner-navigation";
import { modules } from "@/features/panel/operations-registry";
import { laravel } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { ShopLoading } from "@/shared/layout/shop-loading";
import { panelTranslator } from "@/features/panel/panel-language";
import { CommerceOverview, OverviewFilters, overviewSelection } from "@/features/panel/commerce-overview";
import type { Scope } from "@/features/panel/operations-model";
import { directoryHref, type DirectoryFilter } from "@/features/panel/owner-store-directory";
import { StoreDirectoryFocus, StoreEditorFrame } from "@/features/panel/owner-store-editor";

type Query = Record<string, string | string[] | undefined>;
const pageSize = 10;

function operationsHref(unit: string, store?: string, branch?: string) {
  const query = new URLSearchParams({ unit });
  if (store) query.set("store", store);
  if (branch) query.set("branch", branch);
  return ownerPath + "/operations?" + query;
}

function DashboardNav({ locale, scope, directory }: { locale: ShopLocale; scope?: Partial<Scope>; directory: boolean }) {
  const t = panelTranslator(locale);
  const scoped = (unit: string) => operationsHref(unit, scope?.store, scope?.branch);
  return <>
    <OwnerNavLink current={!directory} href={scope?.store ? ownerPath + "?" + new URLSearchParams({ store: scope.store }) : ownerPath} icon="overview">{t("نظرة عامة")}</OwnerNavLink>
    <OwnerNavLink current={directory} href={ownerPath + "?view=stores"} icon="store">{t("المتاجر")}</OwnerNavLink>
    {scope?.store && <>
    <OwnerNavLink href={scoped("orders")} icon="orders">{t("الطلبات والشحن")}</OwnerNavLink>
    <OwnerNavLink href={scoped("products")} icon="inventory">{t("المنتجات والمخزون")}</OwnerNavLink>
    <OwnerNavLink href={scoped("payments")} icon="payments">{t("المدفوعات")}</OwnerNavLink>
    <OwnerNavLink href={scoped("invoices")} icon="invoices">{t("الفواتير")}</OwnerNavLink>
    <OwnerNavLink href={scoped("branches")} icon="settings">{t("إعدادات المتاجر")}</OwnerNavLink>
    </>}
    <OwnerNavLink href={operationsHref("users")} icon="team">{t("المستخدمون")}</OwnerNavLink>
    <OwnerNavLink href={operationsHref("platform-notifications")} icon="bell">{t("إشعارات المنصة")}</OwnerNavLink>
  </>;
}

function DirectoryPeriod({ filter, selected, editing, create, locale }: {
  filter: DirectoryFilter; selected?: ManagedStore; editing: boolean; create: boolean; locale: ShopLocale;
}) {
  const t = panelTranslator(locale);
  return <form className="owner-directory-period" action={ownerPath} method="get" key={filter.period + filter.currency}>
    <input type="hidden" name="view" value={create ? "create" : "stores"} />
    {filter.q && <input type="hidden" name="q" value={filter.q} />}
    {filter.pending && <input type="hidden" name="manager" value="pending" />}
    {filter.page > 1 && <input type="hidden" name="page" value={filter.page} />}
    {selected && <input type="hidden" name="store" value={selected.id} />}
    {editing && <input type="hidden" name="editor" value="edit" />}
    <select name="period" aria-label={t("الفترة")} defaultValue={filter.period}>
      <option value="today">{t("اليوم حتى الآن")}</option>
      <option value="7d">{t("آخر 7 أيام")}</option>
      <option value="30d">{t("آخر 30 يوماً")}</option>
    </select>
    <select name="currency" defaultValue={filter.currency} aria-label={t("العملة")} dir="ltr"><option>USD</option><option>SYP</option></select>
    <button className="button secondary" type="submit">{t("تطبيق")}</button>
  </form>;
}

function StoreDirectory({ stores, filter, selectedId, locale, editing }: {
  stores: ManagedStore[]; filter: DirectoryFilter; selectedId?: number; locale: ShopLocale; editing: boolean;
}) {
  const t = panelTranslator(locale);
  const count = displayQuantity(stores.length, locale);
  const pages = Math.ceil(stores.length / pageSize) || 1;
  const start = (filter.page - 1) * pageSize;
  const pageHref = (page: number) => directoryHref({ ...filter, page }, { store: selectedId, editor: editing ? "edit" : undefined });
  return <section className="owner-card owner-directory" id="store-directory" aria-labelledby="store-directory-title">
    <div className="owner-card-heading">
      <h2 id="store-directory-title">{t("دليل المتاجر")}</h2>
      <form action={ownerPath} method="get" className="owner-directory-filters">
        <input type="hidden" name="view" value="stores" />
        <input type="hidden" name="period" value={filter.period} />
        <input type="hidden" name="currency" value={filter.currency} />
        <label className="owner-search">
          <span className="panel-visually-hidden">{t("ابحث بالمتجر أو المدير")}</span>
          <PanelIcon name="search" />
          <input type="search" name="q" maxLength={100} defaultValue={filter.q} placeholder={t("ابحث بالمتجر أو المدير")} />
        </label>
        <select name="manager" defaultValue={filter.pending ? "pending" : ""} aria-label={t("حالة تعيين المدير")}>
          <option value="">{t("كل حالات التعيين")}</option>
          <option value="pending">{t("بانتظار مدير")}</option>
        </select>
        <button className="button secondary" type="submit">{t("تصفية")}</button>
        {(filter.q || filter.pending) && <Link className="text-link" href={directoryHref({ ...filter, q: "", pending: false, page: 1 })}>{t("مسح الفلاتر")}</Link>}
      </form>
    </div>
    {stores.length ? <div className="owner-directory-grid">
      <table className="owner-store-table">
        <thead><tr>{["المتجر", "الفروع", "تعيين المدير", "الإجراءات"].map((label) => <th key={label} scope="col">{t(label)}</th>)}</tr></thead>
        <tbody>{stores.slice(start, start + pageSize).map((store) => <tr key={store.id} data-selected={store.id === selectedId}>
          <th scope="row">
            <div className="owner-store-name">
              <span className="owner-store-icon" data-color={store.id % 4} aria-hidden="true">{Array.from(store.name)[0]?.toUpperCase()}</span>
              <span><Link id={"store-action-name-" + store.id} href={directoryHref(filter, { store: store.id, editor: "edit" })} scroll={false}
                className="work-record-link"><bdi>{store.name}</bdi></Link><small><bdi>{store.slug}</bdi></small></span>
            </div>
          </th>
          <td><span className="owner-store-branch-count">{t("الفروع")}: <bdi>{displayQuantity(store.branches.length, locale)}</bdi></span></td>
          <td data-label={t("تعيين المدير")}>{store.manager ?
            <span className="owner-state" data-tone="assigned"><bdi>{store.manager.f_name} {store.manager.l_name}</bdi></span> :
            <span className="owner-state" data-tone="waiting">{t("بانتظار التعيين")}</span>}</td>
          <td className="owner-store-actions">
            <Link id={"store-action-edit-" + store.id} href={directoryHref(filter, { store: store.id, editor: "edit" })} scroll={false}
              className="owner-row-button" aria-current={store.id === selectedId && editing ? "true" : undefined}
              aria-label={`${t("تعديل متجر")} ${store.name}`} title={t("تعديل متجر")}><PanelIcon name="edit" /></Link>
            <details className="owner-row-menu" key={String(store.id === selectedId)}>
              <summary id={"store-action-menu-" + store.id} className="owner-row-button" aria-label={`${t("الإجراءات")} · ${store.name}`}><PanelIcon name="more" /></summary>
              <div>
                <Link href={directoryHref(filter, { store: store.id, editor: "manager" })} scroll={false}>{t(store.manager ? "إدارة المدير" : "تعيين مدير")}</Link>
                <Link href={ownerPath + "?" + new URLSearchParams({ store: store.slug })}>{t("دخول المتجر")}</Link>
                <Link href={operationsHref("branches", store.slug)}>{t("الفروع")}</Link>
                <Link href={operationsHref("team", store.slug)}>{t("فريق العمل")}</Link>
              </div>
            </details>
          </td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="owner-empty">{t(filter.q || filter.pending ? "ما في متاجر بتطابق البحث الحالي." : "ما في متاجر لسا.")}</p>}
    <footer className="owner-directory-footer">
      <span className="muted">{t("النتائج")} <bdi>{count}</bdi></span>
      <nav aria-label={t("التنقل بين الصفحات")}>
        {filter.page > 1 ? <Link className="owner-row-button" href={pageHref(filter.page - 1)} aria-label={t("السابق")}><PanelIcon name="back" /></Link> :
          <span className="owner-row-button" aria-hidden="true" data-inactive><PanelIcon name="back" /></span>}
        <span>{t("الصفحة")} <bdi>{displayQuantity(filter.page, locale)}</bdi> {t("من")} <bdi>{displayQuantity(pages, locale)}</bdi></span>
        {filter.page < pages ? <Link className="owner-row-button" href={pageHref(filter.page + 1)} aria-label={t("التالي")}><PanelIcon name="next" /></Link> :
          <span className="owner-row-button" aria-hidden="true" data-inactive><PanelIcon name="next" /></span>}
      </nav>
    </footer>
  </section>;
}

function StoreEditor({ filter, store, locale, editing, status }: {
  filter: DirectoryFilter; store?: ManagedStore; locale: ShopLocale; editing: boolean; status: unknown;
}) {
  const t = panelTranslator(locale);
  const manager = store?.manager;
  const closeHref = directoryHref(filter, { focus: store ? `store-action-${editing ? "edit" : "menu"}-${store.id}` : "store-action-add" });
  return <StoreEditorFrame closeHref={closeHref} closeLabel={t("إغلاق")} icon={editing ? "edit" : store ? "team" : "plus"}
    title={t(editing ? "تعديل المتجر" : store ? "مدير المتجر" : "إضافة متجر")}>
    {status === "created" && <p className="notice success" role="status">{t("تم إنشاء المتجر.")}</p>}
    {status === "manager" && <p className="notice success" role="status">{t("انحفظ تعيين مدير المتجر.")}</p>}
    {store && editing ? <>
      <div className="owner-editor-context"><PanelIcon name="store" /><bdi>{store.slug}</bdi></div>
      <RenameStoreForm locale={locale} store={store} cancelHref={closeHref} />
    </> : store ? <>
      <div className="owner-editor-context"><PanelIcon name="store" /><strong><bdi>{store.name}</bdi></strong></div>
      {manager ? <>
        <div className="owner-editor-account"><strong>{manager.f_name} {manager.l_name}</strong><bdi>{manager.email}</bdi></div>
        <details className="owner-options"><summary>{t("تغيير المدير")}</summary><AssignManagerForm filter={filter} storeId={store.id} locale={locale} replacing /></details>
      </> : <>
        <div className="owner-assign-manager"><AssignManagerForm filter={filter} storeId={store.id} locale={locale} replacing={false} /></div>
        <details className="owner-options"><summary>{t("إنشاء حساب مدير جديد")}</summary><CreateManagerForm filter={filter} storeId={store.id} locale={locale} /></details>
      </>}
      <div className="commerce-store-links">
        <Link className="text-link" href={operationsHref("branches", store.slug)}>{t("الفروع")}</Link>
        <Link className="text-link" href={operationsHref("team", store.slug)}>{t("فريق العمل")}</Link>
      </div>
    </> : <StoreForm locale={locale} filter={filter} cancelHref={closeHref} />}
  </StoreEditorFrame>;
}

async function OwnerDashboard({ searchParams }: { searchParams: Promise<Query> }) {
  const [{ token, owner }, query, locale] = await Promise.all([ownerSession(), searchParams, getShopLocale()]);
  const t = panelTranslator(locale);
  const stores = await laravel<ManagedStore[]>("admin/stores", { token });
  const selected = stores.find(({ id }) => String(id) === query.store);
  const store = stores.find(({ slug }) => slug === query.store);
  if (query.store !== undefined && !selected && !store) notFound();
  const branch = store?.branches.find(({ slug }) => slug === query.branch);
  if (query.branch && !branch) notFound();
  const selection = overviewSelection(query);
  const scope = store ? { store: store.slug, branch: branch?.slug } : undefined;
  const entries = Object.entries(modules).filter(([key, unit]) => key !== "addresses" && (store || unit.scope === "platform") && (key !== "visa" || owner.visa_sandbox));
  const destinations = ownerDestinations(entries, locale, scope, true);

  const create = query.view === "create";
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const pending = query.manager === "pending";
  const normalized = q.toLowerCase();
  const filtered = stores.filter(({ name, slug, manager }) =>
    (!pending || !manager) && [name, slug, manager?.email, [manager?.f_name, manager?.l_name].join(" ")]
      .some((value) => value?.toLowerCase().includes(normalized)));
  const requestedPage = typeof query.page === "string" && /^\d+$/.test(query.page) ? Number(query.page) : 1;
  const page = Math.max(1, Math.min(requestedPage, Math.ceil(filtered.length / pageSize) || 1));
  const filter: DirectoryFilter = { q, pending, page, ...selection };
  const directory = Boolean(create || query.view === "stores" || selected || query.q !== undefined || query.manager !== undefined);
  const editing = !create && !!selected && query.editor === "edit";

  return <OwnerShell account={owner.user} locale={locale} navigation={<DashboardNav locale={locale} scope={scope} directory={directory} />} destinations={destinations}
    storeName={store?.name} section={directory ? t("إدارة المتاجر") : undefined} notificationsHref={operationsHref("platform-notifications")}>
    <div className="owner-content">
      <section className={directory ? "owner-directory-heading" : "owner-hero commerce-heading"}>
        <div className="owner-hero-copy">
          {store && <p className="commerce-breadcrumb"><Link href={ownerPath}>{t("إدارة المنصة")}</Link><PanelIcon name="next" /><bdi>{store.name}</bdi></p>}
          <h1>{directory ? t("إدارة المتاجر") : store?.name ?? t("نظرة عامة على المنصة")}</h1>
          {directory ? <p>{t("كل المتاجر")}</p> : !store && <p>{t("كل المتاجر على المنصة")}</p>}
        </div>
        <div className="owner-directory-heading-actions">
          {directory && <DirectoryPeriod filter={filter} selected={selected} editing={editing} create={create} locale={locale} />}
          <Link className="button primary stock-button" id={directory ? "store-action-add" : undefined} scroll={!directory}
            href={directory ? directoryHref(filter, { create: true }) : store ? ownerPath : ownerPath + "?view=stores"}>
            <PanelIcon name={directory ? "plus" : "store"} /> {t(directory ? "إضافة متجر" : store ? "العودة إلى المنصة" : "إدارة المتاجر")}</Link>
        </div>
      </section>
      {!directory ? <>
        <OverviewFilters root={ownerPath} locale={locale} selection={selection} branch={branch?.slug} store={store?.slug} branches={store?.branches} />
        <Suspense key={JSON.stringify([scope, selection])} fallback={<p className="commerce-card" role="status">{t("عم تتحمّل المتابعة…")}</p>}>
          <CommerceOverview token={token} locale={locale} area="owner" store={store?.slug} branch={branch?.slug} selection={selection}
            retry={ownerPath + "?" + new URLSearchParams({ ...selection, ...(store ? { store: store.slug } : {}), ...(branch ? { branch: branch.slug } : {}) })} />
        </Suspense>
      </> : <>
        <Suspense key={JSON.stringify(selection)} fallback={<p className="owner-card owner-loading-metrics" role="status">{t("عم تتحمّل المتابعة…")}</p>}>
          <CommerceOverview token={token} locale={locale} area="owner" selection={selection} directoryStoreCount={stores.length} retry={directoryHref(filter)} />
        </Suspense>
        <div className="owner-directory-workspace" data-editor={Boolean(create || selected)}>
          <StoreDirectory key={q + String(filter.pending)} stores={filtered} filter={filter} selectedId={selected?.id} locale={locale} editing={editing} />
          {create || selected
            ? <StoreEditor key={create ? "create" : `${selected?.id}-${editing}`} filter={filter} store={create ? undefined : selected} locale={locale} editing={editing} status={query.done} />
            : <StoreDirectoryFocus />}
        </div>
      </>}
    </div>
  </OwnerShell>;
}

export default function OwnerPage({ searchParams }: { searchParams: Promise<Query> }) {
  return <Suspense fallback={<ShopLoading />}><OwnerDashboard searchParams={searchParams} /></Suspense>;
}
