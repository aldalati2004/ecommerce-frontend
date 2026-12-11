"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { isRecord } from "@/shared/api/http-error";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { displayCurrencyCode, shopHref, shopReturn } from "@/features/store-context/navigation";
import { sendCartAddition } from "@/features/cart/api";
import { cookieOptions, customerCookie, managerCookie, ownerCookie, ownerPath, pendingItemCookie, pendingSelection, sessionCookieOptions, staffCookie, staffPath, verificationEmailCookie } from "./session";

export type FormState = { error?: string; notice?: string; phoneError?: string; phoneCodeError?: string; retryAt?: number };

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

function emailAddress(form: FormData) {
  return field(form, "email").trim().toLowerCase();
}

function formError(error: unknown, fallback: string, rateLimited: string): FormState {
  return error instanceof LaravelError && error.status === 429
    ? { error: rateLimited, retryAt: error.retryAt } : { error: fallback };
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  const byPhone = field(form, "login_method") === "phone";
  const email = byPhone ? "" : emailAddress(form);
  const identifier = byPhone ? { phone: field(form, "phone").trim() } : { email };
  const jar = await cookies();
  let result: { Token: string; workspace: string };
  try {
    result = await laravel<typeof result>("login", {
      body: { ...identifier, password: field(form, "password"), audience: "workspace" },
      validate: (value) => isRecord(value) && typeof value.Token === "string" && typeof value.workspace === "string",
    });
  } catch (error) {
    if (error instanceof LaravelError) {
      if (error.status === 403 && error.payload.code === "email_verification_required") {
        const verificationEmail = byPhone ? error.payload.verification_email : email;
        if (!verificationEmail) return { error: auth.signInFailed };
        jar.set(verificationEmailCookie, verificationEmail, { ...cookieOptions, maxAge: 1800 });
        redirect("/shop/verify-email");
      }
      if (error.status === 422 && error.payload.errors?.phone?.[0]) {
        return { phoneError: error.payload.errors.phone[0] };
      }
      if (error.status === 401) return { error: auth.badCredentials };
    }
    return formError(error, auth.signInFailed, auth.rateLimited);
  }

  const { Token: token, workspace } = result;
  if (!token) return { error: auth.signInFailed };
  const staffLogin = {
    owner: { name: ownerCookie, path: ownerPath },
    manager: { name: managerCookie, path: "/panel" },
    "branch-manager": { name: staffCookie, path: staffPath },
    accountant: { name: staffCookie, path: staffPath },
    cashier: { name: staffCookie, path: staffPath },
  } as const;
  const staffSession = Object.hasOwn(staffLogin, workspace) ? staffLogin[workspace as keyof typeof staffLogin] : null;
  if (!staffSession && workspace !== "shop") return { error: auth.signInFailed };

  for (const { name } of [staffLogin.owner, staffLogin.manager, staffLogin.cashier]) {
    if (name !== staffSession?.name) jar.set(name, "", sessionCookieOptions(name, true));
  }
  if (staffSession) {
    const { name, path } = staffSession;
    jar.delete(customerCookie);
    jar.delete(verificationEmailCookie);
    jar.delete(pendingItemCookie);
    jar.set(name, token, sessionCookieOptions(name));
    redirect(path);
  }

  jar.set(customerCookie, token, sessionCookieOptions(customerCookie));
  jar.delete(verificationEmailCookie);
  const item = await pendingSelection();
  jar.delete(pendingItemCookie);
  if (!item) redirect(shopReturn(form.get("continue")) ?? "/shop");

  let status = "added";
  try {
    await sendCartAddition(item, token);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) {
      jar.set(customerCookie, "", sessionCookieOptions(customerCookie, true));
      redirect("/login?expired=1");
    }
    status = error instanceof LaravelError && error.status === 422 ? "stock" : "check";
  }
  redirect(shopHref(item.store, item.branch, "/cart", new URLSearchParams({ status, currency: displayCurrencyCode(item.currency) })));
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  const email = emailAddress(form);
  const password = field(form, "password");
  const passwordConfirmation = field(form, "password_confirmation");
  if (password !== passwordConfirmation) return { error: auth.passwordMismatch };

  let sent: boolean;
  try {
    const result = await laravel<{ verification_code_sent: boolean }>("reg", {
      body: {
        f_name: field(form, "f_name").trim(),
        l_name: field(form, "l_name").trim(),
        email,
        phone: field(form, "phone").trim(),
        phone_code: field(form, "phone_code").trim() || undefined,
        password,
        password_confirmation: passwordConfirmation,
      },
    });
    sent = result.verification_code_sent;
  } catch (error) {
    if (error instanceof LaravelError && error.status === 422) {
      if (error.payload.errors?.phone_code) return { phoneCodeError: error.payload.errors.phone_code[0] };
      if (error.payload.errors?.phone) return { phoneError: error.payload.errors.phone[0] };
      if (error.payload.errors?.email) return { error: auth.signUpEmail };
    }
    return formError(error, auth.signUpFailed, auth.rateLimited);
  }
  (await cookies()).set(verificationEmailCookie, email, { ...cookieOptions, maxAge: 1800 });
  redirect(sent ? "/shop/verify-email" : "/shop/verify-email?delivery=unavailable");
}

export async function sendRegistrationPhoneCode(_: FormState, form: FormData): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  try {
    const result = await laravel<{ message: string }>("registration/phone/code", {
      body: { phone: field(form, "phone").trim(), email: emailAddress(form) },
    });
    return { notice: result.message };
  } catch (error) {
    if (error instanceof LaravelError && error.status === 422) {
      return error.payload.errors?.phone ? { phoneError: error.payload.errors.phone[0] } : { error: auth.phoneAndEmailRequired };
    }
    return formError(error, auth.smsUnavailable, auth.rateLimited);
  }
}

export async function verifyEmail(_: FormState, form: FormData): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  const jar = await cookies();
  const email = jar.get(verificationEmailCookie)?.value;
  if (!email) return { error: auth.signInToVerify };
  try {
    await laravel("email/verify", { body: { email, code: field(form, "code").trim() } });
  } catch (error) {
    return formError(error, auth.verifyFailed, auth.rateLimited);
  }
  jar.delete(verificationEmailCookie);
  redirect("/login?verified=1");
}

export async function resendCode(): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  const email = (await cookies()).get(verificationEmailCookie)?.value;
  if (!email) return { error: auth.signInToVerify };
  try {
    const { message } = await laravel<{ message: string }>("email/resend", { body: { email } });
    return { notice: message };
  } catch (error) {
    return formError(error, auth.deliveryUnavailable, auth.rateLimited);
  }
}
