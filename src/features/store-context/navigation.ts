export function shopHref(store: string, branch?: string, section = "", query = new URLSearchParams()) {
  const params = new URLSearchParams(query);
  if (branch) params.set("branch", branch);
  const suffix = params.toString();
  return "/shop/" + encodeURIComponent(store) + section + (suffix ? "?" + suffix : "");
}

export function isSlug(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 64;
}

export function displayCurrencyCode(value: unknown) {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : "USD";
}

export function shopReturn(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 1800
    || !/^\/shop\/[a-z0-9-]+(?:\/(?:cart|checkout|account|products\/\d{1,15}|orders(?:\/\d+)?|invoices\/\d+))?(?:\?|$)/.test(value)) return undefined;
  const url = new URL(value, "http://localhost");
  const [, , store, ...path] = url.pathname.split("/");
  if (!isSlug(store) || ["login", "register", "session-expired", "forgot-password", "reset-password", "verify-email"].includes(store)) return undefined;
  const rawBranch = url.searchParams.get("branch");
  const currency = displayCurrencyCode(url.searchParams.get("currency"));
  const params = new URLSearchParams({ currency });
  const variant = url.searchParams.get("variant");
  if (path[0] === "products" && variant && /^[1-9]\d{0,14}$/.test(variant)) params.set("variant", variant);
  if (!path.length) {
    for (const [key, pattern] of Object.entries({
      q: /^.{1,100}$/, category: /^[1-9]\d{0,14}(?:,[1-9]\d{0,14}){0,19}$/, brand: /^[1-9]\d{0,14}(?:,[1-9]\d{0,14}){0,19}$/,
      price_min: /^\d{1,16}(?:\.\d{1,4})?$/, price_max: /^\d{1,16}(?:\.\d{1,4})?$/,
      page: /^[1-9]\d{0,4}$/, in_stock: /^1$/, sort: /^(?:-id|-?price)$/,
    })) {
      const value = url.searchParams.get(key);
      if (value && pattern.test(value)) params.set(key, value);
    }
  }
  const view = url.searchParams.get("view");
  if (path[0] === "account" && view && ["addresses", "profile", "invoices", "payments", "notifications"].includes(view)) params.set("view", view);
  return shopHref(store, isSlug(rawBranch) ? rawBranch : undefined, path.length ? "/" + path.join("/") : "", params);
}

// Keep stale tabs distinct from a newer selection in the same browser.
export function formSelection(form: FormData) {
  if (form.get("add") !== "1") return false;
  const id = form.get("selection");
  return typeof id === "string" && /^[a-f0-9-]{36}$/.test(id) ? id : true;
}

// Carry only a checked shop destination or the explicit pending-cart flow between auth screens.
export function authPath(path: string, next: unknown, adding: boolean | string, flags: Record<string, string> = {}) {
  const params = new URLSearchParams(flags);
  const target = shopReturn(next);
  if (adding) {
    params.set("add", "1");
    if (typeof adding === "string" && /^[a-f0-9-]{36}$/.test(adding)) params.set("selection", adding);
  } else if (target) params.set("continue", target);
  return path + (params.size ? "?" + params : "");
}
