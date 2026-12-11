import { laravel, type ShopScope } from "@/shared/api/laravel";
import { isRecord } from "@/shared/api/http-error";
import type { CartSelection } from "@/features/auth/session";

type Money = { formatted: string };
export type Cart = {
  total_quantity: number;
  items: Array<{
    id: number;
    quantity: number;
    max_quantity: number | null;
    product: { id: number; name: string; image_url: string | null } | null;
    variant: { id: number; sku: string; options: { name: string | null; value: string }[] } | null;
    issues: { code: string; message: string }[];
    unit_price: Money;
    line_total: Money;
  }>;
  summary: { total: Money };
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
