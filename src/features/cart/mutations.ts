type CartRequest = { path: string; method: "PUT" | "DELETE"; body?: { quantity: number } };

export function cartRequest(intent: string, itemId: number, variantId: number | null, quantity: FormDataEntryValue | null): CartRequest | null {
  if (intent === "clear") return { path: "Cartuser", method: "DELETE" };
  if (intent === "remove" && variantId !== null && Number.isSafeInteger(variantId) && variantId > 0) {
    return { path: "Cartuser/" + variantId, method: "DELETE" };
  }
  if (!Number.isSafeInteger(itemId) || itemId < 1) return null;
  if (intent === "remove" && variantId === null) return { path: "Cartuser/" + itemId, method: "PUT", body: { quantity: 0 } };
  if (intent !== "update" || typeof quantity !== "string" || !/^\d+$/.test(quantity) || Number(quantity) < 1 || !Number.isSafeInteger(Number(quantity))) return null;
  return { path: "Cartuser/" + itemId, method: "PUT", body: { quantity: Number(quantity) } };
}
