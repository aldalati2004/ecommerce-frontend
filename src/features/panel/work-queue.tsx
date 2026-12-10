import Link from "next/link";
import { laravel } from "@/shared/api/laravel";
import { displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { PanelIcon } from "./display";
import { areaPaths, type Scope } from "./operations-model";
import { panelTranslator } from "./panel-language";

const queue = [
  { unit: "orders", icon: "orders", title: "طلبات مدفوعة للتجهيز", path: "saleOrder", filter: "fulfillment", value: "paid_to_prepare" },
  { unit: "payments", icon: "payments", title: "حوالات بانتظار التحقق", path: "payments", filter: "verification_status", value: "awaiting_verification" },
  { unit: "inventory", icon: "inventory", title: "أصناف نفد مخزونها", path: "Admininventory", filter: "stock_status", value: "out_of_stock" },
];

export async function WorkQueue({ scope, scopeName, token, locale, managerUnits }: {
  scope: Scope; scopeName: string; token: string; locale: ShopLocale; managerUnits?: string[];
}) {
  const t = panelTranslator(locale);
  const entries = queue.filter(({ unit }) => !managerUnits || managerUnits.includes(unit));
  const results = await Promise.allSettled(entries.map(({ path, filter, value }) =>
    laravel<{ total?: number; meta?: { total: number } }>(path + "?" + new URLSearchParams({ ["filter[" + filter + "]"]: value }), { token, scope })));

  if (!entries.length) return null;
  return <section className="owner-card owner-queue">
    <div className="owner-card-heading"><h2>{t("مهام المتابعة")}</h2><bdi>{scopeName}</bdi></div>
    {entries.map(({ unit, icon, title, filter, value }, index) => {
      const result = results[index];
      const total = result.status === "fulfilled" ? result.value.meta?.total ?? result.value.total : undefined;
      const href = areaPaths[managerUnits ? "manager" : "owner"] + "?" + new URLSearchParams({ ...scope, unit, ["filter[" + filter + "]"]: value });
      return <Link key={unit} href={href} className="owner-queue-link">
        <PanelIcon name={icon} /><span>{t(title)}</span>
        <strong>{total != null ? displayQuantity(total, locale) : t("غير متاح")}</strong><PanelIcon name="next" />
      </Link>;
    })}
  </section>;
}
