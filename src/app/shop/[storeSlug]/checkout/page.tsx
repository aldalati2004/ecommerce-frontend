import { expireSession } from "@/features/auth/session-expired";
import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { customerCookie } from "@/features/auth/session";
import { getCart } from "@/features/cart/api";
import type { SearchParams } from "@/features/catalog/catalog";
import { checkoutCopy } from "@/features/checkout/copy";
import { CheckoutForm } from "@/features/checkout/checkout-form";
import { shippingOptions } from "@/features/checkout/shipping";
import { checkoutPaymentCode, type Address, type CurrencyOption, type PaymentMethod } from "@/features/checkout/types";
import { isSlug, shopHref } from "@/features/store-context/navigation";
import { laravel, LaravelError, type ShopScope } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { ShopHeader } from "@/shared/layout/shop-header";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<SearchParams> };

async function checkoutData(scope: ShopScope, token: string) {
  const options = { scope, token };
  const cart = await getCart(scope, token);
  if (!cart.items.length) return { cart, addresses: [], shipping: [], methods: [], currencies: [] };

  const [addressResult, shipping, available] = await Promise.all([
    laravel<{ address: Address[] }>("addressuser", options),
    shippingOptions(scope),
    laravel<PaymentMethod[]>("paymeth", options),
  ]);
  const addresses = addressResult.address.toSorted((a, b) => b.id - a.id);
  const methods = available.filter((item) => checkoutPaymentCode(item) !== null);
  const currencyResult = methods.some((item) => item.code === "sham_cash")
    ? await laravel<{ data: CurrencyOption[] }>("sham-cash/currencies", options)
    : { data: [] };
  const currencies = currencyResult.data.filter((item) => item.code === "USD" || item.code === "SYP");
  return { cart, addresses, shipping, methods, currencies };
}

async function CheckoutContent({ params, searchParams }: Props) {
  const [{ storeSlug }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const token = jar.get(customerCookie)?.value;
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch)) notFound();
  if (!token) redirect("/login?" + new URLSearchParams({ continue: shopHref(storeSlug, branch, "/checkout") }));
  const scope = { store: storeSlug, branch };
  const copy = checkoutCopy(locale);

  let data: Awaited<ReturnType<typeof checkoutData>> | undefined;
  try {
    data = await checkoutData(scope, token);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie);
    if (error instanceof LaravelError && error.status === 404) notFound();
  }
  const known = (values: { id: number }[], candidate: unknown) =>
    values.find(({ id }) => String(id) === candidate)?.id ?? values[0]?.id ?? 0;

  return (
    <>
      <ShopHeader scope={scope} signedIn locale={locale} cartQuantity={data?.cart.total_quantity} />
      <main className="shell checkout-page">
        <Link className="text-link" href={shopHref(scope.store, scope.branch, "/cart")}>{copy.back}</Link>
        <h1>{copy.title}</h1>
        {!data ? <p className="empty" role="alert">{copy.loadError}</p> : !data.cart.items.length ? (
          <p className="empty">{copy.empty}</p>
        ) : (
          <CheckoutForm key={data.addresses[0]?.id ?? "no-address"} scope={scope} locale={locale}
            addresses={data.addresses} shipping={data.shipping} methods={data.methods}
            currencies={data.currencies} itemCount={data.cart.total_quantity}
            selection={{ addressId: known(data.addresses, query.address), shippingId: known(data.shipping, query.shipping),
              paymentId: known(data.methods, query.payment), currency: data.currencies.find(({ code }) => code === query.currency)?.code ??
                data.currencies.find(({ code }) => code === "USD")?.code ?? data.currencies[0]?.code ?? "USD" }} />
        )}
      </main>
    </>
  );
}

export default function CheckoutPage(props: Props) {
  return <Suspense fallback={<ShopLoading />}><CheckoutContent {...props} /></Suspense>;
}
