import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { laravel, LaravelError, productImageUrl } from "@/shared/api/laravel";
import { panelSessionCookie } from "@/features/auth/session";
import { expireSession } from "@/features/auth/session-expired";
import { LanguageSelect } from "@/shared/layout/language-select";
import { ThemeSwitch } from "@/shared/layout/theme-switch";
import { ShopLoading } from "@/shared/layout/shop-loading";
import { displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { labels, fieldsFor } from "./operation-detail";
import { amount, date, PanelIcon, Status, statusLabel, Table } from "./display";
import { OperationForm } from "./operation-form";
import { allowed, operationsContext, resourcePath, type OperationsContext } from "./operations-context";
import { areaPaths, getField, type Area, type Module, type Operation, type Option, type Row } from "./operations-model";
import { modules, productDetailUnits } from "./operations-registry";
import { performOperation, removeOwnerRecord, staffLogout } from "./operations-actions";
import { OwnerNavLink, OwnerShell } from "./owner-shell";
import { ownerDestinations } from "./owner-navigation";
import { OwnerScopeControl } from "./owner-scope-control";
import { ProductSpecifications } from "./product-specifications";
import { InventoryWorkspace } from "./inventory-workspace";
import { ProductThumbnail } from "./product-thumbnail";
import { ProductPhotos } from "./product-photos";
import { managerLogout } from "./actions";
import { panelTranslator } from "./panel-language";

type Props = { area: Area; searchParams: Promise<Record<string, string | string[] | undefined>> };
type Result = { data?: Row[]; staff?: Row[]; current_page?: number; last_page?: number; total?: number; unread_count?: number; meta?: {
  current_page: number; last_page: number; total?: number; from?: number; to?: number;
} };

function text(value: unknown, locale: ShopLocale): string {
  const t = panelTranslator(locale);
  if (typeof value === "boolean") return t(value ? "نعم" : "لا");
  if (typeof value === "string" || typeof value === "number") {
    const key = String(value);
    return Object.hasOwn(labels, key) ? t(labels[key]) : key;
  }
  if (Array.isArray(value)) return value.map((item) => text(typeof item === "object" && item !== null ? (item as Row).name : item, locale))
    .join(locale === "en" ? ", " : "، ");
  return "—";
}

function cell(row: Row, key: string, moduleKey: string, locale: ShopLocale) {
  const value = moduleKey === "orders" && key === "total_local" ? row.total_local ?? row.total :
    moduleKey === "orders" && key === "shipment_status" ? row.shipment_status ?? getField(row, "shipment.status") ??
      (["shipped", "delivered", "cancelled"].includes(String(row.status)) ? row.status : "unstarted") :
    moduleKey === "payments" && key === "verification_status" ? row.verification_status ?? row.status : getField(row, key);
  const t = panelTranslator(locale);
  if ((moduleKey === "orders" && ["total_local", "shipping_cost_local"].includes(key)) || (moduleKey === "payments" && key === "amount")
    || key === "unit_price_at_checkout") {
    if ((typeof value === "string" || typeof value === "number") && typeof row.currency_code === "string") return amount(value, row.currency_code);
  }
  if (["is_active", "is_primary", "is_base"].includes(key) && value != null) {
    return t(value === false || value === 0 || value === "0" ? "لا" : "نعم");
  }
  if (typeof value === "string" && (key.endsWith("_at") || key.endsWith("_date"))) return date(value, locale);
  if (typeof value === "string" && (key === "status" || key === "verification_status" || key === "shipment_status")) return <Status value={value} locale={locale} />;
  if (key === "path" && moduleKey === "images" && typeof value === "string") {
    const url = productImageUrl(value.startsWith("http") || value.startsWith("/") ? value : "/storage/" + value);
    if (url) return <a className="text-link" href={url} target="_blank" rel="noreferrer">{t("فتح الصورة")}</a>;
  }
  return <bdi>{text(value, locale)}</bdi>;
}

function idFor(row: Row, module: Module) {
  return Number(row[module.id ?? "id"] ?? row.id);
}

const recordIdentity: Record<string, string> = {
  products: "name", orders: "id", payments: "transfer_reference", invoices: "invoice_number",
  categories: "name", brands: "name", variants: "sku", images: "product.name",
  shipping: "name", methods: "name", currencies: "code", users: "full name",
  addresses: "address_line", branches: "name", team: "email", notifications: "title", carts: "user.email",
};

function RecordLink({ row, moduleKey, id, href, locale }: { row: Row; moduleKey: string; id: number; href: string; locale: ShopLocale }) {
  const field = recordIdentity[moduleKey];
  const identity = field === "id" ? "#" + id : getField(row, field ?? "id") ?? "#" + id;
  const name = String(identity);
  const thumbnail = moduleKey === "images" ? row.path : row.image_url;
  const image = typeof thumbnail === "string" && moduleKey === "images" && !thumbnail.startsWith("/") && !thumbnail.startsWith("http")
    ? "/storage/" + thumbnail : typeof thumbnail === "string" ? thumbnail : null;
  const start = getField(row, "user.f_name");
  const end = getField(row, "user.l_name");
  const person = typeof start === "string" ? start + (typeof end === "string" ? " " + end : "") : null;
  return <div className="work-row-identity">
    {["products", "images"].includes(moduleKey) && <ProductThumbnail source={productImageUrl(image)} />}
    <div><Link href={href} className="work-record-link" aria-label={moduleKey === "orders" ? panelTranslator(locale)("رقم الطلب") + " " + name : undefined}>
      <bdi dir={moduleKey === "variants" || moduleKey === "payments" ? "ltr" : "auto"}>{name}</bdi>
    </Link>{moduleKey === "orders" && person && <small><bdi>{person}</bdi></small>}</div>
  </div>;
}

function request<T>(context: OperationsContext, path: string, params = new URLSearchParams()) {
  const query = params.toString();
  return laravel<T>(resourcePath(path, context) + (query ? (path.includes("?") ? "&" : "?") + query : ""), { token: context.token, scope: context.scope });
}

function RecordFields({ row, columns, moduleKey, locale }: { row: Row; columns: readonly Option[]; moduleKey: string; locale: ShopLocale }) {
  const t = panelTranslator(locale);
  return <dl className="panel-details">{columns.map(([key, title]) => <div key={key}><dt>{t(title)}</dt><dd>{cell(row, key, moduleKey, locale)}</dd></div>)}</dl>;
}

function RecordTable({ title, rows, columns, moduleKey, locale }: { title: string; rows: Row[]; columns: readonly Option[]; moduleKey: string; locale: ShopLocale }) {
  const t = panelTranslator(locale);
  return <Table title={t(title)} headings={columns.map(([, title]) => t(title))} empty={!rows.length} locale={locale}>
    {rows.map((row, index) => <tr key={String(row.id ?? index)}>{columns.map(([key]) => <td key={key}>{cell(row, key, moduleKey, locale)}</td>)}</tr>)}
  </Table>;
}

function rowArray(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter((row): row is Row => typeof row === "object" && row !== null) : [];
}

const createTitles: Record<string, string> = {
  categories: "إضافة تصنيف", products: "إضافة منتج", brands: "إضافة علامة تجارية",
  variants: "إضافة صنف", images: "إضافة صورة", inventory: "إضافة كمية للمخزون",
  shipping: "إضافة طريقة شحن", methods: "إضافة طريقة دفع", currencies: "إضافة عملة", users: "إضافة مستخدم",
};

function ActionPanel({ context, moduleKey, actionKey, operation, id, sub, defaults, expanded, cancelHref, returnHref, confirmation }: {
  context: OperationsContext; moduleKey: string; actionKey: string; operation: Operation; id?: number; sub?: number; defaults?: Row;
  expanded?: boolean; cancelHref?: string; returnHref?: string; confirmation?: string;
}) {
  const t = panelTranslator(context.locale);
  const ownerCreate = context.area === "owner" && actionKey === "create";
  const label = ownerCreate ? createTitles[moduleKey] ?? operation.label : operation.label;
  const ownerEdit = context.area === "owner" && ["update", "shipment"].includes(actionKey);
  const summary = ownerEdit && label === "حفظ التعديلات" ? "تعديل" : label;
  const fieldLabel = moduleKey === "categories" ? "اسم التصنيف" : moduleKey === "products" ? "اسم المنتج" : undefined;
  const displayedOperation = { ...operation, label, fields: operation.fields?.map((field) =>
    context.area === "owner" && field.key === "name" && fieldLabel ? { ...field, label: fieldLabel } : field) };
  const submit = returnHref && id && actionKey === "remove" && context.area === "owner" &&
    (moduleKey === "users" || moduleKey === "addresses" || moduleKey === "team")
    ? removeOwnerRecord.bind(null, context.scope, moduleKey, id, returnHref)
    : performOperation.bind(null, context.area, context.scope, moduleKey, actionKey, id, sub);
  if (context.branchManager && (actionKey === "shipment" || moduleKey === "notifications")) {
    return <div className="branch-task">
      {actionKey === "shipment" && <h3>{t("إدارة الشحن")}</h3>}
      <OperationForm operation={displayedOperation} defaults={defaults} locale={context.locale} branches={[]} submit={submit} />
    </div>;
  }
  return <details className={ownerCreate ? "owner-options owner-primary-action" : "owner-options"} open={expanded || undefined}>
    <summary>{ownerCreate && <PanelIcon name="plus" />}{ownerEdit && <PanelIcon name="edit" />}{t(summary)}</summary>
    <OperationForm operation={displayedOperation} defaults={defaults} locale={context.locale}
      branches={context.store.branches.map(({ id, name }) => [String(id), name])}
      preserveValues={context.area === "owner"} cancelHref={cancelHref} confirmation={confirmation} submit={submit} />
  </details>;
}

async function Details({ context, module, moduleKey, row, id, historyPage, historyHref, activeAction, listHref }: {
  context: OperationsContext; module: Module; moduleKey: string; row: Row; id: number; historyPage: number; historyHref: (page: number) => string;
  activeAction: unknown; listHref: string;
}) {
  const detail = fieldsFor(moduleKey, row, module.columns ?? [], context.area);
  const { locale } = context;
  const t = panelTranslator(locale);
  const rowActions = Object.entries(module.actions ?? {}).filter(([key, operation]) =>
    operation.record && allowed(context, operation) && !key.startsWith("return-") &&
    !(context.branchManager && moduleKey === "notifications" && key === "read" && row.read_at));
  const payment = moduleKey === "payments";
  const order = moduleKey === "orders";
  const recordLabel = order ? "رقم الطلب" : payment ? "سجل الدفعة" : "تفاصيل السجل";
  const highlights: Option[] = payment ? [["transfer_reference", "رقم الحوالة"], ["required_amount", "المبلغ المطلوب"], ["required_currency", "العملة المطلوبة"],
    ["review.received_amount", "المبلغ المستلم"], ["review.received_currency", "العملة المستلمة"], ["verification_status", "التحقق"]] :
    order ? [["status", "حالة الطلب"], ["shipment_status", "الشحن"], ["total_local", "الإجمالي"], ["customer_name", "الزبون"]] : [];
  const detailColumns = detail.columns.filter(([field], index, all) => !highlights.some(([key]) => key === field) && all.findIndex(([key]) => key === field) === index);
  const items = rowArray(row.sale_order_items ?? getField(row, "sale_order.items")).map((item) => {
    const currency = item.currency_code ?? row.currency_code;
    return { ...item, currency_code: currency,
      unit_price_at_checkout: item.unit_price_at_checkout ?? item.unit_price_local ?? (currency === "USD" ? item.unit_price ?? item.unit_price_usd : null) };
  });
  const groups = [
    { title: "الأصناف بأسعار الشراء", rows: items, columns: [
      ["product_name", "المنتج"], ["sku", "رمز الصنف"], ["quantity", "الكمية"], ["unit_price_at_checkout", "السعر وقت الشراء"],
    ] as Option[] },
    { title: "مراجعات التحويل", rows: rowArray(row.transfer_reviews), columns: [
      ["transfer_reference", "رقم الحوالة"], ["required_amount", "المطلوب"], ["required_currency", "العملة المطلوبة"], ["received_amount", "المستلم"], ["received_currency", "العملة المستلمة"], ["shortfall", "الفرق"], ["message", "نتيجة التحقق"],
    ] as Option[] },
    { title: "أصناف السلة", rows: rowArray(row.cartitems), columns: [
      ["variant.id", "رقم الصنف"], ["variant.product.name", "المنتج"], ["variant.sku", "رمز الصنف"], ["quantity", "الكمية"], ["variant.price", "السعر بالدولار"],
    ] as Option[] },
  ];
  const returns = rowArray(row.returns);
  const transitions: Record<string, string[]> = { requested: ["approved", "rejected"], approved: ["received", "rejected"], received: ["refunded"] };
  const history = moduleKey === "currencies"
    ? await request<Result>(context, `Admincurrencies/${id}/history`, new URLSearchParams({ page: String(historyPage) }))
    : undefined;
  return <>
    <section className="panel-card work-record-details">
      <h2>{t(recordLabel)} <bdi>#{id}</bdi></h2>
      {highlights.length > 0 && <div className="work-record-highlights"><RecordFields row={detail.record} columns={highlights} moduleKey={moduleKey} locale={locale} /></div>}
      {context.branchManager && moduleKey === "invoices"
        ? <RecordFields row={{ ...detail.record, status: getField(row, "sale_order.status") }}
          columns={detailColumns.map(([key, label]) => [key === "sale_order.status" ? "status" : key, label])}
          moduleKey={moduleKey} locale={locale} />
        : <RecordFields row={detail.record} columns={detailColumns} moduleKey={moduleKey} locale={locale} />}
      {order && Number(getField(row, "payment.id")) > 0 && allowed(context, modules.payments) && <Link className="text-link"
        href={areaPaths[context.area] + "?" + new URLSearchParams({ ...context.scope, unit: "payments", record: String(getField(row, "payment.id")) })}>{t("عرض الدفعة")}</Link>}
      {order && Number(getField(row, "invoice.id")) > 0 && allowed(context, modules.invoices) && <Link className="text-link"
        href={areaPaths[context.area] + "?" + new URLSearchParams({ ...context.scope, unit: "invoices", record: String(getField(row, "invoice.id")) })}>{t("عرض الفاتورة")}</Link>}
      {(payment || (context.branchManager && moduleKey === "invoices")) && Number(row.sale_order_id) > 0 && allowed(context, modules.orders) && <Link className="text-link"
        href={areaPaths[context.area] + "?" + new URLSearchParams({ ...context.scope, unit: "orders", record: String(row.sale_order_id) })}>{t("عرض الطلب")}</Link>}
      {rowActions.map(([key, operation]) => {
        const view = detail.action(key, operation);
        const name = [row.f_name, row.l_name].filter(Boolean).join(" ") || String(row.email ?? "#" + id);
        const confirmation = key === "remove" && moduleKey === "users" ? `${t("أؤكد حذف حساب")} «${name}»`
          : key === "remove" && moduleKey === "team"
            ? `${t("أؤكد فك تعيين")} «${name}» ${t("من متجر")} «${context.store.name}». ${t("سيبقى حساب الموظف موجوداً.")}`
            : undefined;
        const operationView = view && key === "update" && moduleKey === "users" && id === context.user.id
          ? { ...view.operation, fields: view.operation.fields?.filter(({ type }) => type !== "password") } : view?.operation;
        return view && operationView && <ActionPanel key={key} context={context} moduleKey={moduleKey} actionKey={key}
          operation={operationView} id={id} defaults={view.defaults} expanded={activeAction === key}
          cancelHref={context.area === "owner" && key === activeAction ? listHref + "#operation-row-" + id : undefined}
          returnHref={listHref} confirmation={confirmation} />;
      })}
    </section>
    {moduleKey === "carts" && !rowArray(row.cartitems).length && <p className="panel-card">{t("السلة فارغة")}</p>}
    {groups.filter(({ rows }) => rows.length > 0).map(({ title, rows, columns }) => <RecordTable key={title} title={title} rows={rows} columns={columns} moduleKey={moduleKey} locale={locale} />)}
    {returns.map((item) => <section className="panel-card" key={String(item.id)}>
      <h2>{t("مرتجع")} <bdi>#{String(item.id)}</bdi></h2>
      <RecordFields row={item} moduleKey="returns" locale={locale} columns={[["status", "الحالة"], ["reason", "السبب"], ["quantity", "الكمية"], ["review_note", "ملاحظات"], ["refund_amount", "المبلغ المستحق"], ["currency_code", "العملة"], ["refund_reference", "مرجع الاسترداد"]]} />
      {(transitions[String(item.status)] ?? []).map((status) => {
        const key = "return-" + status;
        const operation = module.actions?.[key];
        return operation && allowed(context, operation) && <ActionPanel key={key} context={context} moduleKey={moduleKey} actionKey={key}
          operation={operation} id={id} sub={Number(item.id)} defaults={{ currency_code: item.currency_code }} />;
      })}
    </section>)}
    {history && <>
      <RecordTable title="سجل تغييرات سعر الصرف" rows={history.data ?? []} moduleKey="currencies" locale={locale}
        columns={[["old_rate", "السعر السابق"], ["new_rate", "السعر الجديد"], ["created_at", "الوقت"], ["changed_by.email", "المسؤول"]]} />
      <Pagination current={historyPage} last={history.last_page ?? 1} href={historyHref} locale={locale} />
    </>}
  </>;
}

function Pagination({ current, last, href, locale }: { current: number; last: number; href: (page: number) => string; locale: ShopLocale }) {
  if (last < 2 && current === 1) return null;
  const t = panelTranslator(locale);
  const currentNumber = displayQuantity(current, locale);
  const lastNumber = displayQuantity(last, locale);
  return <nav className="pagination" aria-label={t("صفحات النتائج")}>
    {current > 1 && <Link className="button secondary" href={href(Math.min(last, current - 1))}>{t("السابق")}</Link>}
    <span>{locale === "en" ? `Page ${currentNumber} of ${lastNumber}` : `صفحة ${currentNumber} من ${lastNumber}`}</span>
    {current < last && <Link className="button secondary" href={href(current + 1)}>{t("التالي")}</Link>}
  </nav>;
}

function Filters({ module, context, moduleKey, query, clearHref, reportQuery }: {
  module: Module; context: OperationsContext; moduleKey: string; query: URLSearchParams; clearHref: string; reportQuery: URLSearchParams;
}) {
  if (!module.filters?.length && !module.sorts?.length) return null;
  const { locale } = context;
  const t = panelTranslator(locale);
  const owner = context.area !== "staff";
  const compact = context.area === "owner" && (moduleKey === "users" || moduleKey === "methods");
  const filterNames = module.filters ?? [];
  const primary = owner ? filterNames.find(([key]) => key === "search") ?? filterNames[0] : undefined;
  const additional = filterNames.filter(([key]) => key !== primary?.[0]);
  const hasAdvanced = additional.length > 0 || !!module.sorts?.length;
  const advancedActive = !!query.get("sort") || additional.some(([key]) => query.has(`filter[${key}]`));

  function filterField([key, label]: Option) {
    const name = `filter[${key}]`;
    const value = query.get(name) ?? "";
    const orderStatuses = ["pending", "paid", "shipped", "delivered", "cancelled"];
    if (["verification_status", "fulfillment"].includes(key)) {
      const [filter, option] = key === "fulfillment" ? ["paid_to_prepare", "طلبات مدفوعة للتجهيز"] : ["awaiting_verification", "حوالات بانتظار التحقق"];
      return <label key={key}>{t(label)}<select name={name} defaultValue={value}>
        <option value="">{t("كل الحالات")}</option><option value={filter}>{t(option)}</option>
      </select></label>;
    }
    const paymentStatuses = ["pending", "paid", "failed", "cancelled", "refunded"];
    const statuses = moduleKey === "orders" ? orderStatuses : paymentStatuses;
    const options: Option[] | undefined = owner && key === "is_active" ? [["1", t("نعم")], ["0", t("لا")]]
      : (owner || context.branchManager) && key === "status" ? statuses.map((status) => [status, statusLabel(status, locale)]) : undefined;
    const caption = t(owner && key === "search" ? "بحث سريع" : owner && key === "is_active" ? "نشط" : label);
    const compactSearch = compact && key === "search";
    return <label key={key}>
      {compactSearch ? <span className="owner-compact-search-label">{caption}</span> : caption}
      {options ? <select name={name} defaultValue={value}><option value="">{t("كل الحالات")}</option>
        {options.map(([id, caption]) => <option key={id} value={id}>{caption}</option>)}</select>
        : <input type={key === "search" ? "search" : "text"} name={name} defaultValue={value} maxLength={150}
          placeholder={compactSearch ? caption : undefined} />}
    </label>;
  }
  const advancedFields = <>
    {additional.map(filterField)}
    {module.sorts?.length ? <label>{t("الترتيب")}<select name="sort" defaultValue={query.get("sort") ?? ""}><option value="">{t("الافتراضي")}</option>
      {module.sorts.map(([value, name]) => <option value={value} key={value}>{t(name)}</option>)}</select></label> : null}
  </>;
  if (owner) return <form className="panel-card owner-operation-filters" data-compact={compact || undefined} action={areaPaths[context.area]} method="get">
    <input type="hidden" name="unit" value={moduleKey} /><input type="hidden" name="store" value={context.store.slug} /><input type="hidden" name="branch" value={context.branch.slug} />
    {[...reportQuery, ...[...query].filter(([key]) => /(?:created|paid)_(?:from|to)/.test(key))]
      .map(([key, value]) => <input type="hidden" name={key} key={key} value={value} />)}
    <div className="owner-filter-bar">
      {primary && filterField(primary)}
      <button className="button secondary">{t("تطبيق الفلاتر")}</button>
      {query.size > 0 && <Link className="text-link" href={clearHref}>{t("مسح الفلاتر")}</Link>}
    </div>
    {hasAdvanced && <details className="owner-advanced-filters" open={advancedActive || !primary}>
      <summary><PanelIcon name="settings" />{t("فلاتر إضافية")}</summary>
      <div className="owner-filter-fields">{advancedFields}</div>
    </details>}
  </form>;

  return <form className="panel-card operation-filters" action={areaPaths[context.area]} method="get">
    <input type="hidden" name="unit" value={moduleKey} /><input type="hidden" name="store" value={context.store.slug} /><input type="hidden" name="branch" value={context.branch.slug} />
    {advancedFields}
    <button className="button secondary">{t("تطبيق الفلاتر")}</button>
    {context.branchManager && query.size > 0 && <Link className="text-link" href={clearHref}>{t("مسح الفلاتر")}</Link>}
  </form>;
}

async function Unit({ context, module, moduleKey, input }: {
  context: OperationsContext; module: Module; moduleKey: string; input: Record<string, string | string[] | undefined>;
}) {
  const { locale } = context;
  const t = panelTranslator(locale);
  const query = new URLSearchParams();
  const activityBounds = moduleKey === "orders" ? ["created_from", "created_to"] : moduleKey === "payments" ? ["paid_from", "paid_to"] : [];
  for (const bound of activityBounds) {
    const name = "filter[" + bound + "]";
    const value = input[name];
    if (typeof value === "string" && value.length <= 28) query.set(name, value);
  }
  for (const [key] of module.filters ?? []) {
    const name = `filter[${key}]`;
    const value = input[name];
    if (typeof value === "string" && value.trim()) query.set(name, value.trim().slice(0, 150));
  }
  if (typeof input.sort === "string" && module.sorts?.some(([sort]) => sort === input.sort)) query.set("sort", input.sort);
  const page = positiveId(input.page) ?? 1;
  const id = positiveId(input.record);
  const reportQuery = new URLSearchParams();
  for (const key of ["report", "currency", "reportStore", "reportBranch"]) {
    const value = input[key];
    if (typeof value === "string" && value.length <= 100) reportQuery.set(key, value);
  }
  const historyPage = positiveId(input.history) ?? 1;
  const url = (nextPage = page, record?: number, history?: number, includeFilters = true) => {
    const params = new URLSearchParams(includeFilters ? query : undefined);
    params.set("store", context.store.slug);
    params.set("branch", context.branch.slug);
    params.set("unit", moduleKey);
    for (const [key, value] of reportQuery) params.set(key, value);
    if (nextPage > 1) params.set("page", String(nextPage));
    if (record) params.set("record", String(record));
    if (history && history > 1) params.set("history", String(history));
    return areaPaths[context.area] + "?" + params;
  };
  const actions = Object.entries(module.actions ?? {}).filter(([, operation]) => !operation.record && allowed(context, operation));
  const columns = module.columns ?? [];
  let detail: Row | undefined;
  if (id && module.show) {
    const result = await laravel<Row>(resourcePath(module.show, context, { id }), { token: context.token, scope: context.scope });
    detail = result.data ? result.data as Row : result;
  }
  const list = module.list && (!detail || !module.show) ? await request<Result | Row[]>(context, module.list,
    new URLSearchParams([...query, ["page", String(page)]])) : undefined;
  const rows = Array.isArray(list) ? list : list?.data ?? list?.staff ?? [];
  if (moduleKey === "inventory" && (!id || detail)) return <InventoryWorkspace context={context} query={query} url={url}
    page={page} rows={rows} meta={Array.isArray(list) ? undefined : list?.meta} detail={detail} recordId={id} />;
  if (id && !detail) detail = rows.find((row) => idFor(row, module) === id);
  const tab = input.tab === "photos" || input.tab === "variants" ? input.tab : "overview";
  const reportHref = typeof input.report === "string" && context.area !== "staff" ?
    (context.area === "owner" ? "/panel/owner" : "/panel") + "?" + new URLSearchParams({
      period: input.report, currency: typeof input.currency === "string" ? input.currency : "USD",
      ...(typeof input.reportStore === "string" ? { store: input.reportStore } : {}),
      ...(typeof input.reportBranch === "string" ? { branch: input.reportBranch } : {}),
    }) : undefined;
  if (id) return <>
    <Link href={url()} className="text-link">{t("رجوع للقائمة")}</Link>
    {reportHref && <Link href={reportHref} className="text-link">{t("الرجوع إلى التقرير")}</Link>}
    {detail && moduleKey === "products" && <header className="admin-product-header">
      <h2><bdi>{String(detail.name)}</bdi></h2>
      <nav aria-label={t("المنتج")}>{[["overview", "نظرة عامة"], ["photos", "الصور"], ["variants", "المتغيرات والمواصفات"]].map(([key, label]) =>
        <Link className="button secondary" key={key} href={url(page, id) + "&tab=" + key} aria-current={tab === key ? "page" : undefined}>{t(label)}</Link>)}</nav>
    </header>}
    {detail ? (moduleKey !== "products" || tab === "overview") && <Details context={context} module={module} moduleKey={moduleKey} row={detail} id={id} historyPage={historyPage} historyHref={(next) => url(page, id, next)}
      activeAction={input.action} listHref={url()} />
      : <p className="panel-card" role="status">{t("هالسجل خارج النتائج الحالية أو انحذف.")}</p>}
    {detail && moduleKey === "products" && tab === "photos" && <ProductPhotos context={context} productId={id} />}
    {detail && moduleKey === "products" && tab === "variants" && <>
      <Link className="text-link" href={areaPaths[context.area] + "?" + new URLSearchParams({ ...context.scope, unit: "variants", "filter[product_id]": String(id) })}>{t("أصناف المنتجات")}</Link>
      <ProductSpecifications context={context} productId={id} variantId={positiveId(input.variant)}
        specificationId={positiveId(input.specification)} productQuery={url(page, id).split("?")[1] + "&tab=variants"} />
    </>}
    {detail && moduleKey === "users" && allowed(context, modules.addresses) && <UserAddresses context={context} userId={id}
      href={(page) => url(undefined, id) + "&addressPage=" + page} page={positiveId(input.addressPage) ?? 1}
      addressId={positiveId(input.address)} activeAction={input.addressAction} removed={input.done === "addresses"} />}
  </>;
  const shownColumns = columns.filter(([key]) => key !== recordIdentity[moduleKey]);
  const listMeta = Array.isArray(list) ? undefined : list;
  const total = listMeta?.meta?.total ?? listMeta?.total ?? rows.length;
  const resultsHeading = moduleKey === "orders" ? "رقم الطلب" : moduleKey === "payments" ? "المرجع" :
    columns.find(([key]) => key === recordIdentity[moduleKey])?.[1] ?? "السجل";
  const rowControls = context.area === "owner" && ["users", "products", "orders", "payments", "team"].includes(moduleKey);
  const editAction = moduleKey === "orders" ? "shipment" : moduleKey === "payments" ? "confirm" : "update";
  return <>
    {reportHref && <Link href={reportHref} className="text-link">{t("الرجوع إلى التقرير")}</Link>}
    {moduleKey === "visa" && <p className="panel-card">{t("المحاكاة للبيئة المحلية والاختبار. ما بتستخدم بيانات بطاقة أو تصدر دفعة حقيقية.")}</p>}
    {input.done === moduleKey && ["users", "team"].includes(moduleKey) && <p className="notice success" role="status">
      {t(moduleKey === "users" ? "تم حذف حساب المستخدم." : "تم فك تعيين الموظف وبقي حسابه موجوداً.")}
    </p>}
    {actions.length > 0 && !(context.branchManager && moduleKey === "notifications" && listMeta?.unread_count === 0) &&
      <section className="panel-card operation-controls">
      {actions.map(([key, operation]) => <ActionPanel key={key} context={context} moduleKey={moduleKey} actionKey={key} operation={operation}
        defaults={key === "rename" ? { name: context.store.name } : undefined} />)}
    </section>}
    {module.list && <>
      <Filters key={query.toString()} module={module} context={context} moduleKey={moduleKey} query={query}
        clearHref={url(1, undefined, undefined, false)} reportQuery={reportQuery} />
      {list && !Array.isArray(list) && list.unread_count != null && <p>{t("غير مقروءة")} <strong>{displayQuantity(list.unread_count, locale)}</strong></p>}
      <Table title={t(module.title)} headings={[t(resultsHeading), ...shownColumns.map(([, label]) => t(label)), ...(rowControls ? [t("الإجراءات")] : [])]} empty={!rows.length} locale={locale}
        footer={<footer className="inventory-footer"><span>{t("النتائج")} <bdi>{displayQuantity(total, locale)}</bdi></span>
          <Pagination current={listMeta?.meta?.current_page ?? listMeta?.current_page ?? page}
            last={listMeta?.meta?.last_page ?? listMeta?.last_page ?? 1} href={(next) => url(next)} locale={locale} /></footer>}>
        {rows.map((row) => {
          const rowId = idFor(row, module);
          const href = url(page, rowId);
          const record = fieldsFor(moduleKey, row, columns);
          const edit = module.actions?.[editAction];
          const remove = module.actions?.remove;
          const name = getField(row, recordIdentity[moduleKey] ?? "id") ?? `#${rowId}`;
          // The order list omits can_ship. The details endpoint decides whether to open the form.
          const reviewShipping = moduleKey === "orders" && row.can_ship === undefined &&
            !["delivered", "cancelled"].includes(String(getField(row, "shipment.status") ?? row.status));
          const label = moduleKey === "orders" ? "إدارة الشحن" : moduleKey === "payments" ? "تأكيد الدفع" : "تعديل";
          return <tr key={rowId} id={rowControls ? "operation-row-" + rowId : undefined} tabIndex={rowControls ? -1 : undefined}>
            <th scope="row"><RecordLink row={row} moduleKey={moduleKey} id={rowId} href={href} locale={locale} /></th>
            {shownColumns.map(([key]) => <td key={key}>{cell(row, key, moduleKey, locale)}</td>)}
            {rowControls && <td><div className="owner-record-actions">
              {edit && allowed(context, edit) && (reviewShipping || record.action(editAction, edit)) && <Link className="owner-row-button" href={href + "&action=" + editAction}
                aria-label={`${t(label)} ${name}`} title={t(label)}><PanelIcon name={moduleKey === "payments" ? "check" : "edit"} /></Link>}
              {["users", "team"].includes(moduleKey) && remove && allowed(context, remove) && record.action("remove", remove) &&
                <details className="owner-row-menu">
                  <summary className="owner-row-button" aria-label={`${t("الإجراءات")} · ${name}`}><PanelIcon name="more" /></summary>
                  <div><Link href={href + "&action=remove"}>{t(moduleKey === "team" ? "فك تعيين الموظف" : "حذف حساب المستخدم")}</Link></div>
                </details>}
            </div></td>}
          </tr>;
        })}
      </Table>
    </>}
  </>;
}

async function UserAddresses({ context, userId, page, href, addressId, activeAction, removed }: {
  context: OperationsContext; userId: number; page: number; href: (page: number) => string;
  addressId?: number; activeAction: unknown; removed: boolean;
}) {
  const definition = modules.addresses;
  const { locale } = context;
  const t = panelTranslator(locale);
  const actions = definition.actions!;
  const records = await request<Result>(context, definition.list!, new URLSearchParams({ "filter[user_id]": String(userId), page: String(page) }));
  const selected = addressId && await laravel<Row>(resourcePath(definition.show!, context, { id: addressId }), { token: context.token, scope: context.scope })
    .catch((error: unknown) => {
      if (error instanceof LaravelError && error.status === 404) return null;
      throw error;
    });
  const address = selected && Number(selected.user_id) === userId ? selected : undefined;
  const base = href(page);
  const columns = definition.columns!.filter(([key]) => key !== "user_id");
  return <section className="panel-card owner-address-section">
    <h2>{t("عناوين المستخدمين")}</h2>
    {removed && <p className="notice success" role="status">{t("تم حذف العنوان.")}</p>}
    {allowed(context, actions.create) && <ActionPanel context={context} moduleKey="addresses" actionKey="create"
      operation={{ ...actions.create, fields: actions.create.fields?.map((field) => field.key === "target" ? { ...field, type: "hidden" } : field) }}
      defaults={{ target: userId }} />}
    {(records.data ?? []).length ? <ul className="owner-address-list">
      {(records.data ?? []).map((row) => <li key={String(row.id)} id={"address-" + row.id} tabIndex={-1} data-selected={Number(row.id) === addressId}>
        <Link className="work-record-link" href={base + "&address=" + row.id}>{String(row.address_line ?? "#" + row.id)}</Link>
        <span className="muted">{[row.city, row.country].filter(Boolean).join("، ")}</span>
        {allowed(context, actions.update) && <Link className="owner-row-button" href={base + "&address=" + row.id + "&addressAction=update"}
          aria-label={t("تعديل") + " " + row.address_line}><PanelIcon name="edit" /></Link>}
        {allowed(context, actions.remove) && <details className="owner-row-menu">
          <summary className="owner-row-button" aria-label={t("الإجراءات") + " " + row.address_line}><PanelIcon name="more" /></summary>
          <div><Link href={base + "&address=" + row.id + "&addressAction=remove"}>{t("حذف العنوان")}</Link></div>
        </details>}
      </li>)}
    </ul> : <p className="muted">{t("لا توجد عناوين لهذا المستخدم.")}</p>}
    {addressId && (address ? <div className="owner-address-detail">
      <header className="owner-card-heading"><h3>{t("تفاصيل العنوان")}</h3>
        <Link className="owner-row-button" href={base + "#address-" + addressId} scroll={false} aria-label={t("إغلاق")}><PanelIcon name="close" /></Link></header>
      <RecordFields row={address} columns={[...columns, ["postal_code", "الرمز البريدي"]]} moduleKey="addresses" locale={locale} />
      {["update", "remove"].map((key) => allowed(context, actions[key]) && <ActionPanel key={`${addressId}-${key}`}
        context={context} moduleKey="addresses" actionKey={key} operation={actions[key]} id={addressId} defaults={address}
        expanded={activeAction === key} returnHref={base}
        cancelHref={activeAction === key ? base + "#address-" + addressId : undefined}
        confirmation={key === "remove" ? `${t("أؤكد حذف العنوان")} «${address.address_line}»` : undefined} />)}
    </div> : <p className="notice error" role="alert">{t("العنوان غير متاح لهذا المستخدم.")}</p>)}
    <Pagination current={records.current_page ?? page} last={records.last_page ?? records.meta?.last_page ?? 1} href={href} locale={locale} />
  </section>;
}

function positiveId(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,15}$/.test(value)) return undefined;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

