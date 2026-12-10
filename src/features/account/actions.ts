"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { customerCookie } from "@/features/auth/session";
import { shopHref } from "@/features/store-context/navigation";
import { laravel, LaravelError, type ShopScope } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { checkoutCopy } from "@/features/checkout/copy";
import { accountCopy } from "./copy";
import { accountHref } from "./navigation";

type NameFields = { f_name: string; l_name: string };
export type AccountState = { saved?: boolean; error?: string; fieldErrors?: Partial<NameFields>; values?: NameFields };

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

async function save(scope: ShopScope, path: string, method: "POST" | "PUT", body: Record<string, string>): Promise<AccountState> {
  const [jar, locale] = await Promise.all([cookies(), getShopLocale()]);
  const token = jar.get(customerCookie)?.value;
  const login = "/login?" + new URLSearchParams({ continue: accountHref(scope, path === "userme" ? "profile" : "addresses") });
  if (!token) redirect(login);
  try {
    await laravel(path, { scope, token, body, method });
  } catch (error) {
    if (error instanceof LaravelError) {
      if (error.status === 401 || error.status === 403) redirect(login);
      if (path === "userme" && error.status === 422) {
        const fieldErrors = { f_name: error.payload.errors?.f_name?.[0], l_name: error.payload.errors?.l_name?.[0] };
        if (fieldErrors.f_name || fieldErrors.l_name) return { fieldErrors, values: { f_name: body.f_name, l_name: body.l_name } };
      }
    }
    return { error: accountCopy(locale).saveError };
  }
  revalidatePath(shopHref(scope.store), "layout");
  return { saved: true };
}

export async function saveProfile(scope: ShopScope, _: AccountState, form: FormData): Promise<AccountState> {
  const values = { f_name: field(form, "f_name"), l_name: field(form, "l_name") };
  const copy = accountCopy(await getShopLocale());
  const fieldError = (value: string) => !value ? copy.fieldRequired : value.length > 50 ? copy.nameLength : undefined;
  const fieldErrors = { f_name: fieldError(values.f_name), l_name: fieldError(values.l_name) };
  if (fieldErrors.f_name || fieldErrors.l_name) return { fieldErrors, values };
  return save(scope, "userme", "PUT", values);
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
  return save(scope, id === null ? "addressuser" : "addressuser/" + id, id === null ? "POST" : "PUT", body);
}
