"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { isRecord } from "@/shared/api/http-error";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { authPath, formSelection, shopHref, shopReturn } from "@/features/store-context/navigation";
import { resumeAddition } from "./pending-product";
import { selectionNotice, type SelectionIssue } from "./selection";
import { cookieOptions, customerCookie, managerCookie, ownerCookie, ownerPath, pendingItemCookie, pendingSelection, sessionCookieOptions, staffCookie, staffPath, verificationEmailCookie, verificationCooldown, resetCooldown, passwordResetEmailCookie } from "./session";

export type FormState = { error?: string; notice?: string; phoneError?: string; phoneCodeError?: string; fields?: Record<string, string>; retryAt?: number };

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
        if (jar.get(verificationEmailCookie)?.value !== verificationEmail) jar.delete(verificationCooldown);
        jar.set(verificationEmailCookie, verificationEmail, { ...cookieOptions, maxAge: 1800 });
        redirect(authPath("/shop/verify-email", form.get("continue"), formSelection(form)));
      }
      if (error.status === 422) {
        const { phone, email, password } = error.payload.errors ?? {};
        if (phone?.[0]) return { fields: { phone: phone[0] } };
        if (email?.[0]) return { fields: { email: email[0] } };
        if (password?.[0]) return { fields: { password: password[0] } };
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
  jar.delete(verificationCooldown);
  for (const key of [passwordResetEmailCookie, resetCooldown]) jar.set(key, "", { ...cookieOptions, path: "/shop", maxAge: 0 });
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
  const selection = formSelection(form);
  const item = selection ? await pendingSelection() : null;
  jar.delete(pendingItemCookie);
  if (!selection) redirect(shopReturn(form.get("continue")) ?? "/shop");
  if (!item || selection !== item.selection) redirect("/shop?issue=" + (item ? "replaced" : "expired"));

  const blocked = field(form, "blocked");
  let issue: SelectionIssue | undefined;
  try {
    issue = selectionNotice(blocked, "en") ? blocked as SelectionIssue : await resumeAddition(item, token);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) {
      jar.set(customerCookie, "", sessionCookieOptions(customerCookie, true));
      redirect("/login?expired=1");
    }
    throw error;
  }
  const query = new URLSearchParams({ currency: item.currency });
  if (issue) query.set("issue", issue);
  if (issue === "check" || issue === "unavailable") redirect(shopHref(item.store, item.branch, "/cart", query));
  query.set("variant", String(item.variantId));
  redirect(shopHref(item.store, item.branch, "/products/" + item.productId, query));
}

export async function clearGuestChoice() {
  (await cookies()).delete(pendingItemCookie);
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  const email = emailAddress(form);
  const password = field(form, "password");
  const passwordConfirmation = field(form, "password_confirmation");
  if (password !== passwordConfirmation) return { fields: { password_confirmation: auth.passwordMismatch } };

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
      const fields: Record<string, string> = {};
      for (const name of ["f_name", "l_name", "email", "phone", "phone_code", "password", "password_confirmation"]) {
        const message = error.payload.errors?.[name]?.[0];
        if (message) fields[name] = name === "email" ? auth.signUpEmail : message;
      }
      if (Object.keys(fields).length) return { fields, phoneCodeError: fields.phone_code };
    }
    return formError(error, auth.signUpFailed, auth.rateLimited);
  }
  const jar = await cookies();
  jar.set(verificationEmailCookie, email, { ...cookieOptions, maxAge: 1800 });
  if (sent) jar.set(verificationCooldown, String(Date.now() + 60_000), { ...cookieOptions, maxAge: 60 });
  else jar.delete(verificationCooldown);
  redirect(authPath("/shop/verify-email", form.get("continue"), formSelection(form),
    sent ? { registered: "1" } : { delivery: "unavailable" }));
}

export async function sendRegistrationPhoneCode(_: FormState, form: FormData): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  try {
    const result = await laravel<{ message: string }>("registration/phone/code", {
      body: { phone: field(form, "phone").trim(), email: emailAddress(form) },
    });
    return { notice: result.message, retryAt: Date.now() + 60_000 };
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
    if (error instanceof LaravelError && error.status === 422) return { fields: { code: auth.verifyFailed } };
    return formError(error, auth.verifyFailed, auth.rateLimited);
  }
  jar.delete(verificationEmailCookie);
  jar.delete(verificationCooldown);
  redirect(authPath("/login", form.get("continue"), formSelection(form), { verified: "1" }));
}

export async function resendCode(): Promise<FormState> {
  const { auth } = shopMessages(await getShopLocale());
  const email = (await cookies()).get(verificationEmailCookie)?.value;
  if (!email) return { error: auth.signInToVerify };
  try {
    const { message } = await laravel<{ message: string }>("email/resend", { body: { email } });
    const retryAt = Date.now() + 60_000;
    (await cookies()).set(verificationCooldown, String(retryAt), { ...cookieOptions, maxAge: 60 });
    return { notice: message, retryAt };
  } catch (error) {
    return formError(error, auth.deliveryUnavailable, auth.rateLimited);
  }
}
