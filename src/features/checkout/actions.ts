"use server";

import { expireSession } from "@/features/auth/session-expired";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { saveAddress, type AccountState } from "@/features/account/actions";
import { getCart, type Cart } from "@/features/cart/api";
import { canProceed, cartSnapshot, lineSnapshot, matchesCartToken } from "@/features/cart/state";
import { customerCookie } from "@/features/auth/session";
import { isSlug, shopHref } from "@/features/store-context/navigation";
import { laravel, LaravelError, productImageUrl, type ShopScope } from "@/shared/api/laravel";
import { isRecord } from "@/shared/api/http-error";
import type { CustomerOrder, ShamCashState } from "./order-types";
import { paymentRevision, referenceAllowed } from "./payment-state";
import { customerShopHref } from "@/features/account/navigation";
import { missingCashAmount } from "./order-eligibility";
import { isCheckoutAmount, isPositiveCheckoutTotal } from "./decimal";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { checkoutCopy } from "./copy";
import { checkoutPaymentCode, matchesReviewedAddress, type Address, type CheckoutState, type CurrencyOption, type PaymentMethod, type Quote } from "./types";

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

export async function saveCheckoutAddress(scope: ShopScope, id: number | null, previous: AccountState, form: FormData) {
  const result = await saveAddress(scope, id, previous, form);
  if (!result.saved) return result;
  const selection = new URLSearchParams({ saved: "1" });
  if (id) selection.set("address", String(id));
  for (const key of ["shipping", "payment"]) {
    const item = readText(form, key);
    if (/^[1-9]\d{0,14}$/.test(item)) selection.set(key, item);
  }
  const currency = readText(form, "currency");
  if (currency === "SYP" || currency === "USD") selection.set("currency", currency);
  redirect(shopHref(scope.store, scope.branch, "/checkout", selection));
}

function checkoutLines(cart: Cart) {
  const items = cart.items.map(item => ({
    ...item, product: item.product && { ...item.product, image_url: productImageUrl(item.product.image_url) },
  }));
  return { items, quantity: cart.total_quantity };
}

