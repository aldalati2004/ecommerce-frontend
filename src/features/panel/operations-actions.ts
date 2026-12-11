"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { panelSessionCookie, sessionCookieOptions, staffCookie } from "@/features/auth/session";
import { expireSession } from "@/features/auth/session-expired";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { allowed, operationsContext, resourcePath } from "./operations-context";
import { areaPaths, getField, type Area, type Operation, type Row, type Scope } from "./operations-model";
import { modules } from "./operations-registry";
import { isCheckoutAmount } from "@/features/checkout/decimal";
import { manualPaymentKind } from "./operation-detail";

export type OperationResult = {
  error?: string; success?: string; errors?: Record<string, string[]>; data?: Row;
};

export async function performOperation(area: Area, scope: Scope, moduleKey: string, actionKey: string, id: number | undefined, sub: number | undefined,
  _: OperationResult, formData: FormData): Promise<OperationResult> {
  const context = await operationsContext(area, scope);
  const definition = Object.hasOwn(modules, moduleKey) ? modules[moduleKey] : undefined;
  const actions = definition?.actions ?? {};
  const operation = Object.hasOwn(actions, actionKey) ? actions[actionKey] : undefined;
  if (!definition || !operation || (moduleKey === "visa" && !context.visaSandbox) || !allowed(context, definition) || !allowed(context, operation)) {
    return { error: "ما عندك صلاحية لهالإجراء." };
  }
  return executeOperation(context, moduleKey, operation, id, sub, formData);
}

export async function removeOwnerRecord(scope: Scope, moduleKey: "users" | "addresses" | "team", id: number, returnHref: string,
  state: OperationResult, formData: FormData): Promise<OperationResult> {
  const result = await performOperation("owner", scope, moduleKey, "remove", id, undefined, state, formData);
  if (result.success && returnHref.startsWith(areaPaths.owner + "?")) redirect(returnHref + "&done=" + moduleKey);
  return result;
}

export async function saveProductSpecificationValue(area: Area, scope: Scope, productId: number, variantId: number,
  actionKey: "create" | "update" | "remove", valueId: number | undefined, _: OperationResult, formData: FormData): Promise<OperationResult> {
  const context = await operationsContext(area, scope);
  const moduleKey = "variant-specs";
  const definition = modules[moduleKey];
  const operation = definition.actions?.[actionKey];
  if (!["create", "update", "remove"].includes(actionKey) || !operation || !allowed(context, modules.products)
    || !allowed(context, modules.variants) || !allowed(context, definition) || !allowed(context, operation)) {
    return { error: "ما عندك صلاحية لهالإجراء." };
  }
  const missing = { error: "السجل أو العملية غير متاحين بالسياق الحالي." };
  if (![productId, variantId].every((id) => Number.isSafeInteger(id) && id > 0)) return missing;

  try {
    const options = { token: context.token, scope: context.scope };
    const variant = await laravel<Row>(resourcePath(modules.variants.show!, context, { id: variantId }), options);
    if (Number(getField(variant, "product.id")) !== productId) return missing;
    if (actionKey !== "create") {
      if (!valueId || !Number.isSafeInteger(valueId) || valueId < 1) return missing;
      const value = await laravel<Row>(resourcePath(definition.show!, context, { id: valueId }), options);
      if (Number(value.product_variant_id) !== variantId) return missing;
    }
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(panelSessionCookie[area]);
    if (error instanceof LaravelError && [403, 404].includes(error.status)) return missing;
    return { error: "تعذّر الاتصال أو الحفظ. حدّث الصفحة وجرّب مرة تانية." };
  }

  const data = new FormData();
  for (const key of actionKey === "create" ? ["value", "specification_id"] : actionKey === "update" ? ["value"] : ["confirm"]) {
    const value = formData.get(key);
    if (typeof value === "string") data.set(key, value);
  }
  if (actionKey === "create") data.set("product_variant_id", String(variantId));
  if (actionKey === "update" && !String(data.get("value") ?? "").trim()) {
    return { errors: { value: ["أدخل قيمة المواصفة."] } };
  }
  return executeOperation(context, moduleKey, operation, valueId, undefined, data);
}

