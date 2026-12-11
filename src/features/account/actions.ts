"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieOptions, customerCookie, ownerCookie, sessionCookieOptions, verificationEmailCookie } from "@/features/auth/session";
import { expireSession, sessionLogin } from "@/features/auth/session-expired";
import { isSlug, shopHref } from "@/features/store-context/navigation";
import { ownerSession } from "@/features/panel/owner-session";
import { laravel, LaravelError, type ShopScope } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { checkoutCopy } from "@/features/checkout/copy";
import { accountCopy } from "./copy";
import { accountHref } from "./navigation";
import { customerProfile } from "./data";

export type AccountState = { saved?: boolean; error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string>; retryAt?: number };

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

async function mutateAccount(scope: ShopScope, path: "userme" | "addressuser" | "notifications", method: "POST" | "PUT" | "DELETE" | "PATCH", body?: Record<string, string>, suffix = ""): Promise<AccountState> {
  const [jar, locale] = await Promise.all([cookies(), getShopLocale()]);
  const copy = accountCopy(locale);
  if (!isSlug(scope.store) || !isSlug(scope.branch)) return { error: copy.saveError };
  const token = jar.get(customerCookie)?.value;
  const destination = accountHref(scope, path === "userme" ? "profile" : path === "notifications" ? "notifications" : "addresses");
  if (!token) redirect(sessionLogin(destination));
  try {
    const result = await laravel<{ email_verification_required?: boolean; verification_code_sent?: boolean; user?: { email?: string } } | undefined>(path + suffix, { scope, token, body, method });
    if (path === "userme" && result?.email_verification_required && result.user?.email) {
      jar.set(verificationEmailCookie, result.user.email, { ...cookieOptions, maxAge: 1800 });
      jar.set(customerCookie, "", sessionCookieOptions(customerCookie, true));
      revalidatePath(shopHref(scope.store), "layout");
      // Keep the backend's delivery outcome when entering email verification.
      return { saved: true, values: { verification: result.verification_code_sent ? "sent" : "unavailable" } };
    }
  } catch (error) {
    if (error instanceof LaravelError) {
      if (error.status === 401) await expireSession(customerCookie, destination);
      return accountError(error, locale);
    }
    return { error: copy.saveError };
  }
  revalidatePath(shopHref(scope.store), "layout");
  return { saved: true };
}

function accountError(error: unknown, locale: "ar" | "en"): AccountState {
  if (error instanceof LaravelError) {
    if (error.status === 403) return { error: locale === "ar" ? "الصلاحيات الحالية لا تسمح بهذا الإجراء." : "Your current access does not allow this action." };
    if (error.status === 404) return { error: locale === "ar" ? "السجل غير متاح." : "This record is unavailable." };
    if (error.status === 422) return {
      error: error.payload.message,
      fieldErrors: Object.fromEntries(Object.entries(error.payload.errors ?? {}).map(([key, messages]) => [key, messages[0]])),
    };
    if (error.status === 429) return { error: locale === "ar" ? "انتظر قبل المحاولة مجدداً." : "Wait before trying again.", retryAt: error.retryAt };
  }
  return { error: accountCopy(locale).saveError };
}

export async function saveProfile(scope: ShopScope, _: AccountState, form: FormData): Promise<AccountState> {
  if (!isSlug(scope.store) || !isSlug(scope.branch)) return { error: accountCopy(await getShopLocale()).saveError };
  const locale = await getShopLocale();
  const values = { f_name: field(form, "f_name"), l_name: field(form, "l_name"), email: field(form, "email"), phone: field(form, "phone") };
  const copy = accountCopy(locale);
  const fieldError = (value: string) => !value ? copy.fieldRequired : value.length > 50 ? copy.nameLength : undefined;
  const fieldErrors = Object.fromEntries(Object.entries({ f_name: fieldError(values.f_name), l_name: fieldError(values.l_name) }).filter((pair): pair is [string, string] => !!pair[1]));
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };
  const token = (await cookies()).get(customerCookie)?.value;
  const destination = accountHref(scope, "profile");
  if (!token) redirect(sessionLogin(destination));
  let profile;
  try {
    profile = await customerProfile(token, scope.store, scope.branch, scope.currency ?? "USD");
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie, destination);
    return { ...accountError(error, locale), values };
  }
  const body = Object.fromEntries(Object.entries(values).filter(([key, value]) =>
    value !== profile[key as keyof typeof values] && (value !== "" || key !== "phone")));
  if (!Object.keys(body).length) return { saved: true };
  const result = await mutateAccount(scope, "userme", "PUT", body);
  if (result.values?.verification) redirect("/shop/verify-email" + (result.values.verification === "sent" ? "" : "?delivery=unavailable"));
  return result.saved ? result : { ...result, values };
}

