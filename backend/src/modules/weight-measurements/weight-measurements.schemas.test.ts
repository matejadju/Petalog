import { afterEach, describe, expect, it, vi } from "vitest";
import { doseSchema, weightMeasurementSchema } from "./weight-measurements.schemas.js";

afterEach(() => vi.useRealTimers());

describe("weight measurement input", () => {
  const measuredOn = "2024-02-29";

  it.each(["12.50", "1", "0.01", "9999999999.99"])("accepts %s kg", (weightKg) => {
    expect(weightMeasurementSchema.parse({ measuredOn, weightKg })).toEqual({
      measuredOn,
      weightKg,
    });
  });

  it.each([undefined, "", "0", "0.00", "-1", "12.345", "12,50", "abc", "10000000000", 12.5])(
    "rejects weight %j at weightKg",
    (weightKg) => {
      const result = weightMeasurementSchema.safeParse({ measuredOn, weightKg });
      expect(result.error?.issues[0]?.path).toEqual(["weightKg"]);
    },
  );

  it("uses the current day in Ljubljana after local midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-14T22:30:00Z"));
    expect(
      weightMeasurementSchema.safeParse({ weightKg: "0.01", measuredOn: "2026-05-15" }).success,
    ).toBe(true);
    for (const date of [
      "2026-04-31",
      "2026-02-29",
      "2026-05-16",
      "",
      undefined,
      "2026-05-15T00:00:00Z",
    ]) {
      const result = weightMeasurementSchema.safeParse({ weightKg: "12.50", measuredOn: date });
      expect(result.error?.issues[0]?.path).toEqual(["measuredOn"]);
    }
  });
});

describe("dose input", () => {
  it.each(["10", "1.234", "0.0000000000000001"])("accepts positive decimal %s", (doseMgPerKg) => {
    expect(doseSchema.parse({ doseMgPerKg })).toEqual({ doseMgPerKg });
  });

  it.each(["0", "0.00", "-1", "", "1e2", "1,234", undefined, 10])(
    "rejects dose input %j",
    (doseMgPerKg) => {
      const result = doseSchema.safeParse({ doseMgPerKg });
      expect(result.error?.issues[0]?.path).toEqual(["doseMgPerKg"]);
    },
  );
});
