"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { customerCookie } from "@/features/auth/session";
import { expireSession, sessionLogin } from "@/features/auth/session-expired";
import { customerShopHref } from "@/features/account/navigation";
import type { AccountState } from "@/features/account/actions";
import { isSlug } from "@/features/store-context/navigation";
import { laravel, LaravelError, type ShopScope } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";

async function orderMutation(scope: ShopScope, id: number, body?: { sale_order_item_id: number; quantity: number; reason: string }): Promise<AccountState> {
  const ar = (await getShopLocale()) === "ar";
  const failure = ar ? "تعذّر تحديث الطلب." : "The order could not be updated.";
  if (!isSlug(scope.store) || !isSlug(scope.branch) || !Number.isSafeInteger(id) || id < 1) return { error: failure };
  const destination = customerShopHref(scope, "/orders/" + id);
  const token = (await cookies()).get(customerCookie)?.value;
  if (!token) redirect(sessionLogin(destination));
  try {
    await laravel("my-orders/" + id + (body ? "/returns" : "/cancel"), { token, scope, method: body ? "POST" : "PATCH", body });
  } catch (error) {
    if (error instanceof LaravelError) {
      if (error.status === 401) await expireSession(customerCookie, destination);
      if (error.status === 422) return { error: error.payload.errors?.order?.[0] ?? error.payload.message ?? failure,
        fieldErrors: Object.fromEntries(Object.entries(error.payload.errors ?? {}).map(([key, messages]) => [key, messages[0]])) };
      if (error.status === 403 || error.status === 404) return { error: ar ? "الطلب غير متاح في هذا السياق." : "The order is unavailable in this scope." };
      if (error.status === 429) return { error: ar ? "انتظر قبل المحاولة مجدداً." : "Wait before trying again.", retryAt: error.retryAt };
    }
    return { error: failure };
  }
  revalidatePath("/shop/" + scope.store, "layout");
  return { saved: true };
}

export async function cancelCustomerOrder(scope: ShopScope, id: number, _: AccountState, form: FormData): Promise<AccountState> {
  if (form.get("confirm") !== "yes") return {};
  return orderMutation(scope, id);
}

export async function requestCustomerReturn(scope: ShopScope, id: number, _: AccountState, form: FormData): Promise<AccountState> {
  const ar = (await getShopLocale()) === "ar";
  const reason = typeof form.get("reason") === "string" ? String(form.get("reason")).trim() : "";
  const sale_order_item_id = Number(form.get("sale_order_item_id"));
  const quantity = Number(form.get("quantity"));
  if (![sale_order_item_id, quantity].every((value) => Number.isSafeInteger(value) && value > 0) || !reason || reason.length > 500) {
    return { error: ar ? "راجع الصنف والكمية والسبب." : "Check the item, quantity and reason." };
  }
  const result = await orderMutation(scope, id, { sale_order_item_id, quantity, reason });
  return result.saved ? result : { ...result, values: { sale_order_item_id: String(sale_order_item_id), quantity: String(quantity), reason } };
}
