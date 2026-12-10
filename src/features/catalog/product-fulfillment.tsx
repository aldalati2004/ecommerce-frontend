import { checkoutCopy, shippingEstimate, shippingLabel } from "@/features/checkout/copy";
import { shippingOptions } from "@/features/checkout/shipping";
import { checkoutPaymentCode, type PaymentMethod } from "@/features/checkout/types";
import { laravel, type ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";

type StorefrontMethod = PaymentMethod & { supported_currencies: string[] | null };

export async function ProductFulfillment({ scope, locale }: { scope: ShopScope; locale: ShopLocale }) {
  const copy = checkoutCopy(locale);
  const [shipping, payments] = await Promise.allSettled([
    shippingOptions(scope),
    laravel<StorefrontMethod[]>("storefront/payment-methods", { scope }),
  ]);
  const methods = payments.status === "fulfilled" ? payments.value.filter((method) => checkoutPaymentCode(method) !== null) : [];

  return <section className="product-fulfillment">
    <div>
      <h2>{copy.shippingOptions}</h2>
      {shipping.status === "fulfilled" && shipping.value.length ? <ul>
        {shipping.value.map((method) => <li key={method.id}>
          <bdi>{shippingLabel(method, locale)}</bdi>
          <span className="muted">{shippingEstimate(method, locale)}</span>
        </li>)}
      </ul> : <p className="muted">{shipping.status === "rejected" ? copy.loadError : copy.noShipping}</p>}
    </div>
    <div>
      <h2>{copy.paymentOptions}</h2>
      {methods.length ? <ul>
        {methods.map((method) => <li key={method.id}>
          <span>{checkoutPaymentCode(method) === "sham_cash" ? copy.sham : copy.cash}</span>
          {method.supported_currencies?.length ? <bdi className="muted" dir="ltr">{method.supported_currencies.join(" · ")}</bdi> : null}
        </li>)}
      </ul> : <p className="muted">{payments.status === "rejected" ? copy.loadError : copy.noPayments}</p>}
    </div>
  </section>;
}
