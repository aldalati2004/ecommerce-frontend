import "server-only";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import type { ShopScope } from "@/shared/api/laravel";

export const customerCookie = "shop_customer";
export const pendingItemCookie = "shop_pending_item";
export const verificationEmailCookie = "shop_verification_email";
export const passwordResetEmailCookie = "shop_password_reset_email";
export const verificationCooldown = "shop_verify_resend_at";
export const resetCooldown = "shop_reset_resend_at";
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
  productId?: number;
  variantId: number;
  quantity: number;
  expiresAt: number;
};

export type PendingItem = CartSelection & {
  productId: number;
  currency: string;
  selection: string;
  unitPrice: string;
  replaced: boolean;
};

export async function pendingSelection(): Promise<PendingItem | null> {
  const value = (await cookies()).get(pendingItemCookie)?.value;
  if (!value) return null;
  await io();
  try {
    const item = JSON.parse(value) as PendingItem | null;
    if (!item || !isSlug(item.store) || !isSlug(item.branch)
      || !Number.isSafeInteger(item.productId) || item.productId < 1
      || !item.currency || displayCurrencyCode(item.currency) !== item.currency
      || typeof item.selection !== "string" || !/^[a-f0-9-]{36}$/.test(item.selection)
      || typeof item.unitPrice !== "string" || !item.unitPrice || item.unitPrice.length > 80
      || !Number.isSafeInteger(item.variantId) || item.variantId < 1
      || !Number.isSafeInteger(item.quantity) || item.quantity < 1
      || !Number.isSafeInteger(item.expiresAt) || item.expiresAt <= Date.now()) return null;
    return { selection: item.selection, unitPrice: item.unitPrice, replaced: !!item.replaced, store: item.store, branch: item.branch, currency: displayCurrencyCode(item.currency),
      variantId: item.variantId, productId: item.productId, quantity: item.quantity, expiresAt: item.expiresAt };
  } catch {
    return null;
  }
}

export async function requireCustomerForItem(item: Omit<PendingItem, "expiresAt" | "selection" | "replaced">): Promise<never> {
  const jar = await cookies();
  const selection = crypto.randomUUID();
  const replaced = !!await pendingSelection();
  jar.set(pendingItemCookie, JSON.stringify({ ...item, selection, replaced, expiresAt: Date.now() + 1800000 }),
    { ...cookieOptions, maxAge: 1800 });
  redirect("/login?add=1&selection=" + selection);
}
