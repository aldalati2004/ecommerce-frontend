"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { authPath, formSelection } from "@/features/store-context/navigation";
import type { FormState } from "./actions";
import { cookieOptions, customerCookie, passwordResetEmailCookie, resetCooldown } from "./session";

async function sendResetCode(email: string): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  if (!email) return { error: auth.resetEmailRequired };
  try {
    const result = await laravel<{ message: string }>("password/forgot", { body: { email } });
    const retryAt = Date.now() + 60_000;
    (await cookies()).set(resetCooldown, String(retryAt), { ...cookieOptions, path: "/shop", maxAge: 60 });
    return { notice: result.message, retryAt };
  } catch (error) {
    if (error instanceof LaravelError && error.status === 429) return { error: auth.rateLimited, retryAt: error.retryAt };
    if (error instanceof LaravelError && error.status === 422) return { error: auth.resetEmailRequired };
    return { error: auth.resetUnavailable };
  }
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const result = await sendResetCode(email);
  if (result.error) return result;

  (await cookies()).set(passwordResetEmailCookie, email, { ...cookieOptions, path: "/shop", maxAge: 1800 });
  redirect(authPath("/shop/reset-password", form.get("continue"), formSelection(form)));
}

export async function resendPasswordReset(): Promise<FormState> {
  const email = (await cookies()).get(passwordResetEmailCookie)?.value;
  return sendResetCode(email ?? "");
}

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  const jar = await cookies();
  const email = jar.get(passwordResetEmailCookie)?.value;
  if (!email) return { error: auth.resetEmailRequired };

  const password = String(form.get("password") ?? "");
  const password_confirmation = String(form.get("password_confirmation") ?? "");
  if (password !== password_confirmation) return { fields: { password_confirmation: auth.passwordMismatch } };

  try {
    await laravel("password/reset", { body: { email, code: String(form.get("code") ?? "").trim(), password, password_confirmation } });
  } catch (error) {
    if (error instanceof LaravelError && error.status === 429) return { error: auth.rateLimited, retryAt: error.retryAt };
    if (error instanceof LaravelError && error.status === 422) {
      return { fields: error.payload.errors?.password?.[0]
        ? { password: error.payload.errors.password[0] } : { code: auth.resetCodeInvalid } };
    }
    return { error: auth.resetFailed };
  }

  jar.delete(customerCookie);
  jar.set(passwordResetEmailCookie, "", { ...cookieOptions, path: "/shop", maxAge: 0 });
  jar.set(resetCooldown, "", { ...cookieOptions, path: "/shop", maxAge: 0 });
  redirect(authPath("/login", form.get("continue"), formSelection(form), { password: "reset" }));
}
