import { describe, expect, it } from "vitest";
import { counterDurationMs, easeOutCubic, tweenValue } from "./counter";

describe("tweenValue", () => {
  it("starts and ends exactly on the endpoints", () => {
    expect(tweenValue(100, 900, 0)).toBe(100);
    expect(tweenValue(100, 900, 1)).toBe(900);
    expect(tweenValue(100, 900, 2)).toBe(900);
  });
  it("is monotonic for rising and falling values", () => {
    let prev = 0;
    for (let i = 0; i <= 10; i++) {
      const v = tweenValue(0, 1000, i / 10);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    expect(tweenValue(1000, 0, 0.5)).toBeLessThan(1000);
    expect(tweenValue(1000, 0, 0.5)).toBeGreaterThan(0);
  });
  it("eases out: more than half way at half time", () => {
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });
});

describe("counterDurationMs", () => {
  it("is instant for no change or reduced motion", () => {
    expect(counterDurationMs(0, false)).toBe(0);
    expect(counterDurationMs(500_000, true)).toBe(0);
  });
  it("grows with the delta but is clamped", () => {
    expect(counterDurationMs(1_000, false)).toBeLessThan(counterDurationMs(1_000_000, false));
    expect(counterDurationMs(1e12, false)).toBeLessThanOrEqual(900);
    expect(counterDurationMs(1, false)).toBeGreaterThanOrEqual(260);
  });
});
