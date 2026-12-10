export type ShopLocale = "ar" | "en";

export const localeCookie = "ecommerce-shop-locale";

export function shopLocale(value?: string): ShopLocale {
  return value === "en" ? "en" : "ar";
}

export const initialLocaleScript = `
  if (document.cookie.split("; ").includes(${JSON.stringify(localeCookie + "=en")})) {
    document.documentElement.lang = "en";
    document.documentElement.dir = "ltr";
  }
`;

const quantityFormats = {
  ar: new Intl.NumberFormat("ar-SY", { numberingSystem: "latn" }),
  en: new Intl.NumberFormat("en-US", { numberingSystem: "latn" }),
};

export function displayQuantity(quantity: number, locale: ShopLocale) {
  return quantityFormats[locale].format(quantity);
}

export function latinDigits(formatted: string) {
  return formatted.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
}

export function displayDate(value: string, locale: ShopLocale, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) {
  const stamp = new Date(value.includes(" ") ? value.replace(" ", "T") + "Z" : value);
  if (Number.isNaN(stamp.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-GB", { timeZone: "Asia/Damascus", numberingSystem: "latn", ...options }).format(stamp);
}

export function displayPercent(value: number, locale: ShopLocale, signed = false) {
  return new Intl.NumberFormat(locale === "ar" ? "ar-SY" : "en", {
    numberingSystem: "latn", maximumFractionDigits: 1, signDisplay: signed ? "exceptZero" : "auto",
  }).format(value).replace(/[\u061c\u200e\u200f]/g, "") + "%";
}
