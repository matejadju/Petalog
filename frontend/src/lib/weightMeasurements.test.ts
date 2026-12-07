import { describe, expect, it } from "vitest";
import {
  appendDoseToTherapy,
  formatDecimal,
  isPositiveDecimal,
  normalizeDecimal,
} from "./weightMeasurements";

describe("decimal input and display", () => {
  it("normalizes the decimal comma and surrounding whitespace", () => {
    expect(normalizeDecimal("  1,234 ")).toBe("1.234");
  });

  it("preserves trailing zeros and digits when formatting", () => {
    expect(formatDecimal("125.00")).toBe("125,00");
    expect(formatDecimal("9007199254740993.01")).toBe("9007199254740993,01");
  });

  it.each(["10", "1.234", "0.0001"])("accepts %s", (value) => {
    expect(isPositiveDecimal(value)).toBe(true);
  });

  it.each(["", "0", "0.00", "-1", "1e2", "1.2.3"])("rejects %j", (value) => {
    expect(isPositiveDecimal(value)).toBe(false);
  });
});

describe("dose insertion", () => {
  it.each([
    ["", "125,00 mg"],
    ["Opomba", "Opomba\n125,00 mg"],
    ["Opomba\n", "Opomba\n125,00 mg"],
  ])("inserts into %j and preserves existing text", (therapy, expected) => {
    expect(appendDoseToTherapy(therapy, "125.00")).toBe(expected);
  });
});
