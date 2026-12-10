"use client";

import { localeCookie, shopLocale, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";

export function LanguageSelect({ locale }: { locale: ShopLocale }) {
  return (
    <select className="language-select" aria-label={shopMessages(locale).common.language}
      value={locale}
      onChange={(event) => {
        const nextLocale = shopLocale(event.currentTarget.value);
        document.cookie = localeCookie + "=" + nextLocale + "; Path=/; Max-Age=31536000; SameSite=Lax";
        window.location.reload();
      }}>
      <option value="ar" lang="ar">العربية</option>
      <option value="en" lang="en">English</option>
    </select>
  );
}
