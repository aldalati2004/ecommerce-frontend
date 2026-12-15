import { customerShopHref } from "@/features/account/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import { latinDigits } from "@/shared/i18n/locale";
import type { SearchParams } from "../catalog";

export type Currency = { code: string; rate: string; decimal_places: number };
export type Facet = { id: number; name: string };
export type Search = {
  q: string; category: string[]; brand: string[]; in_stock: boolean;
  price_min: string; price_max: string; sort: string; page: number;
};

export function isResults(params: SearchParams) {
  return ["q", "brand", "category", "in_stock", "sort", "price_min", "price_max", "page"].some(key => key in params);
}

export function ids(value: string) {
  return [...new Set(value.split(",").filter(id => /^[1-9]\d{0,14}$/.test(id)))];
}

function minor(value: string, places: number) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(places, "0"));
}

export function validRange(low: string, high: string, places: number) {
  const valid = (value: string) => !value || (/^\d{1,14}(?:\.\d+)?$/.test(value)
    && (value.split(".")[1]?.length ?? 0) <= places);
  return valid(low) && valid(high) && (!low || !high || minor(low, places) <= minor(high, places));
}

export function parseSearch(params: SearchParams, currency?: Currency) {
  const get = (key: string) => typeof params[key] === "string" ? params[key].trim() : "";
  const low = latinDigits(get("price_min")).replace("٫", ".");
  const high = latinDigits(get("price_max")).replace("٫", ".");
  const invalid = Boolean((low || high) && (!currency || !validRange(low, high, currency.decimal_places)));
  const state: Search = {
    q: get("q").slice(0, 100), category: ids(get("category")), brand: ids(get("brand")),
    in_stock: get("in_stock") === "1", price_min: invalid ? "" : low, price_max: invalid ? "" : high,
    sort: ["price", "-price"].includes(get("sort")) ? get("sort") : "-id",
    page: /^[1-9]\d{0,6}$/.test(get("page")) ? Number(get("page")) : 1,
  };
  return { state, invalid };
}

export function searchQuery(s: Search) {
  return {
    sort: s.sort, ...(s.q ? { q: s.q } : {}), ...(s.category.length ? { category: s.category.join(",") } : {}),
    ...(s.brand.length ? { brand: s.brand.join(",") } : {}), ...(s.in_stock ? { in_stock: "1" } : {}),
    ...(s.price_min ? { price_min: s.price_min } : {}), ...(s.price_max ? { price_max: s.price_max } : {}),
    ...(s.page > 1 ? { page: String(s.page) } : {}),
  };
}

export function resultsHref(scope: ShopScope, state: Search, changes: Partial<Search>) {
  return customerShopHref(scope, "", searchQuery({ ...state, page: 1, ...changes }));
}

export const clearFacets = { category: [], brand: [], price_min: "", price_max: "", in_stock: false };

export function filterCount(s: Search) {
  return s.category.length + s.brand.length + Number(s.in_stock) + Number(!!(s.price_min || s.price_max));
}

// Laravel filters whole USD cents, then rounds local prices half up.
// A displayed upper endpoint includes all prices below the next half-unit.
function usdBoundary(value: string, currency: Currency, upper: boolean) {
  const places = currency.decimal_places;
  const rate = minor(currency.rate, 8);
  const scale = BigInt("1" + "0".repeat(places));
  const factor = BigInt(2) * scale * rate;
  const boundary = (minor(value, places) * BigInt(2) + BigInt(upper ? 1 : -1)) * BigInt("10000000000");
  const cents = boundary < 0 ? BigInt(0) : (boundary + factor - BigInt(1)) / factor - BigInt(upper ? 1 : 0);
  const digits = cents.toString().padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}

export function variantQuery(s: Search, currency?: Currency) {
  const query = new URLSearchParams({
    group_by_product: "1", has_inventory: "1", sort: s.sort === "-id" ? "-id" : s.sort + ",id", page: String(s.page),
  });
  if (s.q) query.set("filter[search]", s.q);
  if (s.category.length) query.set("filter[category_id]", s.category.join(","));
  if (s.in_stock) query.set("in_stock", "1");
  if (s.price_min && currency) query.set("filter[price_min]", usdBoundary(s.price_min, currency, false));
  if (s.price_max && currency) query.set("filter[price_max]", usdBoundary(s.price_max, currency, true));
  return query;
}
