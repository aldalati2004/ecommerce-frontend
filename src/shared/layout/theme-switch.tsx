"use client";

import { useSyncExternalStore } from "react";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { themeStorageKey, type ShopTheme } from "./theme";

const themeChangeEvent = "ecommerce-shop-theme-change";

function currentTheme(): ShopTheme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "sky";
}

function serverTheme(): ShopTheme {
  return "sky";
}

function subscribeTheme(onChange: () => void) {
  function syncFromStorage(event: StorageEvent) {
    if (event.key !== themeStorageKey) return;
    document.documentElement.dataset.theme = event.newValue === "dark" ? "dark" : "sky";
    onChange();
  }

  window.addEventListener(themeChangeEvent, onChange);
  window.addEventListener("storage", syncFromStorage);
  return () => {
    window.removeEventListener(themeChangeEvent, onChange);
    window.removeEventListener("storage", syncFromStorage);
  };
}

function changeTheme(theme: ShopTheme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(themeStorageKey, theme);
  } catch {
    // The theme can still change if the browser blocks storage.
  }
  window.dispatchEvent(new Event(themeChangeEvent));
}

export function ThemeSwitch({ locale }: { locale: ShopLocale }) {
  const active = useSyncExternalStore(subscribeTheme, currentTheme, serverTheme);
  const { common } = shopMessages(locale);
  const next = active === "dark" ? "sky" : "dark";
  const label = next === "dark" ? common.switchToDark : common.switchToSky;

  return (
    <button type="button" className="theme-switch" aria-label={label} title={label}
      onClick={() => changeTheme(next)}>
      <span className={next === "dark" ? "theme-icon theme-moon" : "theme-icon theme-sun"} aria-hidden="true" />
    </button>
  );
}
