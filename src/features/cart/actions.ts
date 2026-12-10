"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { displayCurrencyCode, isSlug, shopHref } from "@/features/store-context/navigation";
import { cookieOptions, customerCookie, pendingItemCookie, verificationEmailCookie, type CartSelection } from "@/features/auth/session";
import { sendCartAddition } from "./api";

export async function addItem(_: string, form: FormData): Promise<string> {
  const { cart } = shopMessages(await getShopLocale());
  const store = form.get("store");
  const branch = form.get("branch");
  const variantId = Number(form.get("variantId"));
  const quantity = Number(form.get("quantity"));
  if (!isSlug(store) || !isSlug(branch) || !Number.isSafeInteger(variantId) || variantId < 1
    || !Number.isSafeInteger(quantity) || quantity < 1) return cart.invalidQuantity;

  const jar = await cookies();
  const token = jar.get(customerCookie)?.value;
  const currency = displayCurrencyCode(form.get("currency"));
  const item: CartSelection = { store, branch, currency, variantId, quantity, expiresAt: Date.now() + 1800000 };
  if (token) {
    let signedIn = true;
    try {
      await sendCartAddition(item, token);
    } catch (error) {
      if (error instanceof LaravelError && error.status === 401) {
        jar.delete(customerCookie);
        signedIn = false;
      } else if (error instanceof LaravelError && error.status === 422) {
        return cart.insufficientStock;
      } else {
        return cart.checkAddition;
      }
    }
    if (signedIn) redirect(shopHref(store, branch, "/cart", new URLSearchParams({ status: "added", currency })));
  }

  jar.set(pendingItemCookie, JSON.stringify(item), { ...cookieOptions, maxAge: 1800 });
  redirect("/login");
}

export async function signOut(form: FormData) {
  redirect(await endCustomerSession(form));
}

export async function endCustomerSession(form: FormData) {
  const jar = await cookies();
  const token = jar.get(customerCookie)?.value;
  if (token) await laravel("logout", { token, body: {} }).catch(() => undefined);
  jar.delete(customerCookie);
  jar.delete(pendingItemCookie);
  jar.delete(verificationEmailCookie);
  const store = form.get("store");
  const branch = form.get("branch");
  return isSlug(store) ? shopHref(store, isSlug(branch) ? branch : undefined) : "/shop";
}
