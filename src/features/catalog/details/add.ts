"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { customerShopHref } from "@/features/account/navigation";
import { customerCookie, requireCustomerForItem } from "@/features/auth/session";
import { expireSession } from "@/features/auth/session-expired";
import { getCart, sendCartAddition } from "@/features/cart/api";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import { LaravelError, type ShopScope } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { lineCapacity } from "./variants";

export type Addition = { error?: string; added?: number };

export async function addSelection(scope: ShopScope, variantId: number, productId: number, unitPrice: string, _: Addition, form: FormData): Promise<Addition> {
  const { cart } = shopMessages(await getShopLocale());
  const { store, branch } = scope;
  const currency = displayCurrencyCode(scope.currency);
  const quantity = Number(form.get("quantity"));
  if (!isSlug(store) || !isSlug(branch) || !Number.isSafeInteger(variantId) || variantId < 1
      || !Number.isSafeInteger(quantity) || quantity < 1) return { error: cart.invalidQuantity };

  const token = (await cookies()).get(customerCookie)?.value;
  const destination = customerShopHref({ store, branch, currency }, "/cart");
  if (!token) return requireCustomerForItem({ store, branch, currency, variantId, productId, quantity, unitPrice });
  try {
    // Another tab may have changed the line since rendering. Laravel locks
    // the cart and checks live inventory again during the actual addition.
    const current = await getCart({ store, branch, currency }, token);
    const line = current.items.find(item => item.variant?.id === variantId);
    if (quantity > lineCapacity(line)) {
      refresh();
      return { error: cart.stockChanged };
    }
    await sendCartAddition({ store, branch, currency, variantId, quantity, expiresAt: Date.now() + 1800000 }, token);
  } catch (error) {
    if (error instanceof LaravelError) {
      if (error.status === 401) return expireSession(customerCookie, destination);
      if ([404, 409, 422].includes(error.status)) {
        refresh();
        return { error: cart.insufficientStock };
      }
    }
    return { error: cart.checkAddition };
  }
  refresh();
  return { added: quantity };
}
