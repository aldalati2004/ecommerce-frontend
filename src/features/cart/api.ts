import { cache } from "react";
import { laravel, LaravelError, type ShopScope } from "@/shared/api/laravel";
import { isRecord } from "@/shared/api/http-error";
import type { SelectionIssue } from "@/features/auth/selection";

export type CartMoney = { amount: string; currency: string; formatted: string };
export type CartItem = Cart["items"][number];
export type Cart = {
  cart_token?: string | null;
  currency: string;
  total_quantity: number;
  items: Array<{
    id: number;
    quantity: number;
    max_quantity: number | null;
    product: { id: number; name: string; image_url: string | null } | null;
    variant: {
      id: number; sku: string;
      options: { name: string | null; value: string }[];
      stock: { in_stock: boolean; low_stock: boolean };
    } | null;
    issues: { code: string; message: string }[];
    unit_price: CartMoney;
    line_total: CartMoney;
  }>;
  summary: { subtotal: CartMoney; total: CartMoney; shipping: CartMoney | null; tax: CartMoney | null };
};

export async function getCart(scope: ShopScope, token: string) {
  const { data } = await laravel<{ data: Cart }>("Cartuser", { scope, token,
    validate: (value) => isRecord(value) && isRecord(value.data) && Array.isArray(value.data.items)
      && typeof value.data.total_quantity === "number" && isRecord(value.data.summary) && isRecord(value.data.summary.total),
  });
  return data;
}

// Share only render-time reads within one request. Mutations and checkout always read live data.
const readDisplayCart = cache((store: string, branch: string, currency: string, token: string) =>
  getCart({ store, branch, currency }, token));

export function displayCart(scope: ShopScope, token: string) {
  return readDisplayCart(scope.store, scope.branch, scope.currency ?? "USD", token);
}

export type AdditionSelection = ShopScope & {
  productId: number; variantId: number; amount: string; currency: string; inCart: number;
};

export function additionIssue(error: LaravelError): SelectionIssue {
  const fields = error.payload.errors;
  if (fields?.expected_unit_price || fields?.expected_currency) return "changed";
  if (fields?.expected_cart_quantity) return "cartChanged";
  return "stock";
}

export async function sendCartAddition(item: AdditionSelection, quantity: number, token: string) {
  await laravel("Cartuser", {
    scope: item,
    token,
    body: {
      product_variant_id: item.variantId, quantity,
      expected_unit_price: item.amount, expected_currency: item.currency, expected_cart_quantity: item.inCart,
    },
  });
}
