import "server-only";
import { cookies } from "next/headers";
import { isSlug } from "@/features/store-context/navigation";
import type { ShopScope } from "@/shared/api/laravel";

export const customerCookie = "shop_customer";
export const pendingItemCookie = "shop_pending_item";
export const verificationEmailCookie = "shop_verification_email";
export const passwordResetEmailCookie = "shop_password_reset_email";
export const managerCookie = "store_manager_session";
export const ownerCookie = "store_owner_session";
export const staffCookie = "store_branch_session";
export const ownerPath = "/panel/owner";
export const staffPath = "/panel/staff";

export const sessionPolicy = {
  [customerCookie]: { path: "/", maxAge: 24 * 60 * 60, cleanup: "/shop/session-expired" },
  [managerCookie]: { path: "/panel", maxAge: 12 * 60 * 60, cleanup: "/panel/session-expired" },
  [ownerCookie]: { path: ownerPath, maxAge: 12 * 60 * 60, cleanup: ownerPath + "/session-expired" },
  [staffCookie]: { path: staffPath, maxAge: 12 * 60 * 60, cleanup: staffPath + "/session-expired" },
} as const;
export type SessionCookie = keyof typeof sessionPolicy;
export const panelSessionCookie = { owner: ownerCookie, manager: managerCookie, staff: staffCookie } as const;

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.SHOP_SECURE_COOKIES !== "false" && process.env.NODE_ENV === "production",
  path: "/",
};

export function sessionCookieOptions(name: SessionCookie, clear = false) {
  const { path, maxAge } = sessionPolicy[name];
  return { ...cookieOptions, path, maxAge: clear ? 0 : maxAge };
}

export type CartSelection = ShopScope & {
  variantId: number;
  quantity: number;
  expiresAt: number;
};

export async function pendingSelection(): Promise<CartSelection | null> {
  const value = (await cookies()).get(pendingItemCookie)?.value;
  if (!value) return null;
  try {
    const item = JSON.parse(value) as CartSelection | null;
    if (!item || !isSlug(item.store) || !isSlug(item.branch)
      || !Number.isSafeInteger(item.variantId) || item.variantId < 1
      || !Number.isSafeInteger(item.quantity) || item.quantity < 1
      || !Number.isSafeInteger(item.expiresAt) || item.expiresAt <= Date.now()) return null;
    return item;
  } catch {
    return null;
  }
}
