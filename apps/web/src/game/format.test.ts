import { describe, expect, it } from "vitest";
import { formatDelta, formatMoney } from "./format";

describe("formatMoney", () => {
  it.each([
    [0, "0"],
    [950, "950"],
    [1_500, "1.5K"],
    [150_000, "150K"],
    [999_999, "999.9K"],
    [1_000_000, "1M"],
    [1_250_000, "1.25M"],
    [2_310_000, "2.31M"],
    [-640_000, "-640K"],
  ])("%d -> %s", (value, expected) => {
    expect(formatMoney(value)).toBe(expected);
  });

  it("signs deltas", () => {
    expect(formatDelta(300_000)).toBe("+300K");
    expect(formatDelta(-1_200_000)).toBe("-1.2M");
  });
});
