import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { shopReturn } from "@/features/store-context/navigation";
import { sessionCookieOptions, sessionPolicy, type SessionCookie } from "./session";

function signature(token: string, name: SessionCookie, expiry: string, destination: string) {
  return createHmac("sha256", token).update(JSON.stringify(["session-expired", name, expiry, destination])).digest("hex");
}

export function sessionLogin(destination?: string, expired = false) {
  const params = new URLSearchParams();
  const safe = shopReturn(destination);
  if (safe) params.set("continue", safe);
  if (expired) params.set("expired", "1");
  return "/login" + (params.size ? "?" + params : "");
}

// Bind cleanup to the cookie that was rejected, even if another tab signs in before navigation.
export function expiredSessionPath(token: string, name: SessionCookie, destination?: string) {
  const expiry = String(Date.now() + 60_000);
  const next = shopReturn(destination) ?? "";
  const params = new URLSearchParams({ expiry, next, proof: signature(token, name, expiry, next) });
  return sessionPolicy[name].cleanup + "?" + params;
}

export async function expireSession(name: SessionCookie, destination?: string): Promise<never> {
  const token = (await cookies()).get(name)?.value;
  if (!token) redirect(sessionLogin(destination));
  redirect(expiredSessionPath(token, name, destination));
}

export function clearExpiredSession(name: SessionCookie) {
  return async (request: Request) => {
    const { searchParams } = new URL(request.url);
    const token = (await cookies()).get(name)?.value;
    const expiry = searchParams.get("expiry") ?? "";
    const next = shopReturn(searchParams.get("next")) ?? "";
    const proof = searchParams.get("proof") ?? "";
    const verified = token && /^\d{13}$/.test(expiry) && Number(expiry) >= Date.now()
      && /^[a-f0-9]{64}$/.test(proof)
      && timingSafeEqual(Buffer.from(proof, "hex"), Buffer.from(signature(token, name, expiry, next), "hex"));
    const response = new NextResponse(null, {
      status: 303,
      headers: { Location: sessionLogin(next, !!verified), "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
    });
    if (verified) response.cookies.set(name, "", sessionCookieOptions(name, true));
    return response;
  };
}
