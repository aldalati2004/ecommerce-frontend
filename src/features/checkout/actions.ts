"use server";

import { expireSession } from "@/features/auth/session-expired";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { customerCookie } from "@/features/auth/session";
import { isSlug, shopHref } from "@/features/store-context/navigation";
import { laravel, LaravelError, type ShopScope } from "@/shared/api/laravel";
import { isRecord } from "@/shared/api/http-error";
import { isCheckoutAmount } from "./decimal";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { checkoutCopy } from "./copy";
import { checkoutPaymentCode, type CheckoutState, type CurrencyOption, type PaymentMethod, type Quote } from "./types";

async function customerToken(scope: ShopScope) {
  if (!isSlug(scope.store) || !isSlug(scope.branch)) notFound();
  const token = (await cookies()).get(customerCookie)?.value;
  if (!token) redirect("/login");
  return token;
}

function readText(form: FormData, key: string) {
  const field = form.get(key);
  return typeof field === "string" ? field.trim() : "";
}

async function handleAuth(error: unknown) {
  if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie);
}

export async function saveCheckoutAddress(scope: ShopScope, _: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const token = await customerToken(scope);
  const copy = checkoutCopy(await getShopLocale());
  const body = {
    address_line: readText(form, "address_line"),
    city: readText(form, "city"),
    country: readText(form, "country"),
    postal_code: readText(form, "postal_code"),
  };
  if (Object.values(body).some((field) => !field || field.length > 255)) return { error: copy.fillAddress };
  try {
    await laravel("addressuser", { scope, token, body });
  } catch (error) {
    await handleAuth(error);
    return { error: copy.addressError };
  }
  const selection = new URLSearchParams();
  for (const key of ["shipping", "payment"]) {
    const item = readText(form, key);
    if (/^[1-9]\d{0,14}$/.test(item)) selection.set(key, item);
  }
  const currency = readText(form, "currency");
  if (currency === "SYP" || currency === "USD") selection.set("currency", currency);
  redirect(shopHref(scope.store, scope.branch, "/checkout", selection));
}

export async function checkoutAction(scope: ShopScope, previous: CheckoutState, form: FormData): Promise<CheckoutState> {
  const token = await customerToken(scope);
  const locale = await getShopLocale();
  const copy = checkoutCopy(locale);
  const limited = (error: unknown) => error instanceof LaravelError && error.status === 429
    ? { error: locale === "ar" ? "انتظر قبل المحاولة مجدداً." : "Wait before trying again.", retryAt: error.retryAt } : null;
  const addressId = Number(readText(form, "address_id"));
  const shippingId = Number(readText(form, "shipping_method_id"));
  const paymentId = Number(readText(form, "payment_method_id"));
  const currency = readText(form, "currency");
  const intent = readText(form, "intent");
  if ([addressId, shippingId, paymentId].some((id) => !Number.isSafeInteger(id) || id < 1)) {
    return { error: copy.optionsError };
  }
  if ((currency !== "USD" && currency !== "SYP") || (intent !== "review" && intent !== "place")) {
    return { error: copy.paymentError };
  }

  let method: PaymentMethod;
  try {
    method = await laravel<PaymentMethod>("paymeth/" + paymentId, { scope, token });
  } catch (error) {
    await handleAuth(error);
    return limited(error) ?? { error: copy.paymentError };
  }
  const code = checkoutPaymentCode(method);
  if (!code || (code === "cash" && currency !== "USD")) return { error: copy.paymentError };
  const options = { scope, token, currency };

  if (intent === "review") {
    try {
      const [quote, supported] = await Promise.all([
        laravel<Quote>("checkout/quote?shipping_method_id=" + shippingId, {
          ...options, validate: (value) => isRecord(value) && isCheckoutAmount(value.total) && isCheckoutAmount(value.shipping),
        }),
        code === "sham_cash"
          ? laravel<{ data: CurrencyOption[] }>("sham-cash/currencies", options)
          : undefined,
      ]);
      if (quote.currency_code !== currency || (supported && !supported.data.some((item) => item.code === currency))) {
        return { error: copy.paymentError };
      }
      return { reviewed: { quote, addressId, shippingId, paymentId, currency } };
    } catch (error) {
      await handleAuth(error);
      return limited(error) ?? { error: copy.quoteError };
    }
  }

  const reviewed = previous.reviewed;
  if (previous.outcomeUnknown || !reviewed || reviewed.addressId !== addressId || reviewed.shippingId !== shippingId
    || reviewed.paymentId !== paymentId || reviewed.currency !== currency
    || reviewed.quote?.currency_code !== currency || !isCheckoutAmount(reviewed.quote.total)) {
    return { error: copy.totalChanged };
  }
  let orderId: number;
  try {
    const result = await laravel<{ order: { id: number } }>("saleOrder", {
      ...options,
      validate: (value) => isRecord(value) && isRecord(value.order) && Number.isSafeInteger(value.order.id) && Number(value.order.id) > 0,
      body: {
        address_id: addressId,
        shipping_method_id: shippingId,
        payment_method_id: paymentId,
        expected_total: reviewed.quote.total,
        expected_currency: reviewed.quote.currency_code,
      },
    });
    orderId = result.order.id;
  } catch (error) {
    await handleAuth(error);
    if (error instanceof LaravelError && error.status === 422) {
      const fields = error.payload.errors ?? {};
      if (fields.expected_total || fields.expected_currency) return { error: copy.totalChanged };
      if (fields.currency_code || fields.payment_method_id) return { error: copy.paymentError };
      if (fields.cart || fields.items) return { error: copy.stockError };
      if (fields.address_id || fields.shipping_method_id) return { error: copy.optionsError };
    }
    return limited(error) ?? { error: copy.checkoutError, outcomeUnknown: error instanceof LaravelError && (error.status === 0 || error.status >= 500) };
  }
  redirect(shopHref(scope.store, scope.branch, "/orders/" + orderId, new URLSearchParams({ currency })));
}

export async function sendTransferReference(scope: ShopScope, orderId: number, _: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const token = await customerToken(scope);
  if (!Number.isSafeInteger(orderId) || orderId < 1) notFound();
  const copy = checkoutCopy(await getShopLocale());
  const reference = readText(form, "transfer_reference");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(reference)) return { error: copy.referenceFormat };
  try {
    await laravel("my-orders/" + orderId + "/sham-cash/reference", {
      scope, token, body: { transfer_reference: reference },
    });
  } catch (error) {
    await handleAuth(error);
    if (error instanceof LaravelError && error.status === 404) notFound();
    return { error: copy.referenceError };
  }
  redirect(shopHref(scope.store, scope.branch, "/orders/" + orderId));
}