async function Dashboard({ area, searchParams }: Props) {
  const input = await searchParams;
  if (area === "owner" && !input.store && typeof input.unit === "string" && modules[input.unit]?.scope !== "platform") {
    redirect("/panel/owner?view=stores");
  }
  const context = await operationsContext(area, {
    store: typeof input.store === "string" ? input.store : undefined,
    branch: typeof input.branch === "string" ? input.branch : undefined,
  });
  const available = Object.entries(modules).filter(([key, module]) => !productDetailUnits.has(key)
    && (key !== "visa" || context.visaSandbox) && allowed(context, module));
  const base = areaPaths[area];
  if (typeof input.unit === "string" && productDetailUnits.has(input.unit) && allowed(context, modules.products)) {
    redirect(base + "?" + new URLSearchParams({ ...context.scope, unit: "products" }));
  }
  const active = input.unit === undefined ? available.find(([key]) => key === "orders") ?? available[0] : available.find(([key]) => key === input.unit);
  const ownerGroupOrder = ["orders", "products", "branches", "methods"].map((unit) => modules[unit].group);
  const groups = Array.from(new Set([
    ...(area === "owner" ? ownerGroupOrder : []),
    ...available.map(([, definition]) => definition.group),
  ]));
  const { locale } = context;
  const t = panelTranslator(locale);
  const title = t(active?.[1].title ?? context.label);
  const platformScope = active?.[1].scope === "platform";
  const branchScope = active?.[1].scope === "branch";
  const groupIcons = ["orders", "inventory", "team", "settings"];
  const workspace = area !== "staff";
  const moduleLinks = groups.map((group) => {
    const links = available.filter(([key, definition]) => key !== "addresses" &&
      !(area === "owner" && ["users", "platform-notifications"].includes(key)) && definition.group === group).map(([key, definition]) =>
      <Link key={key} href={base + "?" + new URLSearchParams({ ...context.scope, unit: key })}
        aria-current={active?.[0] === key ? "page" : undefined}>{t(definition.title)}</Link>);
    if (!links.length) return null;
    return workspace ? <details className="owner-nav-group" key={group} open={active?.[1].group === group}>
      <summary><PanelIcon name={groupIcons[ownerGroupOrder.indexOf(group)] ?? "overview"} />{t(group)}</summary>
      <div>{links}</div>
    </details> : <div className="operations-nav-group" key={group}><h2>{t(group)}</h2>{links}</div>;
  });
  const contents = active ? <Suspense key={JSON.stringify([context.scope, locale, input])} fallback={<p className="panel-card" role="status">{t("عم تتحمّل بيانات القسم…")}</p>}>
    <ProtectedUnit context={context} moduleKey={active[0]} module={active[1]} input={input} />
  </Suspense> : <p className="panel-card notice error" role="alert">{t("هالقسم غير متاح لهالحساب.")}</p>;

  if (area === "owner" || area === "manager") {
    const navigation = <>
      <OwnerNavLink href={area === "owner" ? "/panel/owner?view=stores" : "/panel?branch=" + encodeURIComponent(context.scope.branch)} icon="overview">{t(area === "owner" ? "المتاجر" : "نظرة عامة")}</OwnerNavLink>
      {area === "owner" && <>
        <OwnerNavLink href={base + "?unit=users"} icon="team" current={active?.[0] === "users"}>{t("المستخدمون")}</OwnerNavLink>
        <OwnerNavLink href={base + "?unit=platform-notifications"} icon="bell" current={active?.[0] === "platform-notifications"}>{t("إشعارات المنصة")}</OwnerNavLink>
      </>}
      {moduleLinks}
    </>;
    const canSwitchScope = !platformScope && (context.stores.length > 1 || (branchScope && context.store.branches.length > 1));
    const destinations = ownerDestinations(available.filter(([key]) => key !== "addresses"), locale, context.scope, false, area);
    return <OwnerShell account={context.user} locale={locale} navigation={navigation} destinations={destinations}
      manager={area === "manager" ? { name: context.store.name, logout: managerLogout } : undefined}
      storeName={platformScope ? undefined : context.store.name} section={area === "owner" ? title : undefined}
      notificationsHref={area === "owner" ? base + "?unit=platform-notifications" :
        base + "?" + new URLSearchParams({ ...context.scope, unit: "notifications" })}>
      <div className="owner-content owner-operations">
        <header className="owner-operations-heading">
          <div>
            <h1>{title}</h1>
            <div className="owner-scope">
              {platformScope ? <span><PanelIcon name="overview" /> {t("كل المنصة")}</span> : <>
                <span><PanelIcon name="store" /><bdi>{context.store.name}</bdi></span>
                {branchScope && <span><PanelIcon name="branches" /><bdi>{context.branch.name}</bdi></span>}
              </>}
            </div>
          </div>
          {canSwitchScope && active && <OwnerScopeControl area={area} locale={locale} unit={active[0]} scope={context.scope}
            stores={context.stores.map(({ slug, name, branches }) => ({ slug, name, branches: branches.map(({ slug, name }) => ({ slug, name })) }))}
            branchScope={branchScope} />}
        </header>
        <div className="owner-operation-body">{contents}</div>
      </div>
    </OwnerShell>;
  }

  const mobileNavigation = <form className="operations-mobile-nav" action={base} method="get">
    <input type="hidden" name="store" value={context.store.slug} /><input type="hidden" name="branch" value={context.branch.slug} />
    <label>{t("وحدات الإدارة")}<select name="unit" key={active?.[0]} defaultValue={active?.[0]}>
      {groups.map((group) => <optgroup label={t(group)} key={group}>
        {available.filter(([, definition]) => definition.group === group).map(([key, definition]) => <option value={key} key={key}>{t(definition.title)}</option>)}
      </optgroup>)}
    </select></label>
    <button className="button secondary">{t("فتح القسم")}</button>
  </form>;

  return <div className="panel-shell" data-branch-manager={context.branchManager || undefined} lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
    <aside className="panel-sidebar operations-sidebar">
      <header className="panel-brand"><div><strong>{t(context.label)}</strong><p>{context.store.name}</p></div></header>
      <nav className="panel-nav" aria-label={t("وحدات الإدارة")}>
        {moduleLinks}
      </nav>
      {mobileNavigation}
      <footer className="panel-profile">
        <strong>{context.user.f_name} {context.user.l_name}</strong>
        <form action={staffLogout}><button className="button secondary">{t("تسجيل الخروج")}</button></form>
      </footer>
    </aside>
    <main className="panel-main">
      <header className="panel-topbar">
        <div><h1>{title}</h1><p className="muted">{platformScope ? "نطاق العملية · كل المنصة" : `${context.store.name} · ${context.branch.name}`}</p></div>
        <div className="panel-tools">
          {context.store.branches.length > 1 && <form method="get" action={base} className="panel-branch">
            <input type="hidden" name="store" value={context.store.slug} /><input type="hidden" name="unit" value={active?.[0] ?? ""} />
            <label>{t("الفرع")}<select name="branch" defaultValue={context.branch.slug} key={context.branch.slug}>
              {context.store.branches.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}</select></label>
            <button className="button secondary">{t("عرض الفرع")}</button>
          </form>}
          <LanguageSelect locale={locale} />
          <ThemeSwitch locale={locale} />
        </div>
      </header>
      <div className="panel-body">{contents}</div>
    </main>
  </div>;
}

async function ProtectedUnit(props: Parameters<typeof Unit>[0]) {
  try {
    return await Unit(props);
  } catch (error) {
    if (!(error instanceof LaravelError)) throw error;
    if (error.status === 401) await expireSession(panelSessionCookie[props.context.area]);
    if (error.status === 404 && props.input.record === undefined) notFound();
    const message = error.status === 403 ? "ما عندك صلاحية الوصول لهالبيانات." : error.status === 404
      ? "السجل غير موجود بهالسياق أو انحذف." : "تعذّر تحميل البيانات. تأكّد من الفلاتر أو حدّث الصفحة.";
    return <p className="panel-card notice error" role="alert">{panelTranslator(props.context.locale)(message)}</p>;
  }
}

export function OperationsScreen(props: Props) {
  return <Suspense fallback={props.area === "owner" ? <ShopLoading /> : <p className="panel-loading" role="status">عم تتحمّل الإدارة…</p>}><Dashboard {...props} /></Suspense>;
}
