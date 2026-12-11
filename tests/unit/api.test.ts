import { afterEach, describe, expect, it, vi } from "vitest";
import { laravel, LaravelError } from "@/shared/api/laravel";

vi.mock("@/shared/i18n/current-locale", () => ({ getShopLocale: async () => "ar" }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

afterEach(() => vi.unstubAllGlobals());

describe("Laravel client integration with stubbed HTTP", () => {
  it("sends scope and Bearer headers, leaves amounts exact and disables redirects and caching", async () => {
    const request = vi.fn<(url: string, options: RequestInit) => Promise<Response>>().mockResolvedValue(Response.json({ id: 1 }));
    vi.stubGlobal("fetch", request);
    await laravel("saleOrder", { token: "fixture-token", scope: { store: "store", branch: "west", currency: "SYP" }, body: { expected_total: "150000.0000" } });
    const [url, options] = request.mock.calls[0];
    expect(url).toMatch(/\/api\/saleOrder$/);
    expect(options).toMatchObject({ method: "POST", cache: "no-store", redirect: "error", body: '{"expected_total":"150000.0000"}' });
    expect(Object.fromEntries(options.headers as Headers)).toMatchObject({
      authorization: "Bearer fixture-token", "x-store": "store", "x-branch": "west", "x-currency": "SYP", "x-locale": "ar",
    });
  });
  it("handles 204 without parsing a body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    await expect(laravel("notifications/1/read", { method: "PATCH" })).resolves.toBeUndefined();
  });
  it("keeps 401 and 403 distinct and maps field errors", async () => {
    for (const status of [401, 403, 422]) {
      vi.stubGlobal("fetch", vi.fn(async () => Response.json({ errors: { currency_code: ["Mismatch"] } }, { status })));
      await expect(laravel("userme")).rejects.toMatchObject({ status, payload: { errors: { currency_code: ["Mismatch"] } } });
    }
  });
  it("preserves Retry-After metadata on 429", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 429, headers: { "Retry-After": "3" } })));
    await expect(laravel("login")).rejects.toMatchObject({ status: 429, retryAt: expect.any(Number) });
  });
  it("rejects invalid response bodies and masks internal service errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>trace</html>")));
    await expect(laravel("userme")).rejects.toMatchObject({ status: 502 });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ message: "internal trace" }, { status: 500 })));
    await expect(laravel("userme")).rejects.toMatchObject({ status: 500, message: "Service unavailable" });
  });
  it("does not retry a network failure or classify it as authentication", async () => {
    const request = vi.fn(async () => { throw new TypeError("connect failed"); });
    vi.stubGlobal("fetch", request);
    await expect(laravel("saleOrder", { method: "POST" })).rejects.toMatchObject({ status: 0 });
    await expect(laravel("userme")).rejects.toBeInstanceOf(LaravelError);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
