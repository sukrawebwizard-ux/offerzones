export const MIN_ORIGINAL_PRICE = 15;
export const MIN_DISCOUNT_PERCENT = 10;
export const MAX_DISCOUNT_PERCENT = 90;

export type OfferPricingErrors = {
  old_price?: string;
  new_price?: string;
  discount?: string;
};

export type OfferPricingValidation = {
  valid: boolean;
  discountPercent: number;
  errors: OfferPricingErrors;
};

function toNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function validateOfferPricing(
  oldPriceValue: number | string | null | undefined,
  newPriceValue: number | string | null | undefined,
): OfferPricingValidation {
  const oldPrice = toNumber(oldPriceValue);
  const newPrice = toNumber(newPriceValue);
  const errors: OfferPricingErrors = {};

  if (oldPrice === null) {
    errors.old_price = "Original price is required.";
  } else if (oldPrice < MIN_ORIGINAL_PRICE) {
    errors.old_price = "Original price must be at least €15.";
  }

  if (newPrice === null) {
    errors.new_price = "Offer price is required.";
  }

  if (oldPrice !== null && newPrice !== null) {
    if (newPrice >= oldPrice) {
      errors.new_price = "Offer price must be lower than original price.";
    } else {
      const discountPercent = ((oldPrice - newPrice) / oldPrice) * 100;
      if (discountPercent < MIN_DISCOUNT_PERCENT) {
        errors.discount = "Offer must provide at least 10% discount.";
      } else if (discountPercent > MAX_DISCOUNT_PERCENT) {
        errors.discount = "Discount cannot exceed 90%.";
      }
    }
  }

  const discountPercent =
    oldPrice !== null && newPrice !== null && oldPrice > 0
      ? ((oldPrice - newPrice) / oldPrice) * 100
      : 0;

  return {
    valid: Object.keys(errors).length === 0,
    discountPercent,
    errors,
  };
}
