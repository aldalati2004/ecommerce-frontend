import { beforeEach, describe, expect, it, vi } from "vitest";
import { results } from "@/features/catalog/search/data";
import { clearFacets, parseSearch, resultsHref, validRange, variantQuery } from "@/features/catalog/search/state";
import { laravel } from "@/shared/api/laravel";

vi.mock("@/shared/api/laravel", () => ({ laravel: vi.fn() }));

const scope = { store: "default", branch: "main", currency: "USD" };
const usd = { code: "USD", rate: "1.00000000", decimal_places: 2 };
const syp = { code: "SYP", rate: "12000.00000000", decimal_places: 0 };

describe("storefront search", () => {
  beforeEach(() => vi.resetAllMocks());

  it("uses grouped variant filters and a unique tie breaker before pagination", () => {
    const { state } = parseSearch({ q: "  شحن USB  ", category: "1,2,1,bad", in_stock: "1", sort: "-price", page: "3" });
    expect(Object.fromEntries(variantQuery(state))).toEqual({
      "filter[search]": "شحن USB", "filter[category_id]": "1,2", in_stock: "1", has_inventory: "1",
      sort: "-price,id", group_by_product: "1", page: "3",
    });
    const href = resultsHref(scope, state, clearFacets);
    const url = new URL(href, "https://example.test");
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: "شحن USB", sort: "-price", branch: "main", currency: "USD" });
  });

  it("discards malformed input and reversed ranges", () => {
    const { state, invalid } = parseSearch({ q: ["one"], sort: "name", price_min: "42", price_max: "2", page: "-4" }, usd);
    expect(invalid).toBe(true);
    expect(state).toMatchObject({ q: "", page: 1, price_min: "", price_max: "", sort: "-id" });
    expect(validRange("-1", "12", 2)).toBe(false);
    expect(validRange("1.9", "2", 0)).toBe(false);
  });

  it("inverts rounded displayed currency bounds to inclusive USD cents", () => {
    const params = (price_min: string, price_max: string, unit = syp) => {
      const { state } = parseSearch({ price_min, price_max }, unit);
      const query = variantQuery(state, unit);
      return [query.get("filter[price_min]"), query.get("filter[price_max]")];
    };
    expect(params("0", "39.9", usd)).toEqual(["0.00", "39.90"]);
    expect(params("١٥٠٠٠٠", "478800")).toEqual(["12.50", "39.90"]);
    expect(params("150001", "478799")).toEqual(["12.51", "39.89"]);
    expect(params("1", "1", { ...syp, rate: "1" })).toEqual(["0.50", "1.49"]);
  });

  it("never scans products or brand directories for ordinary catalog queries", async () => {
    vi.mocked(laravel).mockResolvedValueOnce({ data: [], meta: { total: 0 } });
    await results(scope, parseSearch({ q: "headphones" }).state, usd);
    expect(laravel).toHaveBeenCalledTimes(1);
    expect(laravel).toHaveBeenCalledWith(expect.stringMatching(/^publicproductVariants\?/), { scope });
  });

  it("pages the selected brands first and merges disjoint groups without skipping ties", async () => {
    const all = Array.from({ length: 105 }, (_, i) => ({ id: i + 1, price: i % 7 }));
    vi.mocked(laravel).mockImplementation(async path => {
      const query = new URLSearchParams(path.split("?")[1]);
      const page = Number(query.get("page"));
      const start = (page - 1) * 10;
      if (path.startsWith("productsPublic?")) {
        expect(query.get("filter[brand_id]")).toBe("1,3");
        return { total: all.length, last_page: 11, data: all.slice(start, start + 10) };
      }
      expect(query.get("in_stock")).toBe("1");
      const ids = query.get("filter[product_id]")!.split(",").map(Number);
      const rows = all.filter(v => ids.includes(v.id)).sort((a, b) => a.price - b.price || a.id - b.id);
      return { data: rows.slice(start, start + 10), meta: {
        total: rows.length, per_page: 10, current_page: page, last_page: Math.ceil(rows.length / 10),
      } };
    });
    const state = parseSearch({ brand: "1,3", sort: "price", in_stock: "1", page: "2" }).state;
    const found = await results(scope, state, usd);
    expect(found.meta).toMatchObject({ total: 105, current_page: 2, last_page: 11 });
    expect(found.data).toEqual(all.toSorted((a, b) => a.price - b.price || a.id - b.id).slice(10, 20));
  });
});
