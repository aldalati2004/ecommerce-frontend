import { Suspense } from "react";
import Link from "next/link";
import { CatalogImage } from "@/features/catalog/catalog-image";
import { checkoutCopy, moneyLabel, paymentLabel } from "@/features/checkout/copy";
import type { CustomerOrder } from "@/features/checkout/order-types";
import { laravel, productImageUrl, type ShopScope } from "@/shared/api/laravel";
import { displayDate, displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { accountCopy } from "./copy";
import type { OrderSummary } from "./data";
import { AccountIcon } from "./icons";
import { customerShopHref } from "./navigation";
import { AccountRetry } from "./retry";

type CatalogMatch = { id: number; sku: string; product: { image_url: string | null } };

function OrderPlaceholder() { return <span className="account-order-photo"><AccountIcon name="orders" /></span>; }

async function OrderThumbnail({ id, scope, token }: { id: number; scope: ShopScope; token: string }) {
  const detail = await laravel<CustomerOrder>("my-orders/" + id, { scope, token }).catch(() => null);
  const item = detail?.sale_order_items[0];
  if (!item?.sku) return <OrderPlaceholder />;
  const query = new URLSearchParams({ "filter[search]": item.sku });
  const results = await laravel<{ data: CatalogMatch[] }>("publicproductVariants?" + query, { scope }).catch(() => null);
  const match = results?.data.find((variant) => item.product_variant_id ? variant.id === item.product_variant_id : variant.sku === item.sku);
  const photo = productImageUrl(match?.product?.image_url ?? null);
  return photo
    ? <span className="account-order-photo"><CatalogImage source={photo} name={item.product_name ?? item.sku} width={110} height={110} /></span>
    : <OrderPlaceholder />;
}

export function RecentOrders({ orders, scope, token, locale }: { orders: OrderSummary[] | null; scope: ShopScope; token: string; locale: ShopLocale }) {
  const copy = accountCopy(locale);
  const labels = checkoutCopy(locale);
  return <section className="customer-account-card account-recent" aria-labelledby="account-recent-title">
    <header className="account-section-header">
      <h2 id="account-recent-title">{copy.recentOrders}</h2>
      <Link className="text-link" href={customerShopHref(scope, "/orders")}>{copy.allOrders}</Link>
    </header>
    {orders === null ? <div className="account-order-empty">
      <p role="alert">{copy.orderError}</p><AccountRetry locale={locale} />
    </div> : orders.length ? <ul className="account-order-list">
      {orders.map((order) => {
        const title = labels.orderTitle(displayQuantity(order.id, locale));
        return <li key={order.id}>
          <Suspense fallback={<OrderPlaceholder />}><OrderThumbnail id={order.id} scope={scope} token={token} /></Suspense>
          <div className="account-order-key">
            <strong>{title}</strong>
            {order.created_at && <time className="muted" dateTime={order.created_at}>{displayDate(order.created_at, locale)}</time>}
          </div>
          <div className="account-order-value">
            <bdi>{latinDigits(moneyLabel(order.total_local ?? order.total, order.total_local == null ? "USD" : order.currency_code))}</bdi>
            <span className="account-order-status" data-status={order.status}>{paymentLabel(order.status, locale)}</span>
          </div>
          <Link className="button secondary account-order-link" href={customerShopHref(scope, "/orders/" + order.id, { from: "account" })}
            aria-label={copy.orderDetails + " · " + title}>{copy.orderDetails}</Link>
        </li>;
      })}
    </ul> : <div className="account-order-empty">
      <OrderPlaceholder /><strong>{copy.noOrders}</strong>
      <Link className="button primary" href={customerShopHref(scope)}>{copy.browse}</Link>
    </div>}
  </section>;
}
