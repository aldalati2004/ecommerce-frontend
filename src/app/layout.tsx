import type { Metadata } from "next";
import { initialLocaleScript } from "@/shared/i18n/locale";
import { initialThemeScript } from "@/shared/layout/theme";
import "./globals.css";
import "./storefront.css";
import "./checkout.css";
import "./shop-commerce.css";
import "./customer-account.css";

export const metadata: Metadata = {
  title: "المتجر | Shop",
  description: "تصفّح المنتجات حسب الفرع. Browse available products by branch.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="sky" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: initialThemeScript + initialLocaleScript }} /></head>
      <body>{children}</body>
    </html>
  );
}
