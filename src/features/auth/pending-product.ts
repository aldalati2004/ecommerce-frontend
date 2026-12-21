import "server-only";
import type { CatalogPage, CatalogVariant } from "@/features/catalog/catalog";
import { remaining } from "@/features/catalog/details/variants";
import { additionIssue, getCart, sendCartAddition } from "@/features/cart/api";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { checkSelection, type SelectionIssue } from "./selection";
import type { PendingItem } from "./session";

// The single-variant response has no product, pictures or specifications.
export async function pendingVariant(item: PendingItem): Promise<CatalogVariant | null> {
  const query = new URLSearchParams({ "filter[product_id]": String(item.productId), include_images: "1", sort: "id" });
  for (let page = 1; ; page++) {
    query.set("page", String(page));
    const result = await laravel<CatalogPage>("publicproductVariants?" + query, { scope: item }).catch(() => null);
    if (!result?.data?.length) return null;
    const row = result.data.find(v => v.id === item.variantId && v.product?.id === item.productId);
    if (row) return row.product.is_active ? row : null;
    if (!(page < result.meta?.last_page)) return null;
  }
}

export async function resumeAddition(item: PendingItem, token: string): Promise<SelectionIssue | undefined> {
  const [row, cart] = await Promise.all([pendingVariant(item), getCart(item, token).catch(() => null)]);
  if (item.expiresAt <= Date.now()) return "expired";
  const issue = checkSelection(item, row);
  if (issue || !row) return issue ?? "unavailable";
  if (!cart || cart.currency !== item.currency) return "unavailable";
  const line = cart.items.find(entry => entry.variant?.id === item.variantId);
  if (item.quantity > remaining(row.available_quantity, line)) return "stock";
  try {
    // checkSelection matched this exact quote to the price saved before authentication.
    await sendCartAddition({ ...item, amount: String(row.price_money.local.amount), inCart: line?.quantity ?? 0 }, item.quantity, token);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) throw error;
    return error instanceof LaravelError && [404, 409, 422].includes(error.status) ? additionIssue(error) : "check";
  }
}
