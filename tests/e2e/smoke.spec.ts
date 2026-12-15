import { expect, test } from "@playwright/test";

for (const [width, locale, direction] of [[360, "ar", "rtl"], [768, "en", "ltr"], [1440, "en", "ltr"]] as const) {
  test(`public login smoke at ${width}px in ${locale}`, async ({ page, context, baseURL }, info) => {
    await page.setViewportSize({ width, height: 920 });
    await context.addCookies([{ name: "ecommerce-shop-locale", value: locale, url: baseURL! }]);
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("dir", direction);
    await expect(page.getByRole("heading", { name: locale === "ar" ? "تسجيل الدخول" : "Sign in" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.locator(".theme-switch").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.screenshot({ path: info.outputPath(`login-${locale}-${width}.png`) });
    await expect(page.getByRole("button", { name: locale === "ar" ? "تسجيل الدخول" : "Sign in" })).toBeVisible();
  });
}

test("login preserves early browser autofill across hydration and password visibility changes", async ({ page }) => {
  const address = "early-input@example.test";
  await page.addInitScript(value => {
    const observer = new MutationObserver(() => {
      const email = document.querySelector<HTMLInputElement>('.auth-form input[name="email"]');
      if (!email) return;
      observer.disconnect();
      email.value = value;
    });
    observer.observe(document, { childList: true, subtree: true });
  }, address);
  await page.goto("/login");
  const email = page.locator('.auth-form input[name="email"]');
  await expect(email).toHaveValue(address);
  await page.locator('.auth-form input[name="password"]').fill("test-only");
  await page.locator(".access-eye").click();
  await expect(page.locator('.auth-form input[name="password"]')).toHaveAttribute("type", "text");
  await expect(email).toHaveValue(address);
});
