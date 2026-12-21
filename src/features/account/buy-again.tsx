import Link from "next/link";
import { AddItemForm } from "@/features/cart/add-item-form";
import { displayCart } from "@/features/cart/api";
import { remaining } from "@/features/catalog/details/variants";
import { moneyLabel } from "@/features/checkout/copy";
import type { OrderItem } from "@/features/checkout/order-types";
import type { ShopScope } from "@/shared/api/laravel";
import { displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { purchaseDetail, type OrderSummary } from "./data";
import { customerShopHref } from "./navigation";
import { fulfillmentState } from "./order-state";
import { currentVariant, photos, type CurrentVariant } from "./purchase-catalog";
import { ProductThumbnail } from "./product-thumbnail";

export async function BuyAgain({ orders, token, scope, locale }: {
  orders: OrderSummary[]; token: string; scope: ShopScope; locale: ShopLocale;
}) {
  // List responses omit items. Bound detail reads to the three latest purchases.
  const purchases = orders.filter(order => order.status !== "cancelled" &&
    (order.status === "paid" || fulfillmentState(order) === "delivered")).slice(0, 3);
  const details = await Promise.all(purchases.map(order => purchaseDetail(scope, token, order.id)));
  const items = new Map<number, OrderItem>();
  for (const order of details) {
    if (!order || order.status === "cancelled" || order.payment?.status !== "paid") continue;
    for (const item of order.sale_order_items) {
      if (item.product_variant_id && !items.has(item.product_variant_id)) items.set(item.product_variant_id, item);
    }
  }

  const products = new Map<number, CurrentVariant>();
  for (const item of items.values()) {
    const variant = await currentVariant(scope, item);
    if (!variant?.product?.is_active || variant.price_money?.local?.amount == null || !variant.price_money.local.currency ||
      !Number.isInteger(variant.available_quantity) || products.has(variant.product.id)) continue;
    products.set(variant.product.id, variant);
    if (products.size === 3) break;
  }
  const available = [...products.values()];
  if (!available.some(item => item.available_quantity > 0 || (item.product.variant_count ?? 0) > 1)) return null;
  const cart = await displayCart(scope, token).catch(() => null);
  const { catalog } = shopMessages(locale);
  const ar = locale === "ar";
  return <section className="account-buy-again" aria-labelledby="buy-again-title">
    <h2 id="buy-again-title">{ar ? "اشترِ مجدداً" : "Buy again"}</h2>
    <ul className="customer-account-card">
      {available.map(variant => {
        const { product, available_quantity: stock } = variant;
        const line = cart?.items.find(entry => entry.variant?.id === variant.id);
        const { amount, currency } = variant.price_money.local;
        const href = customerShopHref(scope, "/products/" + product.id, { variant: String(variant.id) });
        return <li key={product.id}>
          <ProductThumbnail sources={photos(variant)} />
          <div>
            <Link href={href}><bdi>{latinDigits(product.name)}</bdi></Link>
            <small data-available={stock > 0}>{stock > 0 ? catalog.available(displayQuantity(stock, locale)) : catalog.outOfStock}</small>
          </div>
          <strong><bdi dir="ltr">{moneyLabel(variant.price_money.local.amount, variant.price_money.local.currency)}</bdi></strong>
          {product.variant_count !== 1 ? <Link className="button secondary" href={href}>{ar ? "اختر الخيارات" : "Choose options"}</Link>
            : stock > 0 ? <AddItemForm item={{ ...scope, productId: product.id, variantId: variant.id, amount: String(amount), currency, inCart: line?.quantity ?? 0 }}
              available={cart ? remaining(stock, line) : null} locale={locale} quantityPicker={false} />
              : <button className="button secondary" disabled>{catalog.outOfStock}</button>}
        </li>;
      })}
    </ul>
  </section>;
}
