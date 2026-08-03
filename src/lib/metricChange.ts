export type MetricChangeTrend = "positive" | "negative" | "neutral" | "new";
export type MetricChangeType = "count" | "rating";

export type MetricChange = {
  label: string;
  trend: MetricChangeTrend;
};

function normalizeMetricValue(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return value;
}

export function calculatePercentageChange(current: number, previous: number) {
  const currentValue = normalizeMetricValue(current);
  const previousValue = normalizeMetricValue(previous);

  if (previousValue <= 0) return null;
  return ((currentValue - previousValue) / previousValue) * 100;
}

function formatSignedNumber(value: number, fractionDigits: number, suffix = "") {
  const rounded = Number(value.toFixed(fractionDigits));
  if (rounded === 0) return `${rounded.toFixed(fractionDigits)}${suffix}`;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(fractionDigits)}${suffix}`;
}

function formatCountChange(current: number, previous: number): MetricChange {
  const currentValue = normalizeMetricValue(current);
  const previousValue = normalizeMetricValue(previous);

  if (previousValue <= 0) {
    if (currentValue > 0) return { label: "New", trend: "new" };
    return { label: "0%", trend: "neutral" };
  }

  const change = calculatePercentageChange(currentValue, previousValue) ?? 0;
  const rounded = Math.round(change);

  if (rounded === 0) return { label: "0%", trend: "neutral" };
  return {
    label: `${rounded > 0 ? "+" : ""}${rounded}%`,
    trend: rounded > 0 ? "positive" : "negative",
  };
}

function formatRatingChange(current: number, previous: number): MetricChange {
  const currentValue = normalizeMetricValue(current);
  const previousValue = normalizeMetricValue(previous);

  if (currentValue <= 0 && previousValue <= 0) {
    return { label: "No rating yet", trend: "neutral" };
  }

  if (previousValue <= 0) {
    return { label: "New", trend: "new" };
  }

  const delta = currentValue - previousValue;
  const rounded = Number(delta.toFixed(1));

  if (rounded === 0) return { label: "0.0", trend: "neutral" };
  return {
    label: formatSignedNumber(delta, 1),
    trend: rounded > 0 ? "positive" : "negative",
  };
}

export function formatMetricChange(current: number, previous: number, type: MetricChangeType): MetricChange {
  if (type === "rating") return formatRatingChange(current, previous);
  return formatCountChange(current, previous);
}
