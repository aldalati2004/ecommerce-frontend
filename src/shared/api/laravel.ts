import "server-only";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { errorPayload, LaravelError, retryAfter } from "./http-error";

export { LaravelError } from "./http-error";

const apiBase = (process.env.LARAVEL_API_URL ?? "http://127.0.0.1:8011/api").replace(/\/+$/, "");

export type ShopScope = { store: string; branch: string; currency?: string };

type RequestOptions = {
  scope?: ShopScope;
  token?: string;
  body?: Record<string, unknown> | FormData;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  currency?: string;
  validate?: (value: unknown) => boolean;
};

export async function laravelResponse(path: string, { scope, token, body, method, currency }: RequestOptions = {}) {
  const headers = new Headers({ Accept: "application/json", "X-Locale": await getShopLocale() });
  if (scope) {
    headers.set("X-Store", scope.store);
    headers.set("X-Branch", scope.branch);
    headers.set("X-Currency", currency ?? scope.currency ?? "USD");
  }
  if (token) headers.set("Authorization", "Bearer " + token);
  if (body && !(body instanceof FormData)) headers.set("Content-Type", "application/json");

  const signal = AbortSignal.timeout(8000);
  try {
    return await fetch(apiBase + "/" + path, {
      method: method ?? (body ? "POST" : "GET"),
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal,
      headers,
    });
  } catch {
    throw new LaravelError(0, {}, undefined, signal.aborted);
  }
}

export async function laravel<T>(path: string, options?: RequestOptions): Promise<T> {
  const response = await laravelResponse(path, options);
  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw new LaravelError(response.status, response.status < 500 ? errorPayload(data) : {}, retryAfter(response.headers.get("Retry-After")));
  if (data === undefined || data === null || (options?.validate && !options.validate(data))) throw new LaravelError(502);
  return data as T;
}

export function productImageUrl(source: string | null) {
  if (!source) return null;
  try {
    const url = new URL(source, apiBase);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
