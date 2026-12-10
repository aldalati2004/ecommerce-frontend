import Link from "next/link";
import { productImageUrl } from "@/shared/api/laravel";
import { displayQuantity } from "@/shared/i18n/locale";
import { PanelIcon } from "./display";
import { OperationForm } from "./operation-form";
import { performOperation } from "./operations-actions";
import { allowed, type OperationsContext } from "./operations-context";
import { areaPaths, getField, type Operation, type Row } from "./operations-model";
import { modules } from "./operations-registry";
import { OwnerDialog } from "./owner-dialog";
import { panelTranslator } from "./panel-language";
import { ProductThumbnail } from "./product-thumbnail";

type Navigation = (page?: number, record?: number, history?: number, includeFilters?: boolean) => string;
type Props = {
  context: OperationsContext; query: URLSearchParams; url: Navigation; page: number;
  rows: Row[]; meta?: { total?: number; from?: number; to?: number; current_page: number; last_page: number };
  detail?: Row; recordId?: number;
};
type StockAction = "create" | "adjust" | "issue";
const stockTitles: Record<StockAction, string> = {
  adjust: "تعديل المخزون", create: "إضافة كمية للمخزون", issue: "صرف كمية من المخزون",
};
const operations = modules.inventory.actions!;

function inventoryIdentity(row: Row) {
  const name = getField(row, "productvariant.product.name");
  const sku = getField(row, "productvariant.sku");
  const image = getField(row, "productvariant.product.image_url");
  return {
    id: Number(row.id), quantity: Number(row.quantity),
    product: Number(getField(row, "productvariant.product.id")),
    variant: Number(row.product_variant_id ?? getField(row, "productvariant.product_variant_id")),
    name: typeof name === "string" ? name : null,
    sku: typeof sku === "string" ? sku : null,
    image: productImageUrl(typeof image === "string" ? image : null),
  };
}

function StockForm({ context, action, stock }: { context: OperationsContext; action: StockAction; stock?: ReturnType<typeof inventoryIdentity> }) {
  const t = panelTranslator(context.locale);
  const operation = operations[action];
  if (!allowed(context, operation)) return null;
  const configured: Operation = { ...operation, label: action === "create" ? stockTitles.create : operation.label,
    fields: operation.fields?.map((field) => field.key === "product_variant_id" && stock ? { ...field, type: "hidden" } : field) };
  const form = <OperationForm operation={configured} locale={context.locale} branches={[]} closeOnSuccess
    defaults={stock && { product_variant_id: stock.variant, expected_quantity: stock.quantity }}
    submit={performOperation.bind(null, context.area, context.scope, "inventory", action, stock?.id, undefined)} />;
  return <>
    <dl className="inventory-action-context">
      {stock && <div><dt>{t("المنتج")}</dt><dd><bdi>{stock.name ?? stock.sku ?? "#" + stock.id}</bdi></dd></div>}
      <div><dt>{t("الفرع")}</dt><dd><bdi>{context.branch.name}</bdi></dd></div>
      {stock && <div><dt>{t("الكمية الحالية")}</dt><dd><bdi>{displayQuantity(stock.quantity, context.locale)}</bdi></dd></div>}
    </dl>
    {form}
  </>;
}

function StockButton({ context, action, stock }: { context: OperationsContext; action: StockAction; stock?: ReturnType<typeof inventoryIdentity> }) {
  if (!allowed(context, operations[action])) return null;
  return <OwnerDialog locale={context.locale} title={panelTranslator(context.locale)(stockTitles[action])}
    icon={action === "create" ? "plus" : "edit"} className={action === "create" ? "button primary stock-button" : "button secondary stock-button"}>
    <StockForm context={context} action={action} stock={stock} />
  </OwnerDialog>;
}

function StockState({ stock, context }: { stock: ReturnType<typeof inventoryIdentity>; context: OperationsContext }) {
  const t = panelTranslator(context.locale);
  return <span className="inventory-state" data-state={stock.quantity === 0 ? "empty" : "available"}>
    <span aria-hidden="true" />{t(stock.quantity === 0 ? "نفد المخزون" : "متوفر")}
  </span>;
}