export async function saveAddress(scope: ShopScope, id: number | null, _: AccountState, form: FormData): Promise<AccountState> {
  const body = {
    address_line: field(form, "address_line"),
    city: field(form, "city"),
    country: field(form, "country"),
    postal_code: field(form, "postal_code"),
  };
  if (Object.values(body).some((value) => !value || value.length > 255)) {
    return { error: checkoutCopy(await getShopLocale()).fillAddress };
  }
  if (id !== null && (!Number.isSafeInteger(id) || id < 1)) return { error: accountCopy(await getShopLocale()).saveError };
  const result = await mutateAccount(scope, "addressuser", id === null ? "POST" : "PUT", body, id === null ? "" : "/" + id);
  return result.saved ? result : { ...result, values: body };
}

export async function removeAddress(scope: ShopScope, id: number, _: AccountState, form: FormData): Promise<AccountState> {
  if (!Number.isSafeInteger(id) || id < 1 || form.get("confirm") !== "yes") return { error: accountCopy(await getShopLocale()).saveError };
  return mutateAccount(scope, "addressuser", "DELETE", undefined, "/" + id);
}

export async function closeCustomerAccount(scope: ShopScope, _: AccountState, form: FormData): Promise<AccountState> {
  if (form.get("confirm") !== "yes") return { error: accountCopy(await getShopLocale()).saveError };
  const result = await mutateAccount(scope, "userme", "DELETE");
  if (!result.saved) return result;
  const jar = await cookies();
  jar.set(customerCookie, "", sessionCookieOptions(customerCookie, true));
  jar.delete("shop_pending_item");
  jar.delete(verificationEmailCookie);
  redirect(shopHref(scope.store, scope.branch));
}

export async function markCustomerNotifications(scope: ShopScope, id: number | null): Promise<AccountState> {
  if (id !== null && (!Number.isSafeInteger(id) || id < 1)) return { error: accountCopy(await getShopLocale()).saveError };
  return mutateAccount(scope, "notifications", "PATCH", undefined, id === null ? "/read-all" : "/" + id + "/read");
}

export async function changeAccountPassword(scope: ShopScope | null, _: AccountState, form: FormData): Promise<AccountState> {
  const locale = await getShopLocale();
  const body = Object.fromEntries(["current_password", "password", "password_confirmation"].map((key) => {
    const value = form.get(key);
    return [key, typeof value === "string" ? value : ""];
  }));
  if (!body.current_password || body.password.length < 8 || body.password !== body.password_confirmation) {
    const copy = accountCopy(locale);
    const fieldErrors: Record<string, string> = {};
    if (!body.current_password) fieldErrors.current_password = copy.fieldRequired;
    if (body.password.length < 8) fieldErrors.password = locale === "ar" ? "أدخل 8 محارف على الأقل." : "Enter at least 8 characters.";
    if (body.password !== body.password_confirmation) fieldErrors.password_confirmation = locale === "ar" ? "كلمتا المرور غير متطابقتين." : "The passwords do not match.";
    return { fieldErrors };
  }
  if (scope) {
    const result = await mutateAccount(scope, "userme", "PUT", body);
    if (!result.saved) return result;
  } else {
    const { token } = await ownerSession();
    try {
      await laravel("userme", { token, method: "PUT", body });
    } catch (error) {
      if (error instanceof LaravelError && error.status === 401) await expireSession(ownerCookie);
      return accountError(error, locale);
    }
  }
  const name = scope ? customerCookie : ownerCookie;
  (await cookies()).set(name, "", sessionCookieOptions(name, true));
  redirect("/login?password=reset");
}
