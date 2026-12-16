import { describe, expect, it } from "vitest";
import { matchesReviewedAddress, type Quote } from "@/features/checkout/types";

describe("checkout address review", () => {
  const address = { id: 7, address_line: "شارع 1", city: "دمشق", country: "سوريا", postal_code: "0123" };
  const quote: Quote = {
    total: "10.00", shipping: "1.00", currency_code: "USD",
    reviewed_address: { ...address }, address_token: "a".repeat(64),
  };

  it("accepts matching delivery fields and rejects an incomplete quote", () => {
    expect(matchesReviewedAddress(quote, address, 7)).toBe(true);
    expect(matchesReviewedAddress({ ...quote, address_token: "" }, address, 7)).toBe(false);
    expect(matchesReviewedAddress(quote, undefined, 7)).toBe(false);
    expect(matchesReviewedAddress(quote, address, 8)).toBe(false);
  });

  it.each(["address_line", "city", "country", "postal_code"])("rejects an unseen change to %s with the same ID", field => {
    expect(matchesReviewedAddress(quote, { ...address, [field]: "123" }, 7)).toBe(false);
  });
});
