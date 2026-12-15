"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { laravel, LaravelError, type ShopScope } from "@/shared/api/laravel";
import { expireSession, sessionLogin } from "@/features/auth/session-expired";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { displayCurrencyCode, isSlug, shopHref } from "@/features/store-context/navigation";
import { requireCustomerForItem, customerCookie, pendingItemCookie, verificationEmailCookie, verificationCooldown, type CartSelection } from "@/features/auth/session";
import { getCart, sendCartAddition } from "./api";
import { cartRequest } from "./mutations";
import { customerShopHref } from "@/features/account/navigation";
import { canProceed, cartSnapshot } from "./state";

export type CartResult = { error?: string; saved?: boolean; retryAt?: number };

export async function changeCart(scope: ShopScope, itemId: number, variantId: number | null, _: CartResult, form: FormData): Promise<CartResult> {
  const locale = await getShopLocale();
  const ar = locale === "ar";
  const { cart } = shopMessages(locale);
  if (!isSlug(scope.store) || !isSlug(scope.branch)) return { error: cart.loadFailed };
  const destination = shopHref(scope.store, scope.branch, "/cart", new URLSearchParams({ currency: displayCurrencyCode(scope.currency) }));
  const token = (await cookies()).get(customerCookie)?.value;
  if (!token) redirect(sessionLogin(destination));
  const intent = form.get("intent");
  if (intent === "clear" && form.get("confirm") !== "yes") return { error: cart.loadFailed };
  const request = cartRequest(String(intent), itemId, variantId, form.get("quantity"));
  if (!request) return { error: cart.invalidQuantity };
  try {
    await laravel(request.path, { ...request, scope, token });
  } catch (error) {
    if (error instanceof LaravelError) {
      if (error.status === 401) await expireSession(customerCookie, destination);
      if ([404, 409, 422].includes(error.status)) revalidatePath(shopHref(scope.store), "layout");
      if (error.status === 403) return { error: ar ? "لا يمكنك تعديل السلة بهذا النطاق." : "You cannot change this cart in the current scope." };
      if (error.status === 429) return { error: ar ? "انتظر قبل المحاولة مجدداً." : "Wait before trying again.", retryAt: error.retryAt };
      if ([404, 409, 422].includes(error.status)) return { error: error.payload.errors?.quantity?.[0]
        ?? (error.status === 422 ? cart.stockChanged : ar ? "تغيّرت السلة. راجع العناصر الحالية." : "The cart changed. Review the current items.") };
    }
    return { error: ar ? "تعذّر تأكيد التعديل. راجع السلة قبل إعادة المحاولة." : "The update could not be confirmed. Check the cart before retrying." };
  }
  revalidatePath(shopHref(scope.store), "layout");
  return { saved: true };
}

// Recheck stock and prices just before handing off to the existing checkout.
export async function reviewCart(scope: ShopScope, snapshot: string): Promise<CartResult> {
  const locale = await getShopLocale();
  const { cart } = shopMessages(locale);
  if (!isSlug(scope.store) || !isSlug(scope.branch)) return { error: cart.loadFailed };
  const destination = customerShopHref(scope, "/cart");
  const token = (await cookies()).get(customerCookie)?.value;
  if (!token) redirect(sessionLogin(destination));
  try {
    const latest = await getCart(scope, token);
    if (!canProceed(latest) || cartSnapshot(latest) !== snapshot) {
      revalidatePath(shopHref(scope.store), "layout");
      return { error: locale === "ar" ? "تغيّرت السلة. راجع الكميات والأسعار قبل المتابعة." : "Your cart changed. Review quantities and prices before continuing." };
    }
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) return expireSession(customerCookie, destination);
    return { error: cart.loadFailed, retryAt: error instanceof LaravelError ? error.retryAt : undefined };
  }
  redirect(customerShopHref(scope, "/checkout"));
}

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

  const productId = Number(form.get("productId"));
  const unitPrice = form.get("unitPrice");
  if (!Number.isSafeInteger(productId) || productId < 1 || typeof unitPrice !== "string" || !unitPrice) {
    redirect("/login?add=1");
  }
  return requireCustomerForItem({ store, branch, currency, productId, variantId, quantity, unitPrice });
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
  jar.delete(verificationCooldown);
  const store = form.get("store");
  const branch = form.get("branch");
  return isSlug(store) ? shopHref(store, isSlug(branch) ? branch : undefined) : "/shop";
}
