import { describe, expect, it } from "vitest";
import { DPR_FLOOR, DPR_FLOOR_SLOW, probeVerdict } from "./quality";

const frames = (ms: number, n = 120) => Array.from({ length: n }, () => ms);

describe("auto quality probe", () => {
  it("keeps full quality on a smooth device", () => {
    expect(probeVerdict(frames(16.7), 2)).toMatchObject({ tier: null, dprFloor: null });
  });
  it("drops effects (not sharpness) when moderately slow", () => {
    expect(probeVerdict(frames(25), 2)).toMatchObject({ tier: 1, dprFloor: null });
  });
  it("also lowers the DPR floor, but never below readable, when very slow", () => {
    expect(probeVerdict(frames(45), 2)).toMatchObject({ tier: 1, dprFloor: DPR_FLOOR_SLOW });
    // Below ~1.75x a 3x phone screen looks blurry (regressed twice).
    expect(DPR_FLOOR_SLOW).toBeGreaterThanOrEqual(1.75);
    expect(DPR_FLOOR).toBeGreaterThanOrEqual(2);
  });
  it("ignores too few samples, LOW_FX and hitches", () => {
    expect(probeVerdict(frames(45, 5), 2).tier).toBeNull();
    expect(probeVerdict(frames(45), 0)).toMatchObject({ tier: null, dprFloor: null });
    const hitchy = [...frames(16, 100), ...frames(400, 30)];
    expect(probeVerdict(hitchy, 2).tier).toBeNull();
  });
});