export async function saveProductPhoto(area: Area, scope: Scope, productId: number, action: "create" | "update" | "remove",
  imageId: number | undefined, _: OperationResult, data: FormData): Promise<OperationResult> {
  const context = await operationsContext(area, scope);
  const definition = modules.images;
  const operation = definition.actions?.[action];
  if (!operation || !["create", "update", "remove"].includes(action) || !allowed(context, definition) || !allowed(context, operation)) {
    return { error: "ما عندك صلاحية لهالإجراء." };
  }
  if (!Number.isSafeInteger(productId) || productId < 1) return { error: "السجل أو العملية غير متاحين بالسياق الحالي." };
  if (action !== "create") {
    if (!imageId || !Number.isSafeInteger(imageId) || imageId < 1) return { error: "السجل أو العملية غير متاحين بالسياق الحالي." };
    try {
      await laravel(`productsImagePublic/${productId}/images/${imageId}`, { token: context.token, scope: context.scope });
    } catch (error) {
      if (error instanceof LaravelError && error.status === 401) await expireSession(panelSessionCookie[area]);
      return { error: "السجل أو العملية غير متاحين بالسياق الحالي." };
    }
  }
  data.set("product_id", String(productId));
  return executeOperation(context, "images", operation, imageId, undefined, data);
}

async function executeOperation(context: Awaited<ReturnType<typeof operationsContext>>, moduleKey: string, operation: Operation,
  id: number | undefined, sub: number | undefined, formData: FormData): Promise<OperationResult> {
  const { area, scope } = context;
  if (operation.confirm && formData.get("confirm") !== "yes") return { error: "أكد الإجراء قبل الحفظ." };

  const body: Row = { ...operation.fixed };
  const files = new FormData();
  const fields = operation.fields ?? [];
  for (const field of fields) {
    const value = formData.get(field.key);
    if (field.type === "file") {
      if (value instanceof File && value.size > 0) files.set(field.key, value);
    } else if (typeof value === "string" && field.key !== "target") {
      const clean = field.type === "password" ? value : value.trim();
      if (clean !== "") body[field.key] = field.type === "boolean" ? clean === "1" : clean;
      else if (field.nullable) body[field.key] = null;
    }
  }
  const path = resourcePath(operation.path, context, { id, sub, target: Number(formData.get("target")) });
  let method = operation.method;
  let requestBody: Row | FormData = body;
  if ([...files].length) {
    for (const [key, value] of Object.entries(body)) files.set(key, typeof value === "boolean" ? (value ? "1" : "0") : String(value ?? ""));
    if (method === "PUT") {
      files.set("_method", "PUT");
      method = "POST";
    }
    requestBody = files;
  }

  try {
    if (moduleKey === "users" && operation.method === "PUT" && id === context.user.id && body.password !== undefined) {
      return { error: context.locale === "ar" ? "غيّر كلمة المرور من صفحة حسابك." : "Change your password from your account page." };
    }
    if (moduleKey === "payments" && operation.method === "PATCH" && id) {
      const current = await laravel<Row>("payments/" + id, { token: context.token, scope });
      const kind = manualPaymentKind(current, area);
      if (!kind) return { error: context.locale === "ar" ? "الدفعة غير متاحة للتحصيل اليدوي." : "This payment is unavailable for manual collection." };
      if (kind !== "sham_cash") delete body.transfer_reference;
      if (!isCheckoutAmount(body.amount)) return { errors: { amount: [context.locale === "ar" ? "أدخل المبلغ المستلم بصيغة صحيحة." : "Enter a valid received amount."] } };
    }
    const result = await laravel<Row>(path, { token: context.token, scope, method, body: requestBody });
    if (moduleKey === "users" && operation.method === "DELETE" && result?.message === "The admin account cannot be deleted") {
      return { error: "ما فيك تحذف حساب مدير أو سوبر أدمن." };
    }
    revalidatePath(areaPaths[area]);
    if (moduleKey === "branches" && area === "owner") revalidatePath("/panel/owner");
    return { success: "تم الحفظ.", data: operation.result ? result : undefined };
  } catch (error) {
    if (error instanceof LaravelError) {
      if (error.status === 401) await expireSession(panelSessionCookie[area]);
      if (error.status === 403) return { error: "ما عندك صلاحية لهالإجراء." };
      if (error.status === 404) return { error: "السجل أو العملية غير متاحين بالسياق الحالي." };
      if (moduleKey === "inventory" && error.status === 409) {
        revalidatePath(areaPaths[area]);
        return { error: "تغيّرت الكمية منذ فتح النموذج. راجع الكمية الحالية وحاول مرة تانية." };
      }
      if (error.status === 422) {
        if (moduleKey === "payments") revalidatePath(areaPaths[area]);
        return { error: error.payload.errors ? "راجع الحقول المبيّنة." : error.payload.message, errors: error.payload.errors };
      }
    }
    return { error: "تعذّر الاتصال أو الحفظ. حدّث الصفحة وجرّب مرة تانية." };
  }
}

export async function staffLogout() {
  const jar = await cookies();
  const token = jar.get(staffCookie)?.value;
  if (token) await laravel("logout", { token, method: "POST" }).catch(() => undefined);
  jar.set(staffCookie, "", sessionCookieOptions(staffCookie, true));
  redirect("/login");
}
