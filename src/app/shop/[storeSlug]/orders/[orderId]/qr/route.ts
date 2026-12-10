import { cookies } from "next/headers";
import { customerCookie } from "@/features/auth/session";
import { isSlug } from "@/features/store-context/navigation";
import { laravelResponse } from "@/shared/api/laravel";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request, context: RouteContext<"/shop/[storeSlug]/orders/[orderId]/qr">) {
  const { storeSlug, orderId } = await context.params;
  const branch = new URL(request.url).searchParams.get("branch") ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch) || !/^[1-9]\d{0,14}$/.test(orderId)) {
    return new Response(null, { status: 404, headers });
  }
  const token = (await cookies()).get(customerCookie)?.value;
  if (!token) return new Response(null, { status: 401, headers });

  try {
    const response = await laravelResponse("my-orders/" + orderId + "/sham-cash/qr", {
      scope: { store: storeSlug, branch }, token,
    });
    if (!response.ok) return new Response(null, { status: response.status, headers });
    const type = response.headers.get("Content-Type")?.split(";")[0];
    if (!type || !["image/png", "image/jpeg", "image/webp"].includes(type)) {
      return new Response(null, { status: 502, headers });
    }
    return new Response(response.body, { headers: { ...headers, "Content-Type": type } });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
