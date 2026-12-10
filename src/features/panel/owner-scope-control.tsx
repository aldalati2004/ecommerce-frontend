"use client";

import { useState } from "react";
import type { ShopLocale } from "@/shared/i18n/locale";
import { areaPaths, type Scope } from "./operations-model";
import { OwnerDialog } from "./owner-dialog";
import { panelTranslator } from "./panel-language";

type Store = { slug: string; name: string; branches: { slug: string; name: string }[] };

export function OwnerScopeControl({ locale, unit, scope, stores, branchScope, area = "owner" }: {
  locale: ShopLocale; unit: string; scope: Scope; stores: Store[]; branchScope: boolean; area?: "owner" | "manager";
}) {
  const t = panelTranslator(locale);
  const [draft, setDraft] = useState(scope);
  const store = stores.find(({ slug }) => slug === draft.store);
  const multipleStores = stores.length > 1;
  const title = !branchScope ? "تغيير المتجر" : multipleStores ? "تغيير المتجر والفرع" : "تغيير الفرع";

  function setStore(slug: string) {
    const branches = stores.find((item) => item.slug === slug)?.branches ?? [];
    const branch = branches.find((item) => item.slug === "main") ?? branches[0];
    setDraft({ store: slug, branch: branch?.slug ?? "" });
  }

  return <OwnerDialog locale={locale} title={t(title)} icon="branches" className="button secondary owner-scope-trigger"
    onOpen={() => setDraft(scope)}>
    <form action={areaPaths[area]} method="get" className="panel-form owner-scope-form">
      <input name="unit" type="hidden" value={unit} />
      {multipleStores ? <label>{t("المتجر")}<select name="store" value={draft.store} onChange={(event) => setStore(event.target.value)}>
        {stores.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
      </select></label> : <input name="store" type="hidden" value={draft.store} />}
      {branchScope ? <label>{t("الفرع")}<select name="branch" value={draft.branch}
        onChange={(event) => setDraft({ ...draft, branch: event.target.value })} required>
        {store?.branches.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
      </select></label> : <input name="branch" type="hidden" value={draft.branch} />}
      <div className="owner-dialog-actions">
        <button type="submit" className="button primary" disabled={!draft.branch}>{t("فتح النطاق المحدد")}</button>
        <button type="submit" formMethod="dialog" formNoValidate className="button secondary">{t("إغلاق")}</button>
      </div>
    </form>
  </OwnerDialog>;
}
