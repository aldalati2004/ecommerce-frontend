import "server-only";
import { cache } from "react";
import type { OrderItem } from "@/features/checkout/order-types";
import { laravel, productImageUrl, type ShopScope } from "@/shared/api/laravel";

export type CurrentVariant = {
  id: number; sku: string; available_quantity: number;
  price_money: { local: { amount: string | number; currency: string } };
  product: {
    id: number; name: string; variant_count?: number; is_active: boolean;
    image_url: string | null; image_urls?: string[];
  };
};
type CatalogPage = { data: CurrentVariant[]; meta: { last_page: number } };

// Search is partial. Do not substitute another SKU or an item with a reused SKU.
const findVariant = cache(async (scope: ShopScope, id: number | null | undefined, sku: string) => {
  if (!sku?.trim()) return null;
  const query = new URLSearchParams({ "filter[search]": sku, include_images: "1", sort: "id" });
  for (let page = 1; ; page++) {
    query.set("page", String(page));
    const result = await laravel<CatalogPage>("publicproductVariants?" + query, { scope }).catch(() => null);
    if (!Array.isArray(result?.data) || result.data.length === 0) return null;
    const match = result.data.find(row => id != null ? row.id === id : row.sku === sku);
    if (match) return match;
    if (!(page < result.meta?.last_page)) return null;
  }
});

export function currentVariant(scope: ShopScope, item: OrderItem) {
  return findVariant(scope, item.product_variant_id, item.sku);
}

export function photos(variant: CurrentVariant | null) {
  if (!variant?.product) return [];
  const images = [variant.product.image_url, ...(variant.product.image_urls ?? [])];
  return [...new Set(images.map(productImageUrl).filter((src): src is string => !!src))];
}
