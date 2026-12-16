import { laravel, type ShopScope } from "@/shared/api/laravel";
import { isRecord } from "@/shared/api/http-error";
import type { CartSelection } from "@/features/auth/session";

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

export async function sendCartAddition(item: CartSelection, token: string) {
  await laravel("Cartuser", {
    scope: item,
    token,
    body: { product_variant_id: item.variantId, quantity: item.quantity },
  });
}
