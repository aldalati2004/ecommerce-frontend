import Link from "next/link";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { panelSessionCookie } from "@/features/auth/session";
import { expireSession } from "@/features/auth/session-expired";
import { OperationForm } from "./operation-form";
import { performOperation, saveProductSpecificationValue } from "./operations-actions";
import { allowed, type OperationsContext } from "./operations-context";
import { areaPaths, type Operation, type Option } from "./operations-model";
import { modules } from "./operations-registry";
import { panelTranslator } from "./panel-language";

type Variant = { id: number; sku: string };
type Specification = { id: number; name: string };
type SpecificationValue = { id: number; specification_id: number; specification: Specification | null; value: string };
type Page<T> = { data: T[]; last_page?: number; meta?: { last_page: number } };

async function readAll<T>(context: OperationsContext, path: string, filters: Record<string, string>) {
  const options = { token: context.token, scope: context.scope };
  const query = new URLSearchParams(filters);
  const first = await laravel<Page<T>>(`${path}?${query}`, options);
  const rows = [...first.data];
  const last = first.meta?.last_page ?? first.last_page ?? 1;
  for (let page = 2; page <= last; page++) {
    query.set("page", String(page));
    const result = await laravel<Page<T>>(`${path}?${query}`, options);
    rows.push(...result.data);
  }
  return rows;
}

type Props = { context: OperationsContext; productId: number; variantId?: number; specificationId?: number; productQuery: string };

async function loadSpecifications({ context, productId, variantId, specificationId }: Props, includeNames: boolean) {
  try {
    const variants = await readAll<Variant>(context, modules.variants.list!, { "filter[product_id]": String(productId), sort: "id" });
    const selected = variants.find(({ id }) => id === variantId) ?? variants[0];
    const [values, names] = selected ? await Promise.all([
      readAll<SpecificationValue>(context, modules["variant-specs"].list!, { "filter[product_variant_id]": String(selected.id), sort: "specification_id" }),
      includeNames ? readAll<Specification>(context, modules.specifications.list!, { sort: "name" }) : [],
    ]) : [[], []];
    const specification = specificationId && names.some(({ id }) => id === specificationId)
      ? await laravel<Specification>(`AdminSpecification/${specificationId}`, { token: context.token, scope: context.scope }) : undefined;
    return { variants, selected, values, names, specification };
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(panelSessionCookie[context.area]);
    return null;
  }
}

