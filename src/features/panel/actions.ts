"use server";

import { expireSession } from "@/features/auth/session-expired";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookieOptions, managerCookie } from "@/features/auth/session";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { managerSession } from "./session";
import type { PanelResult } from "./types";

function value(form: FormData, key: string) {
  const field = form.get(key);
  return typeof field === "string" ? field : "";
}

export async function managerLogout() {
  const jar = await cookies();
  const token = jar.get(managerCookie)?.value;
  if (token) await laravel("logout", { token, method: "POST" }).catch(() => undefined);
  jar.set(managerCookie, "", { ...cookieOptions, path: "/panel", maxAge: 0 });
  redirect("/login");
}

async function actionError(error: unknown): Promise<PanelResult> {
  if (error instanceof LaravelError) {
    if (error.status === 401) await expireSession(managerCookie);
    if (error.status === 403) return { error: "صلاحيات الحساب ما بتسمح بهالإجراء." };
    if (error.status === 404) return { error: "السجل غير موجود بهالفرع." };
    if (error.status === 422) {
      const detail = Object.values(error.payload.errors ?? {}).flat()[0];
      return { error: detail ?? error.payload.message ?? "تأكّد من البيانات المدخلة." };
    }
  }
  return { error: "تعذّر حفظ التعديل. حدّث الصفحة وجرّب مرة تانية." };
}

export async function confirmPayment(branchSlug: string, id: number, _: PanelResult, form: FormData): Promise<PanelResult> {
  if (!Number.isSafeInteger(id) || id < 1) return { error: "رقم الدفعة غير صالح." };
  if (form.get("confirm") !== "yes") return { error: "أكد نتيجة التحقق قبل الحفظ." };
  const { token, manager } = await managerSession();
  const branch = manager.branches.find((item) => item.slug === branchSlug);
  if (!branch || !manager.permissions.includes("confirm payment")) return { error: "ما عندك صلاحية تأكيد هالدفعة." };
  const reference = value(form, "transfer_reference").trim();

  try {
    await laravel(`payments/${id}/confirm`, {
      scope: { store: manager.store.slug, branch: branch.slug }, token, method: "PATCH",
      body: {
        ...(reference ? { transfer_reference: reference } : {}),
        amount: value(form, "amount").trim(), currency_code: value(form, "currency_code"),
      },
    });
  } catch (error) {
    if (error instanceof LaravelError && error.status === 422) revalidatePath("/panel");
    return actionError(error);
  }
  revalidatePath("/panel");
  return { success: "تأكدت الدفعة، والفاتورة صارت متاحة للزبون." };
}

export async function saveShipment(branchSlug: string, id: number, _: PanelResult, form: FormData): Promise<PanelResult> {
  if (!Number.isSafeInteger(id) || id < 1) return { error: "رقم الطلب غير صالح." };
  const { token, manager } = await managerSession();
  const branch = manager.branches.find((item) => item.slug === branchSlug);
  if (!branch || !manager.permissions.includes("update saleOrder")) return { error: "ما عندك صلاحية تعديل هالشحنة." };

  try {
    await laravel(`saleOrder/${id}/shipment`, {
      scope: { store: manager.store.slug, branch: branch.slug }, token, method: "PATCH",
      body: {
        status: value(form, "status"), carrier: value(form, "carrier").trim() || null,
        tracking_number: value(form, "tracking_number").trim() || null,
        estimated_delivery_date: value(form, "estimated_delivery_date") || null,
      },
    });
  } catch (error) {
    return actionError(error);
  }
  revalidatePath("/panel");
  return { success: "انحفظ تحديث الشحنة." };
}

export async function createBranch(_: PanelResult, form: FormData): Promise<PanelResult> {
  const { token, manager } = await managerSession();

  try {
    await laravel(`admin/stores/${manager.store.id}/branches`, {
      token, body: { name: value(form, "name").trim(), slug: value(form, "slug").trim() },
    });
  } catch (error) {
    return actionError(error);
  }
  revalidatePath("/panel");
  return { success: "انضاف الفرع وصار متاح بقائمة الفروع." };
}
