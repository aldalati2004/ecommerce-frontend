import type { CatalogVariant } from "@/features/catalog/catalog";
import { moneyLabel } from "@/features/checkout/copy";
import { isCheckoutAmount } from "@/features/checkout/decimal";
import type { ShopLocale } from "@/shared/i18n/locale";
import type { PendingItem } from "./session";

const reasons = {
  cartChanged: ["تغيّرت الكمية الموجودة في سلّتك. راجعها قبل إضافة المزيد.", "The quantity in your cart changed. Review it before adding more."],
  expired: ["انتهت مهلة الاختيار أو أُلغي عند تغيير المتجر أو الفرع أو العملة. اختر المنتج من جديد.", "Your selection expired or was cleared by a store, branch or currency change. Choose the product again."],
  replaced: ["استُبدل اختيار هذه الصفحة باختيار أحدث. راجع المنتج قبل إضافته.", "A newer selection replaced this one. Review the product before adding it."],
  changed: ["تغيّر سعر الصنف أو عملته. راجع السعر الحالي قبل الإضافة.", "The price or currency changed. Review the current price before adding this item."],
  stock: ["الكمية المطلوبة لم تعد متاحة في هذا الفرع. راجع المخزون والكمية في سلّتك.", "This quantity is no longer available in this branch. Check stock and the quantity already in your cart."],
  unavailable: ["تعذّر التحقق من الصنف في الفرع المحدّد. ارجع للمتجر واختره مجدداً.", "We couldn't verify this option at the selected branch. Return to the shop and select it again."],
  check: ["تعذّر تأكيد الإضافة. تحقق من سلّتك قبل المحاولة مجدداً.", "We couldn't confirm the addition. Check your cart before trying again."],
};
export type SelectionIssue = keyof typeof reasons;

export function selectionNotice(value: unknown, locale: ShopLocale) {
  if (typeof value !== "string" || !Object.hasOwn(reasons, value)) return;
  const ar = locale === "ar";
  const lead = ar ? "لم يُضَف المنتج. " : "Item not added. ";
  return (value === "check" ? "" : lead) + reasons[value as SelectionIssue][ar ? 0 : 1];
}

export function checkSelection(item: PendingItem, row: CatalogVariant | null): SelectionIssue | undefined {
  if (!row?.product?.is_active || row.id !== item.variantId || row.product.id !== item.productId) return "unavailable";
  const local = row.price_money?.local;
  if (!local || !isCheckoutAmount(String(local.amount)) || !Number.isSafeInteger(row.available_quantity)) return "unavailable";
  if (row.available_quantity < item.quantity) return "stock";
  if (local.currency !== item.currency || moneyLabel(local.amount, local.currency) !== item.unitPrice) return "changed";
}

export function pastedCode(value: string) {
  const code = value.replace(/\s/g, "");
  return /^[A-Za-z0-9_]{12}$/.test(code) ? code : null;
}
