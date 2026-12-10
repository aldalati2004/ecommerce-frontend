import { laravel, type ShopScope } from "@/shared/api/laravel";
import type { CartSelection } from "@/features/auth/session";

type Money = { formatted: string };
export type Cart = {
  total_quantity: number;
  items: Array<{
    id: number;
    quantity: number;
    product: { id: number; name: string; image_url: string | null } | null;
    variant: { sku: string; options: { name: string; value: string }[] } | null;
    unit_price: Money;
    line_total: Money;
  }>;
  summary: { total: Money };
};

export async function getCart(scope: ShopScope, token: string) {
  const { data } = await laravel<{ data: Cart }>("Cartuser", { scope, token });
  return data;
}

export async function sendCartAddition(item: CartSelection, token: string) {
  await laravel("Cartuser", {
    scope: item,
    token,
    body: { product_variant_id: item.variantId, quantity: item.quantity },
  });
}