export async function ProductSpecifications(props: Props) {
  const { context, productId } = props;
  const t = panelTranslator(context.locale);
  const specificationModule = modules.specifications;
  const valueModule = modules["variant-specs"];
  if (!allowed(context, modules.variants) || !allowed(context, valueModule)) return null;

  const nameActions = specificationModule.actions!;
  const valueActions = valueModule.actions!;
  const canChooseNames = allowed(context, specificationModule);
  const canCreateValue = canChooseNames && allowed(context, valueActions.create);
  const canCreateName = canChooseNames && allowed(context, nameActions.create);
  const canManageNames = canChooseNames && (allowed(context, nameActions.update) || allowed(context, nameActions.remove));

  const data = await loadSpecifications(props, canCreateValue || canManageNames);
  if (!data) return <section className="panel-card product-specifications">
    <h2>{t("مواصفات المنتج")}</h2>
    <p className="notice error" role="alert">{t("تعذّر تحميل مواصفات المنتج. حدّث الصفحة وحاول مرة تانية.")}</p>
  </section>;

  const { variants, selected, values, names, specification } = data;
  const variantCatalog = new URLSearchParams({ ...context.scope, unit: "variants", "filter[product_id]": String(productId) });
  if (!selected) return <section className="panel-card product-specifications">
    <h2>{t("مواصفات المنتج")}</h2>
    <p>{t("أضف صنف للمنتج أول شي حتى تحدّد قيم مواصفاته.")}</p>
    {allowed(context, modules.variants.actions!.create) && <Link className="text-link" href={`${areaPaths[context.area]}?${variantCatalog}`}>{t("أصناف المنتجات")}</Link>}
  </section>;

  const assigned = new Set(values.map(({ specification_id }) => specification_id));
  const options: Option[] = names.filter(({ id }) => !assigned.has(id)).map(({ id, name }) => [String(id), name]);
  return <section className="panel-card product-specifications" id="product-specifications">
      <h2>{t("مواصفات المنتج")}</h2>
      <form className="product-spec-variant panel-form" action={`${areaPaths[context.area]}#product-specifications`} method="get">
        {[...new URLSearchParams(props.productQuery)].map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
        <label>{t("الصنف (SKU)")}
          <select key={selected.id} name="variant" defaultValue={selected.id}>
            {variants.map(({ id, sku }) => <option key={id} value={id}>{sku}</option>)}
          </select>
        </label>
        {variants.length > 1 && <button type="submit" className="button secondary">{t("عرض المواصفات")}</button>}
      </form>
      <div key={selected.id}>
        {values.length > 0 ? <ul className="product-spec-values">
          {values.map((value) => <li key={value.id}>
            <dl><div><dt><bdi>{value.specification?.name ?? `#${value.specification_id}`}</bdi></dt><dd><bdi>{value.value}</bdi></dd></div></dl>
            <div className="product-spec-actions">
              {allowed(context, valueActions.update) && <ValueForm context={context} productId={productId} variantId={selected.id} value={value}
                action="update" title="تعديل القيمة" operation={{ ...valueActions.update, fields: valueActions.update.fields?.filter(({ key }) => key === "value") }} />}
              {allowed(context, valueActions.remove) && <ValueForm context={context} productId={productId} variantId={selected.id} value={value}
                action="remove" title="حذف القيمة" operation={{ ...valueActions.remove, label: "حذف القيمة" }} />}
            </div>
          </li>)}
        </ul> : <p className="muted">{t("هالصنف ما إله قيم مواصفات لسا.")}</p>}
        {canCreateValue && options.length > 0 && <ValueForm context={context} productId={productId} variantId={selected.id} action="create"
          title="إضافة قيمة مواصفة" operation={{ ...valueActions.create, label: "إضافة قيمة مواصفة", fields: valueActions.create.fields?.flatMap((field) =>
            field.key === "product_variant_id" ? [] : [field.key === "specification_id" ? { ...field, label: "المواصفة", type: "select", options, literalOptions: true } : field]) }} />}
        {canCreateName && <details className="owner-options">
          <summary>{t("إضافة اسم مواصفة")}</summary>
          <p className="muted">{t("بعد حفظ الاسم، اختاره لتضيف قيمته لهالصنف. بتقدر تستخدم الاسم كمان بمنتجات تانية بنفس المتجر.")}</p>
          <OperationForm locale={context.locale} branches={[]} operation={{ ...nameActions.create, label: "حفظ اسم المواصفة",
            fields: nameActions.create.fields?.map((field) => ({ ...field, label: "اسم المواصفة" })) }}
            submit={performOperation.bind(null, context.area, context.scope, "specifications", "create", undefined, undefined)} />
        </details>}
        {canManageNames && names.length > 0 && <details className="owner-options" open={props.specificationId !== undefined}>
          <summary>{t("إدارة أسماء المواصفات المشتركة")}</summary>
          <p className="muted">{t("تعديل اسم المواصفة أو حذفه يؤثّر على المنتجات اللي بتستخدمه بهالمتجر.")}</p>
          <form method="get" action={`${areaPaths[context.area]}#product-specifications`} className="product-spec-variant panel-form">
            {[...new URLSearchParams(props.productQuery)].map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
            <input type="hidden" name="variant" value={selected.id} />
            <label>{t("اسم المواصفة")}<select name="specification" key={specification?.id} defaultValue={specification?.id ?? ""} required>
              <option value="">{t("اختر")}</option>{names.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <button className="button secondary">{t("عرض الاسم")}</button>
          </form>
          {specification && (["update", "remove"] as const).filter((key) => allowed(context, nameActions[key])).map((key) =>
            <OperationForm key={key + specification.id} locale={context.locale} branches={[]}
              operation={{ ...nameActions[key], fields: nameActions[key].fields?.map((field) => ({ ...field, label: "اسم المواصفة" })) }}
              defaults={specification}
              submit={performOperation.bind(null, context.area, context.scope, "specifications", key, specification.id, undefined)} />)}
        </details>}
      </div>
  </section>;
}

function ValueForm({ context, productId, variantId, value, action, title, operation }: {
  context: OperationsContext; productId: number; variantId: number; value?: SpecificationValue;
  action: "create" | "update" | "remove"; title: string; operation: Operation;
}) {
  const t = panelTranslator(context.locale);
  return <details className="owner-options">
    <summary>{t(title)}</summary>
    <OperationForm locale={context.locale} branches={[]} operation={operation} defaults={value}
      submit={saveProductSpecificationValue.bind(null, context.area, context.scope, productId, variantId, action, value?.id)} />
  </details>;
}
