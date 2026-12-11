"use server";

import { expireSession } from "@/features/auth/session-expired";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookieOptions, ownerCookie, ownerPath } from "@/features/auth/session";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { ownerSession } from "./owner-session";
import { directoryHref, type DirectoryFilter } from "./owner-store-directory";
import type { OperationResult } from "./operations-actions";

function value(form: FormData, key: string) {
  const field = form.get(key);
  return typeof field === "string" ? field : "";
}

async function actionError(error: unknown, missing = "المتجر غير موجود."): Promise<OperationResult> {
  if (error instanceof LaravelError) {
    if (error.status === 401) await expireSession(ownerCookie);
    if (error.status === 403) return { error: "هالإجراء للسوبر أدمن فقط." };
    if (error.status === 404) return { error: missing };
    if (error.status === 422) {
      return { error: error.payload.errors ? "راجع الحقول المبيّنة." : error.payload.message ?? "تأكّد من البيانات المدخلة.", errors: error.payload.errors };
    }
  }
  return { error: "تعذّر حفظ التعديل. حدّث الصفحة وجرّب مرة تانية." };
}

export async function ownerLogout() {
  const jar = await cookies();
  const token = jar.get(ownerCookie)?.value;
  if (token) await laravel("logout", { token, method: "POST" }).catch(() => undefined);
  jar.set(ownerCookie, "", { ...cookieOptions, path: ownerPath, maxAge: 0 });
  redirect("/login");
}

export async function createStore(filter: DirectoryFilter, _: OperationResult, form: FormData): Promise<OperationResult> {
  const { token } = await ownerSession();
  let id: number;
  try {
    const store = await laravel<{ id: number }>("admin/stores", {
      token, body: { name: value(form, "name").trim(), slug: value(form, "slug").trim() },
    });
    id = store.id;
  } catch (error) {
    return actionError(error);
  }
  revalidatePath(ownerPath);
  redirect(directoryHref(filter, { store: id, done: "created" }));
}

export async function renameOwnerStore(storeId: number, _: OperationResult, form: FormData): Promise<OperationResult> {
  const { token } = await ownerSession();
  try {
    await laravel(`admin/stores/${storeId}`, { token, method: "PUT", body: { name: value(form, "name").trim() } });
  } catch (error) {
    if (error instanceof LaravelError && error.status === 422 && error.payload.errors?.name && !value(form, "name").trim()) {
      return { errors: { name: ["أدخل اسم المتجر."] } };
    }
    return actionError(error);
  }
  revalidatePath(ownerPath);
  return { success: "انحفظ اسم المتجر." };
}

export async function updateOwnerProfile(_: OperationResult, form: FormData): Promise<OperationResult> {
  const { token } = await ownerSession();
  const body: Record<string, string> = {};
  try {
    const profile = await laravel<Record<string, unknown>>("userme", { token });
    for (const key of ["f_name", "l_name", "email", "phone"]) {
      const input = value(form, key).trim();
      if (input !== "" && input !== profile[key]) body[key] = input;
    }
    if (Object.keys(body).length) await laravel("userme", { token, method: "PUT", body });
  } catch (error) {
    return actionError(error, "الحساب غير موجود.");
  }
  revalidatePath(ownerPath, "layout");
  return { success: "تم تحديث حسابك." };
}

export async function assignManager(storeId: number, filter: DirectoryFilter, replacing: boolean, _: OperationResult, form: FormData): Promise<OperationResult> {
  const { token } = await ownerSession();
  if (!Number.isSafeInteger(storeId) || storeId < 1) return { error: "رقم المتجر غير صالح." };
  if (replacing && form.get("confirm") !== "yes") return { error: "أكد الإجراء قبل الحفظ." };

  try {
    await laravel(`admin/stores/${storeId}/manager`, {
      token, method: "PUT", body: { email: value(form, "email").trim().toLowerCase() },
    });
  } catch (error) {
    return actionError(error, "ما لقينا المتجر أو الحساب بهالبريد الإلكتروني.");
  }
  revalidatePath(ownerPath);
  redirect(directoryHref(filter, { store: storeId, done: "manager" }));
}

export async function createManager(storeId: number, filter: DirectoryFilter, _: OperationResult, form: FormData): Promise<OperationResult> {
  const { token } = await ownerSession();
  if (!Number.isSafeInteger(storeId) || storeId < 1) return { error: "رقم المتجر غير صالح." };

  try {
    await laravel(`admin/stores/${storeId}/manager`, {
      token, body: {
        f_name: value(form, "f_name").trim(), l_name: value(form, "l_name").trim(),
        email: value(form, "email").trim().toLowerCase(),
        password: value(form, "password"), password_confirmation: value(form, "password_confirmation"),
      },
    });
  } catch (error) {
    return actionError(error);
  }
  revalidatePath(ownerPath);
  redirect(directoryHref(filter, { store: storeId, done: "manager" }));
}
