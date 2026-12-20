"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { customerShopHref } from "@/features/account/navigation";
import { customerCookie, requireCustomerForItem } from "@/features/auth/session";
import { expireSession } from "@/features/auth/session-expired";
import { additionIssue, sendCartAddition, type AdditionSelection } from "@/features/cart/api";
import { selectionNotice } from "@/features/auth/selection";
import { moneyLabel } from "@/features/checkout/copy";
import { isSlug } from "@/features/store-context/navigation";
import { LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";

export type Addition = { error?: string; added?: number };

export async function addSelection(item: AdditionSelection, _: Addition, form: FormData): Promise<Addition> {
  const locale = await getShopLocale();
  const { cart } = shopMessages(locale);
  const { store, branch, currency, variantId, productId, amount } = item;
  const quantity = Number(form.get("quantity"));
  if (!isSlug(store) || !isSlug(branch) || !Number.isSafeInteger(variantId) || variantId < 1
      || !Number.isSafeInteger(quantity) || quantity < 1) return { error: cart.invalidQuantity };

  const token = (await cookies()).get(customerCookie)?.value;
  const destination = customerShopHref({ store, branch, currency }, "/cart");
  if (!token) return requireCustomerForItem({ store, branch, currency, variantId, productId, quantity, unitPrice: moneyLabel(amount, currency) });
  try {
    await sendCartAddition(item, quantity, token);
  } catch (error) {
    if (error instanceof LaravelError) {
      if (error.status === 401) return expireSession(customerCookie, destination);
      if ([404, 409, 422].includes(error.status)) {
        refresh();
        return { error: selectionNotice(additionIssue(error), locale) ?? cart.insufficientStock };
      }
    }
    return { error: cart.checkAddition };
  }
  refresh();
  return { added: quantity };
}
