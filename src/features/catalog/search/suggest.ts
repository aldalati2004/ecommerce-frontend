"use server";

import { customerShopHref } from "@/features/account/navigation";
import { moneyLabel } from "@/features/checkout/copy";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import { laravel, productImageUrl, type ShopScope } from "@/shared/api/laravel";
import { latinDigits } from "@/shared/i18n/locale";
import type { CatalogPage } from "../catalog";
import { parseSearch, variantQuery } from "./state";

export async function suggest(scope: ShopScope, q: string, category?: string) {
  if (!isSlug(scope?.store) || !isSlug(scope.branch) || typeof q !== "string" || !q.trim()
    || q.length > 100 || (category && (typeof category !== "string" || category.length > 1500))) return [];
  const currency = displayCurrencyCode(scope.currency);
  const context = { store: scope.store, branch: scope.branch, currency };
  const { state } = parseSearch({ q, category });
  try {
    const page = await laravel<CatalogPage>("publicproductVariants?" + variantQuery(state), { scope: context });
    return page.data.slice(0, 6).map(({ product, id, price_money, available_quantity }) => ({
      href: customerShopHref(context, "/products/" + product.id, { variant: String(id) }),
      name: latinDigits(product.name), image: productImageUrl(product.image_url),
      stock: available_quantity, price: moneyLabel(price_money.local.amount, price_money.local.currency),
    }));
  } catch {
    return null;
  }
}
