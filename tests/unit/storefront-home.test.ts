import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogPage, CatalogVariant } from "@/features/catalog/catalog";
import { homeData } from "@/features/catalog/home/home-data";
import { laravel } from "@/shared/api/laravel";
import { purchaseDetail } from "@/features/account/data";

vi.mock("@/shared/api/laravel", () => ({ laravel: vi.fn(), productImageUrl: (url: string | null) => url }));
vi.mock("@/features/account/data", () => ({ purchaseDetail: vi.fn() }));

const scope = { store: "shop", branch: "main", currency: "USD" };
const categories = [{ id: 1, name: "Audio" }, { id: 2, name: "Clothing" }];

function variant(id: number, product: number, stock = 2): CatalogVariant {
  return {
    id, sku: String(id), available_quantity: stock,
    price_money: { local: { amount: 12, currency: "USD", formatted: "$ 12.00 USD" } },
    product: { id: product, name: "Item", is_active: true, description: null, category_id: product, image_url: "/item.webp" },
  };
}

function catalog(data: CatalogVariant[], pages = 1): CatalogPage {
  return { data, meta: { current_page: 1, last_page: pages, total: data.length } };
}

describe("signed-in storefront selections", () => {
  beforeEach(() => vi.resetAllMocks());

  it("keeps the API ranking, deduplicates products and skips sold-out or missing inventory", async () => {
    vi.mocked(laravel).mockResolvedValueOnce({ "best seller": { data:
      [2, 5, 4, 3, 1].map(product_variant_id => ({ product_variant_id, total_quantity: 1 })) } })
      .mockResolvedValueOnce([]);
    const result = await homeData(catalog([variant(1, 1), variant(2, 2, 0), variant(3, 3), variant(4, 1)]), categories, scope, "session");
    expect(result.best.map(row => row.id)).toEqual([4, 3]);
    expect(result.featured.map(row => row.id)).toEqual([1]);
    expect(result.again).toEqual([]);
    expect(laravel).toHaveBeenCalledTimes(2);
  });

  it("uses current scoped prices and a bounded stock lookup for previously ordered variants", async () => {
    const rows = [variant(8, 1), variant(9, 2)];
    vi.mocked(laravel).mockResolvedValueOnce(null)
      .mockResolvedValueOnce([{ id: 2, status: "cancelled" }, { id: 1, status: "paid" }])
      .mockResolvedValueOnce(catalog(rows));
    vi.mocked(purchaseDetail).mockResolvedValue({
      status: "paid", payment: { status: "paid" },
      sale_order_items: [9, 8, 9].map(product_variant_id => ({ product_variant_id, unit_price: 7 })),
    } as NonNullable<Awaited<ReturnType<typeof purchaseDetail>>>);
    const result = await homeData(catalog([], 2), categories, scope, "session");
    expect(purchaseDetail).toHaveBeenCalledExactlyOnceWith(scope, "session", 1);
    expect(result.again).toEqual([rows[1], rows[0]]);
    expect(laravel).toHaveBeenCalledTimes(3);
    expect(laravel).toHaveBeenLastCalledWith("publicproductVariants?in_stock=1&sort=id&page=1", { scope });
  });

  it("keeps category browsing when optional services are down", async () => {
    vi.mocked(laravel).mockRejectedValue(new Error("unavailable"));
    const result = await homeData(catalog([variant(1, 1)]), categories, scope, "session");
    expect(result).toEqual({ featured: [{ ...categories[0], image: "/item.webp" }], best: [], again: [] });
  });
});
