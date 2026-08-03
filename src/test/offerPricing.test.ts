import { describe, expect, it } from "vitest";
import {
  MAX_DISCOUNT_PERCENT,
  MIN_DISCOUNT_PERCENT,
  MIN_ORIGINAL_PRICE,
  validateOfferPricing,
} from "@/lib/offerPricing";

describe("validateOfferPricing", () => {
  it("rejects old price below minimum", () => {
    const result = validateOfferPricing(10, 8);
    expect(result.valid).toBe(false);
    expect(result.errors.old_price).toBe("Original price must be at least €15.");
  });

  it("rejects discount below minimum", () => {
    const result = validateOfferPricing(15, 14);
    expect(result.valid).toBe(false);
    expect(result.errors.discount).toBe("Offer must provide at least 10% discount.");
  });

  it("rejects offer price equal to original price", () => {
    const result = validateOfferPricing(15, 15);
    expect(result.valid).toBe(false);
    expect(result.errors.new_price).toBe("Offer price must be lower than original price.");
  });

  it("rejects discount above maximum", () => {
    const result = validateOfferPricing(100, 5);
    expect(result.valid).toBe(false);
    expect(result.errors.discount).toBe("Discount cannot exceed 90%.");
  });

  it("accepts boundary-valid prices", () => {
    const atMinimumOriginal = validateOfferPricing(15, 13.5);
    expect(atMinimumOriginal.valid).toBe(true);

    const atMinimumDiscount = validateOfferPricing(20, 18);
    expect(atMinimumDiscount.valid).toBe(true);
    expect(Math.round(atMinimumDiscount.discountPercent)).toBe(MIN_DISCOUNT_PERCENT);

    const listedMinimumDiscountCase = validateOfferPricing(100, 90);
    expect(listedMinimumDiscountCase.valid).toBe(true);

    const atMaximumDiscount = validateOfferPricing(100, 10);
    expect(atMaximumDiscount.valid).toBe(true);
    expect(Math.round(atMaximumDiscount.discountPercent)).toBe(MAX_DISCOUNT_PERCENT);

    const strongDiscount = validateOfferPricing(100, 20);
    expect(strongDiscount.valid).toBe(true);
  });

  it("exports consistent constants", () => {
    expect(MIN_ORIGINAL_PRICE).toBe(15);
    expect(MIN_DISCOUNT_PERCENT).toBe(10);
    expect(MAX_DISCOUNT_PERCENT).toBe(90);
  });
});
