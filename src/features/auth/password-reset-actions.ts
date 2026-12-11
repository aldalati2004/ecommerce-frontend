"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import type { FormState } from "./actions";
import { cookieOptions, customerCookie, passwordResetEmailCookie } from "./session";

async function sendResetCode(email: string): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  if (!email) return { error: auth.resetEmailRequired };
  try {
    const result = await laravel<{ message: string }>("password/forgot", { body: { email } });
    return { notice: result.message };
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
  redirect("/shop/reset-password");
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
  if (password !== password_confirmation) return { error: auth.passwordMismatch };

  try {
    await laravel("password/reset", { body: { email, code: String(form.get("code") ?? "").trim(), password, password_confirmation } });
  } catch (error) {
    if (error instanceof LaravelError && error.status === 429) return { error: auth.rateLimited, retryAt: error.retryAt };
    if (error instanceof LaravelError && error.status === 422) {
      return { error: error.payload.errors?.password?.[0] ?? auth.resetCodeInvalid };
    }
    return { error: auth.resetFailed };
  }

  jar.delete(customerCookie);
  jar.set(passwordResetEmailCookie, "", { ...cookieOptions, path: "/shop", maxAge: 0 });
  redirect("/login?password=reset");
}
