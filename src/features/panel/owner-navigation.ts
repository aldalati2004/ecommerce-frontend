import "server-only";
import { ownerPath } from "@/features/auth/session";
import type { ShopLocale } from "@/shared/i18n/locale";
import { areaPaths, type Module, type Scope } from "./operations-model";
import { productDetailUnits } from "./operations-registry";
import { panelTranslator } from "./panel-language";

export type OwnerDestination = {
  href: string; title: string; group: string; keywords: string; icon: string;
};

export function ownerDestinations(
  entries: [string, Module][],
  locale: ShopLocale,
  scope: Partial<Scope> = {},
  onDirectory = false,
  area: "owner" | "manager" = "owner",
): OwnerDestination[] {
  const t = panelTranslator(locale);
  const other = panelTranslator(locale === "ar" ? "en" : "ar");
  const groupIcons: Record<string, string> = {
    "الطلبات والتحصيل": "orders",
    "الكتالوج والمخزون": "inventory",
    "الحسابات والفروع": "team",
    "الإعدادات": "settings",
  };
  const synonyms: Record<string, string> = {
    categories: "الفئات اقسام تصنيف category taxonomy",
    products: "بضاعة سلعة المواصفات قيم المواصفات items merchandise specifications variant attributes",
    orders: "شراء توصيل مرتجع sale fulfillment returns",
    payments: "تحصيل قبض حوالة payment collection transaction",
    methods: "باركود QR sham cash",
    inventory: "كميات مستودع stock warehouse quantities",
    users: "حساب مستخدم account customer",
  };
  const entry = (href: string, title: string, group: string, icon: string, keywords = "") => ({
    href, title: t(title), group: t(group), keywords: [other(title), other(group), keywords].join(" "), icon,
  });
  const featured = ["orders", "products", "categories", "payments", "inventory", "invoices", "users"];
  const first = featured.flatMap((key) => entries.filter(([id]) => id === key));
  const remainder = entries.filter(([key]) => !featured.includes(key) && !productDetailUnits.has(key));
  const directory = area === "owner" ? entry(ownerPath, "المتاجر والفروع", "المنصة", "store") : entry("/panel", "نظرة عامة", "إدارة المتجر", "store");
  const create = entry(ownerPath + "?view=create#store-management", "إضافة متجر", "المنصة", "plus");
  const operations = [...first, ...remainder].map(([key, { title, group }]) => {
    const params = new URLSearchParams({ unit: key });
    if (scope.store) params.set("store", scope.store);
    if (scope.branch) params.set("branch", scope.branch);
    return entry(areaPaths[area] + "?" + params, title, group, groupIcons[group] ?? "overview", synonyms[key]);
  });

  return area === "manager" ? [directory, ...operations] : onDirectory ? [create, ...operations, directory] : [directory, ...operations, create];
}