export function InventoryWorkspace({ context, query, url, rows, meta, detail, recordId, page }: Props) {
  const t = panelTranslator(context.locale);
  const format = (value: number) => displayQuantity(value, context.locale);
  const last = meta?.last_page ?? 1;
  const total = meta?.total ?? rows.length;
  const catalogLink = (product: number) => areaPaths[context.area] + "?" + new URLSearchParams({ ...context.scope, unit: "products", record: String(product) });
  if (recordId && detail) {
    const stock = inventoryIdentity(detail);
    return <>
      <Link className="text-link" href={url()}>{t("رجوع للقائمة")}</Link>
      <section className="panel-card inventory-detail">
        <div className="inventory-product">
          <ProductThumbnail source={stock.image} />
          <div><h2><bdi>{stock.name ?? t("منتج غير متاح")}</bdi></h2><bdi dir="ltr" className="inventory-sku">{stock.sku ?? "#" + stock.id}</bdi></div>
        </div>
        <dl className="inventory-action-context">
          <div><dt>{t("السجل")}</dt><dd><bdi>#{stock.id}</bdi></dd></div>
          <div><dt>{t("الفرع")}</dt><dd><bdi>{context.branch.name}</bdi></dd></div>
          <div><dt>{t("الكمية المخزّنة")}</dt><dd><bdi>{format(stock.quantity)}</bdi></dd></div>
          <div><dt>{t("حالة المخزون")}</dt><dd><StockState stock={stock} context={context} /></dd></div>
        </dl>
        <div className="inventory-actions">
          <StockButton context={context} action="adjust" stock={stock} />
          {stock.variant > 0 && stock.quantity > 0 && <StockButton context={context} action="issue" stock={stock} />}
          {stock.product > 0 && allowed(context, modules.products) && <Link className="button secondary" href={catalogLink(stock.product)}>{t("صفحة المنتج")}</Link>}
        </div>
      </section>
    </>;
  }

  const advanced = ["filter[product_variant_id]", "filter[quantity]", "sort"].some((filter) => query.has(filter));
  return <>
    <div className="inventory-tools">
      <form action={areaPaths[context.area]} method="get" className="inventory-filters" key={query.toString()}>
        <input type="hidden" name="unit" value="inventory" />
        <input type="hidden" name="store" value={context.scope.store} />
        <input type="hidden" name="branch" value={context.scope.branch} />
        <div className="inventory-filter-row">
          <label className="inventory-search"><span className="panel-visually-hidden">{t("بحث عن منتج أو SKU")}</span>
            <PanelIcon name="search" /><input name="filter[search]" type="search" placeholder={t("بحث عن منتج أو SKU")} maxLength={150} defaultValue={query.get("filter[search]") ?? ""} />
          </label>
          <label><span className="panel-visually-hidden">{t("حالة المخزون")}</span><select name="filter[stock_status]" aria-label={t("حالة المخزون")} defaultValue={query.get("filter[stock_status]") ?? ""}>
            <option value="">{t("كل حالات المخزون")}</option><option value="out_of_stock">{t("نفد المخزون")}</option><option value="in_stock">{t("متوفر")}</option>
          </select></label>
          <button className="button secondary" type="submit">{t("بحث")}</button>
          {query.size > 0 && <Link className="text-link inventory-clear" href={url(1, undefined, undefined, false)}>{t("مسح الفلاتر")}</Link>}
        </div>
        <details className="inventory-advanced" open={advanced}>
          <summary><PanelIcon name="settings" />{t("فلاتر إضافية")}</summary>
          <div className="panel-form-row">
            {[["product_variant_id", "رقم الصنف"], ["quantity", "الكمية المخزّنة"]].map(([key, label]) => <label key={key}>{t(label)}
              <input name={"filter[" + key + "]"} type="text" inputMode="numeric" pattern="\d+" defaultValue={query.get("filter[" + key + "]") ?? ""} />
            </label>)}
            <label>{t("الترتيب")}<select name="sort" defaultValue={query.get("sort") ?? ""}>
              <option value="">{t("الأحدث أولاً")}</option>{modules.inventory.sorts?.filter(([key]) => key !== "-created_at").map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
            </select></label>
          </div>
        </details>
      </form>
      <div className="inventory-actions"><StockButton context={context} action="create" />
        <StockButton context={context} action="issue" /></div>
    </div>
    <section className="inventory-results" aria-label={t("نتائج المخزون")}>
      {rows.length ? <div className="inventory-table-scroll" tabIndex={0} role="region" aria-label={t("جدول المخزون")}>
        <table className="inventory-table">
          <thead><tr><th scope="col">{t("المنتج")}</th><th scope="col">{t("الكمية المخزّنة")}</th><th scope="col">{t("الحالة")}</th><th scope="col">{t("الإجراءات")}</th></tr></thead>
          <tbody>{rows.map((row) => {
            const stock = inventoryIdentity(row);
            const record = url(page, stock.id);
            return <tr key={stock.id}>
              <th scope="row"><div className="inventory-product"><ProductThumbnail source={stock.image} />
                <div><Link href={record} className="work-record-link"><bdi>{stock.name ?? t("منتج غير متاح")}</bdi></Link>
                  {stock.sku && <bdi className="inventory-sku" dir="ltr">{stock.sku}</bdi>}</div>
              </div></th>
              <td className="inventory-quantity"><bdi>{format(stock.quantity)}</bdi></td>
              <td><StockState stock={stock} context={context} /></td>
              <td className="inventory-row-actions"><div>
                <StockButton context={context} action="adjust" stock={stock} />
                {((stock.product > 0 && allowed(context, modules.products)) || (stock.variant > 0 && stock.quantity > 0 && allowed(context, operations.issue))) &&
                  <OwnerDialog locale={context.locale} title={t("إجراءات إضافية")} icon="more" className="button secondary inventory-more">
                    {stock.product > 0 && allowed(context, modules.products) && <Link className="text-link" href={catalogLink(stock.product)}>{t("صفحة المنتج")}</Link>}
                    {stock.variant > 0 && stock.quantity > 0 && allowed(context, operations.issue) && <details className="owner-options">
                      <summary>{t(stockTitles.issue)}</summary><StockForm context={context} action="issue" stock={stock} />
                    </details>}
                  </OwnerDialog>}
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="inventory-empty"><PanelIcon name="inventory" /><strong>{t("ما في نتائج مطابقة.")}</strong>
        {query.size > 0 && <Link className="text-link" href={url(1, undefined, undefined, false)}>{t("مسح الفلاتر")}</Link>}
      </div>}
      <footer className="inventory-footer">
        <span>{rows.length && meta?.from != null && meta.to != null ? <><bdi>{format(meta.from)}–{format(meta.to)}</bdi> {t("من")} </> : null}<bdi>{format(total)}</bdi> {t("سجل مخزون")}</span>
        {(last > 1 || page > 1) && <nav aria-label={t("صفحات النتائج")}>
          {page > 1 && <Link className="button secondary" href={url(Math.min(page - 1, last))}>{t("السابق")}</Link>}
          {page <= last && <span><bdi dir="ltr">{format(page)} / {format(last)}</bdi></span>}
          {page < last && <Link className="button secondary" href={url(page + 1)}>{t("التالي")}</Link>}
        </nav>}
      </footer>
    </section>
  </>;
}
