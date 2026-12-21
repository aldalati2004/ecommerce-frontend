import { cookies } from "next/headers";
import { customerShopHref } from "@/features/account/navigation";
import { customerCookie } from "@/features/auth/session";
import { expiredSessionPath } from "@/features/auth/session-expired";
import type { ShamCashState } from "@/features/checkout/order-types";
import { referenceAllowed } from "@/features/checkout/payment-state";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import { laravelResponse } from "@/shared/api/laravel";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

// Recovery reads must work independently of the outstanding Next server action.
export async function GET(request: Request, context: RouteContext<"/shop/[storeSlug]/orders/[orderId]/reference-status">) {
  const { storeSlug, orderId } = await context.params;
  const query = new URL(request.url).searchParams;
  const branch = query.get("branch");
  if (!isSlug(storeSlug) || !branch || !isSlug(branch) || !/^[1-9]\d{0,14}$/.test(orderId)) {
    return new Response(null, { status: 404, headers });
  }
  const token = (await cookies()).get(customerCookie)?.value;
  if (!token) return new Response(null, { status: 401, headers });
  try {
    const scope = { store: storeSlug, branch, currency: displayCurrencyCode(query.get("currency")) };
    const upstream = await laravelResponse("my-orders/" + orderId + "/sham-cash", { scope, token });
    if (!upstream.ok) {
      const safeHeaders = new Headers(headers);
      if (upstream.status === 401) {
        const next = customerShopHref(scope, "/orders/" + orderId);
        safeHeaders.set("Location", expiredSessionPath(token, customerCookie, next));
      }
      const delay = upstream.headers.get("Retry-After");
      if (upstream.status === 429 && delay) safeHeaders.set("Retry-After", delay);
      return new Response(null, { status: upstream.status, headers: safeHeaders });
    }
    const state: ShamCashState = await upstream.json();
    const reference = state.transfer_reference;
    if (state.order_id !== Number(orderId) || !state.verification_status || !state.order_status ||
        (reference !== null && typeof reference !== "string")) {
      return new Response(null, { status: 502, headers });
    }
    return Response.json({ reference, editable: referenceAllowed(state) }, { headers });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
