export function isCheckoutAmount(value: unknown): value is string {
  return typeof value === "string" && /^\d{1,12}(?:\.\d{1,4})?$/.test(value);
}

// Only the final amount in the payment currency must be positive.
export function isPositiveCheckoutTotal(value: unknown): value is string {
  return isCheckoutAmount(value) && /[1-9]/.test(value);
}

export function lineSubtotal(unitPrice: string | number, quantity: number): string | null {
  const price = String(unitPrice);
  if (!isCheckoutAmount(price) || !Number.isSafeInteger(quantity) || quantity < 1) return null;

  const [whole, fraction = ""] = price.split(".");
  const digits = (BigInt(whole + fraction) * BigInt(quantity)).toString().padStart(fraction.length + 1, "0");
  return fraction ? `${digits.slice(0, -fraction.length)}.${digits.slice(-fraction.length)}` : digits;
}
