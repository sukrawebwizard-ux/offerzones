const DISCOUNT_PERCENT_FORMATTER = new Intl.NumberFormat("en-MT", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

function toDiscountNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

export function formatDiscountPercent(value: number | string | null | undefined) {
  const discountPercent = toDiscountNumber(value);
  if (discountPercent === null || discountPercent <= 0) return null;

  const rounded = Math.round(discountPercent * 10) / 10;
  if (!Number.isFinite(rounded) || rounded <= 0) return null;

  return `${DISCOUNT_PERCENT_FORMATTER.format(rounded)}% OFF`;
}
