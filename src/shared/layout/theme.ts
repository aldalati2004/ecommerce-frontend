export type ShopTheme = "sky" | "dark";

export const themeStorageKey = "ecommerce-shop-theme";

export const initialThemeScript = `
  try {
    const savedTheme = localStorage.getItem(${JSON.stringify(themeStorageKey)});
    if (savedTheme === "sky" || savedTheme === "dark") {
      document.documentElement.dataset.theme = savedTheme;
    }
  } catch {}
`;
