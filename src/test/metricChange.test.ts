import { describe, expect, it } from "vitest";
import { calculatePercentageChange, formatMetricChange } from "@/lib/metricChange";

describe("metric change helpers", () => {
  it("calculates percentage changes only when a previous value exists", () => {
    expect(calculatePercentageChange(50, 25)).toBe(100);
    expect(calculatePercentageChange(25, 50)).toBe(-50);
    expect(calculatePercentageChange(50, 0)).toBeNull();
    expect(calculatePercentageChange(0, 0)).toBeNull();
  });

  it("formats count metrics without treating missing previous data as 100% growth", () => {
    expect(formatMetricChange(50, 25, "count")).toEqual({ label: "+100%", trend: "positive" });
    expect(formatMetricChange(50, 0, "count")).toEqual({ label: "New", trend: "new" });
    expect(formatMetricChange(0, 0, "count")).toEqual({ label: "0%", trend: "neutral" });
    expect(formatMetricChange(25, 50, "count")).toEqual({ label: "-50%", trend: "negative" });
  });

  it("formats rating metrics as deltas instead of percentages", () => {
    expect(formatMetricChange(4.5, 4.0, "rating")).toEqual({ label: "+0.5", trend: "positive" });
    expect(formatMetricChange(3.7, 0, "rating")).toEqual({ label: "New", trend: "new" });
    expect(formatMetricChange(0, 0, "rating")).toEqual({ label: "No rating yet", trend: "neutral" });
    expect(formatMetricChange(3.5, 4.0, "rating")).toEqual({ label: "-0.5", trend: "negative" });
  });
});
