import { defineConfig, devices } from "@playwright/test";

const local = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3047";
const backend = process.env.E2E_BACKEND_URL;
const proxy = backend && !process.env.E2E_BASE_URL ? "http://127.0.0.1:8192" : undefined;
for (const address of [local, backend].filter((value): value is string => Boolean(value))) {
  const url = new URL(address);
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.username || url.password) {
    throw new Error("End-to-end tests require isolated loopback servers.");
  }
}
export default defineConfig({
  testDir: "./tests/e2e",
  testIgnore: [...(!backend ? ["**/laravel.spec.ts"] : []), ...(!proxy ? ["**/faults.spec.ts"] : [])],
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: "list",
  use: { ...devices["Desktop Chrome"], baseURL: local, actionTimeout: 20_000, navigationTimeout: 45_000, screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: process.env.E2E_BASE_URL ? undefined : [...(proxy ? [{
    command: "node tests/fixtures/laravel-fault-proxy.mjs",
    url: proxy + "/__fixture",
  }] : []), {
    command: "npm run start -- --hostname 127.0.0.1 --port 3047",
    url: local + "/login",
    env: { SHOP_SECURE_COOKIES: "false", LARAVEL_API_URL: proxy ? proxy + "/api" : "http://127.0.0.1:9/api" },
  }],
});