export async function checkoutAction(scope: ShopScope, displayed: Address | undefined,
  visible: { lines: string; currency?: string; quantity: number }, previous: CheckoutState, form: FormData): Promise<CheckoutState> {
  const token = await customerToken(scope);
  const locale = await getShopLocale();
  const copy = checkoutCopy(locale);
  const limited = (error: unknown) => error instanceof LaravelError && error.status === 429
    ? { error: locale === "ar" ? "انتظر قبل المحاولة مجدداً." : "Wait before trying again.", retryAt: error.retryAt } : null;
  async function addressChanged(): Promise<CheckoutState> {
    try {
      const result = await laravel<{ address: Address[] }>("addressuser", { scope, token });
      return { error: copy.addressChanged, refreshedAddresses: result.address.toSorted((a, b) => b.id - a.id) };
    } catch (error) {
      await handleAuth(error);
      return { error: copy.addressChanged + " " + copy.loadError };
    }
  }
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
  async function cartChanged(current?: Cart): Promise<CheckoutState> {
    try {
      const latest = current ?? await getCart({ ...scope, currency: options.currency }, token);
      // The header count is rendered by the checkout page, outside this form.
      if (visible.quantity !== latest.total_quantity) refresh();
      const changedTotal = previous.reviewed?.currency === latest.currency
        && previous.reviewed.subtotal !== latest.summary.total.amount;
      const error = !canProceed(latest) ? copy.stockError : changedTotal ? copy.totalChanged : copy.cartChanged;
      return { error, refreshedCart: checkoutLines(latest) };
    } catch (error) {
      await handleAuth(error);
      return limited(error) ?? { error: copy.cartChanged + " " + copy.loadError };
    }
  }
  // Quote and line amounts must use the same currency. Never convert a cart in the browser.
  let cart;
  try {
    cart = await getCart({ ...scope, currency }, token);
  } catch (error) {
    await handleAuth(error);
    return limited(error) ?? { error: copy.loadError };
  }
  if (!canProceed(cart)) return cartChanged(cart);
  if (cart.currency !== currency) return { error: copy.paymentError };
  if (!cart.cart_token) return { error: copy.quoteError };
  if (visible.lines !== lineSnapshot(cart.items, visible.currency === currency)) return cartChanged(cart);
  const snapshot = cartSnapshot(cart);

  if (intent === "review") {
    try {
      const [quote, supported] = await Promise.all([
        laravel<Quote>("checkout/quote?shipping_method_id=" + shippingId + "&address_id=" + addressId, {
          ...options, validate: (value) => isRecord(value) && typeof value.total === "string"
            && isCheckoutAmount(value.total.replace(/^-/, "")) && isCheckoutAmount(value.shipping),
        }),
        code === "sham_cash"
          ? laravel<{ data: CurrencyOption[] }>("sham-cash/currencies", options)
          : undefined,
      ]);
      if (!isPositiveCheckoutTotal(quote.total)) return { error: copy.nonPositiveTotal };
      if (!quote.reviewed_address || !quote.address_token) return { error: copy.quoteError };
      if (!matchesReviewedAddress(quote, displayed, addressId)) return addressChanged();
      if (!matchesCartToken(cart, quote.cart_token)) return cartChanged();
      if (quote.currency_code !== currency || (supported && !supported.data.some((item) => item.code === currency))) {
        return { error: copy.paymentError };
      }
      return { reviewed: { quote, addressId, shippingId, paymentId, currency, snapshot,
        subtotal: cart.summary.total.amount, ...checkoutLines(cart) } };
    } catch (error) {
      await handleAuth(error);
      if (error instanceof LaravelError && error.status === 422 && error.payload.errors?.total) return { error: copy.nonPositiveTotal };
      if (error instanceof LaravelError && error.status === 422 && error.payload.errors?.address_id) return addressChanged();
      if (error instanceof LaravelError && error.status === 422 && error.payload.errors?.cart) return cartChanged();
      return limited(error) ?? { error: copy.quoteError };
    }
  }

  const reviewed = previous.reviewed;
  if (reviewed && (reviewed.addressId !== addressId || !matchesReviewedAddress(reviewed.quote, displayed, addressId))) {
    return addressChanged();
  }
  if (reviewed && (reviewed.snapshot !== snapshot || !matchesCartToken(cart, reviewed.quote.cart_token))) {
    return cartChanged(cart);
  }
  if (reviewed && !isPositiveCheckoutTotal(reviewed.quote.total)) return { error: copy.nonPositiveTotal };
  if (previous.outcomeUnknown || !reviewed || reviewed.shippingId !== shippingId
    || reviewed.paymentId !== paymentId || reviewed.currency !== currency
    || reviewed.quote?.currency_code !== currency) {
    return { error: copy.totalChanged };
  }
  let orderId: number;
  try {
    const result = await laravel<{ order: { id: number } }>("saleOrder", {
      ...options,
      validate: (value) => isRecord(value) && isRecord(value.order) && Number.isSafeInteger(value.order.id) && Number(value.order.id) > 0,
      body: {
        address_id: addressId,
        expected_address_token: reviewed.quote.address_token,
        expected_cart_token: reviewed.quote.cart_token,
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
      if (fields.total) return { error: copy.nonPositiveTotal };
      if (fields.address_id || fields.expected_address_token) return addressChanged();
      if (fields.expected_cart_token || fields.cart || fields.items) return cartChanged();
      if (fields.expected_total || fields.expected_currency) return { error: copy.totalChanged };
      if (fields.currency_code || fields.payment_method_id) return { error: copy.paymentError };
      if (fields.shipping_method_id) return { error: copy.optionsError };
    }
    return limited(error) ?? { error: copy.checkoutError, outcomeUnknown: error instanceof LaravelError && (error.status === 0 || error.status >= 500) };
  }
  redirect(shopHref(scope.store, scope.branch, "/orders/" + orderId, new URLSearchParams({ currency })));
}

export async function readPaymentRevision(scope: ShopScope, orderId: number, sham: boolean) {
  const token = await customerToken(scope);
  if (!Number.isSafeInteger(orderId) || orderId < 1) notFound();
  const path = "my-orders/" + orderId;
  try {
    return sham
      ? paymentRevision(null, await laravel<ShamCashState>(path + "/sham-cash", { scope, token }))
      : paymentRevision(await laravel<CustomerOrder>(path, { scope, token }), null);
  } catch (error) {
    await handleAuth(error);
    return null;
  }
}

export type ReferenceResult = { error?: string; uncertain?: boolean; retryAt?: number; conflict?: boolean; saved?: boolean };

export async function sendTransferReference(scope: ShopScope, orderId: number, previousReference: string | null,
  form: FormData): Promise<ReferenceResult> {
  const token = await customerToken(scope);
  if (!Number.isSafeInteger(orderId) || orderId < 1) notFound();
  const locale = await getShopLocale();
  const ar = locale === "ar";
  const copy = checkoutCopy(locale);
  const value = readText(form, "transfer_reference");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(value)) return { error: copy.referenceFormat };
  const reference = value.toUpperCase();
  const path = "my-orders/" + orderId + "/sham-cash";
  try {
    if (previousReference === reference) {
      const current = await laravel<ShamCashState>(path, { scope, token });
      if (current.transfer_reference !== previousReference || !referenceAllowed(current)) return { conflict: true };
      return { error: ar ? "أرسلت رقم الحوالة هذا من قبل." : "This reference has already been submitted." };
    }
    // Laravel compares this exact baseline under both locks, including null on first submission.
    await laravel(path + "/reference", { scope, token, body: {
      transfer_reference: reference, expected_transfer_reference: previousReference,
    } });
  } catch (error) {
    await handleAuth(error);
    if (error instanceof LaravelError) {
      if (error.status === 404) notFound();
      if (error.status === 409) return { conflict: true };
      if (error.status === 429) return { error: ar ? "انتظر قبل المحاولة مجدداً." : "Wait before retrying.", retryAt: error.retryAt };
      if (error.status === 422) {
        const message = error.payload.errors?.transfer_reference?.[0];
        if (message?.includes("already linked")) return {
          error: ar ? "رقم الحوالة مرتبط بطلب آخر." : "This reference belongs to another order.",
        };
        return { error: copy.referenceError };
      }
    }
    return { uncertain: true, error: ar ? "تعذّر تأكيد الإرسال. أعد تحميل الصفحة للتحقق من الحالة قبل المحاولة مجدداً."
      : "Submission could not be confirmed. Reload to check the status before retrying." };
  }
  return { saved: true };
}

export async function chooseCashForOrder(scope: ShopScope, orderId: number, methodId: number, expected: string,
  _: AccountState, form: FormData): Promise<AccountState> {
  if (form.get("confirm") !== "yes") return {};
  if (![orderId, methodId].every(id => Number.isSafeInteger(id) && id > 0)) notFound();
  const token = await customerToken(scope);
  const ar = (await getShopLocale()) === "ar";
  const options = { token, scope };
  try {
    const [order, method] = await Promise.all([
      laravel<CustomerOrder>("my-orders/" + orderId, options),
      laravel<PaymentMethod>("paymeth/" + methodId, options),
    ]);
    const amount = missingCashAmount(order);
    if (amount && amount === expected && checkoutPaymentCode(method) === "cash") {
      // Laravel records a pending payment at the saved order amount. It does not collect it.
      await laravel("paymentuser", { ...options, body: { sale_order_id: order.id, payment_method_id: method.id, amount } });
    }
  } catch (error) {
    await handleAuth(error);
    return { error: ar ? "تعذّر تأكيد اختيار النقد. أعد تحميل الطلب للتحقق من حالته."
      : "Cash selection could not be confirmed. Reload the order to check its status." };
  }
  redirect(customerShopHref(scope, "/orders/" + orderId));
}
