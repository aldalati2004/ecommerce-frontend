import "server-only";
import { laravel, type ShopScope } from "@/shared/api/laravel";

export type CatalogCategory = { id: number; name: string };
type CategoryPage = { data: CatalogCategory[]; last_page: number };

export async function availableCategories(scope: ShopScope) {
  const url = "viewCategoryPublic?has_inventory=1&sort=-created_at";
  const first = await laravel<CategoryPage>(url, { scope });
  const rest = await Promise.all(Array.from({ length: first.last_page - 1 }, (_, index) =>
    laravel<CategoryPage>(url + "&page=" + (index + 2), { scope })));
  return first.data.concat(rest.flatMap((page) => page.data));
}
