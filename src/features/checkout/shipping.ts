import "server-only";
import { laravel, type ShopScope } from "@/shared/api/laravel";
import type { ShippingMethod } from "./types";

type ShippingPage = { data: ShippingMethod[]; last_page: number };

export async function shippingOptions(scope: ShopScope) {
  const path = "shippingmethodpublic?sort=name";
  const first = await laravel<ShippingPage>(path, { scope });
  const rest = await Promise.all(Array.from({ length: first.last_page - 1 }, (_, index) =>
    laravel<ShippingPage>(path + "&page=" + (index + 2), { scope })));
  return first.data.concat(rest.flatMap((page) => page.data));
}
