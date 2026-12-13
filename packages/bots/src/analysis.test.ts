import { describe, expect, it } from "vitest";
import {
  acquisitionDelta,
  boardInfo,
  buildCostOf,
  completesSet,
  diceDistribution,
  lossOnRelease,
  maxRivalToll,
  maxRivalTollInReach,
  netWorthOf,
  sideOfTile,
  tollAt,
  tollFor,
  winDistance,
} from "./analysis";
import { makeState } from "./testFixtures";

describe("board structure", () => {
  it("indexes groups, sides and resorts of the launch map", () => {
    const s = makeState();
    const info = boardInfo(s.map);
    expect(info.n).toBe(32);
    expect(info.groups.get("mint")).toEqual([1, 2]);
    expect(info.groups.get("royal")).toEqual([28, 30, 31]);
    expect(info.resorts).toEqual([5, 13, 21, 29]);
    expect(info.sides[0]).toEqual([1, 2, 4, 5, 6, 7]);
    expect(sideOfTile(s.map, 8)).toBeNull();
    expect(sideOfTile(s.map, 9)).toBe(1);
  });
});

describe("money helpers", () => {
  it("computes build costs from the multipliers", () => {
    const s = makeState();
    expect(buildCostOf(s, 1, -1, 0)).toBe(100_000);
    expect(buildCostOf(s, 1, -1, 2)).toBe(250_000);
    expect(buildCostOf(s, 1, 3, 4)).toBe(200_000);
  });

  it("computes city, gala and resort tolls", () => {
    const s = makeState({ owned: { 1: [1, 2], 5: [1, 0], 13: [1, 0], 31: [2, 4] }, galaTile: 1 });
    expect(tollAt(s, 1)).toBe(100_000 * 1.4 * 2);
    expect(tollAt(s, 5)).toBe(200_000 * 1.0); // two resorts owned
    expect(tollAt(s, 31)).toBe(450_000 * 4);
    expect(tollFor(s, 1, "p1")).toBe(0);
    expect(maxRivalToll(s, "p0")).toBe(1_800_000);
    expect(maxRivalTollInReach(s, "p0", 0)).toBe(200_000); // tile 1 is one step away: unreachable
  });

  it("ignores properties of bankrupt owners", () => {
    const s = makeState({ owned: { 1: [1, 2] }, players: [{}, { bankrupt: true }] });
    expect(tollAt(s, 1)).toBe(0);
    expect(netWorthOf(s, "p1")).toBe(0);
  });
});

describe("dice distribution", () => {
  it("is the 2d6 triangle and sums to 1", () => {
    const d = diceDistribution();
    expect(d[7]).toBeCloseTo(6 / 36);
    expect(d[2]).toBeCloseTo(1 / 36);
    expect(d.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it("shifts mass towards the bias and stays normalised", () => {
    const high = diceDistribution("high", 0.5);
    expect(high.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(high[10]!).toBeGreaterThan(diceDistribution()[10]!);
    expect(high[4]!).toBeLessThan(diceDistribution()[4]!);
    expect(diceDistribution("odd", 0)).toEqual(diceDistribution());
  });
});

describe("win-condition analysis", () => {
  it("detects set completion and winning acquisitions", () => {
    // p0: mint + sky complete, owns 17 of lemon → 18 completes the third group.
    const s = makeState({ owned: { 1: [0, 0], 2: [0, 0], 9: [0, 0], 10: [0, 0], 17: [0, 0] } });
    expect(winDistance(s, "p0")).toBe(1);
    expect(completesSet(s, "p0", 18)).toBe(true);
    const d = acquisitionDelta(s, "p0", 18);
    expect(d.wins).toBe(true);
    expect(acquisitionDelta(s, "p0", 20).wins).toBe(false);
  });

  it("values blocking a rival close to a line monopoly", () => {
    const s = makeState({ owned: { 1: [1, 0], 2: [1, 0], 4: [1, 0], 5: [1, 0], 6: [1, 0] } });
    expect(winDistance(s, "p1")).toBe(1);
    const blockLast = acquisitionDelta(s, "p0", 7);
    const elsewhere = acquisitionDelta(s, "p0", 20);
    expect(blockLast.blockGain).toBeGreaterThan(500);
    expect(elsewhere.blockGain).toBeLessThan(blockLast.blockGain / 20);
  });

  it("treats rival landmarks as unreachable", () => {
    const s = makeState({ owned: { 1: [1, 4], 2: [0, 0] } });
    expect(acquisitionDelta(s, "p0", 4).completesSet).toBe(false);
    expect(lossOnRelease(s, "p0", 2)).toBeGreaterThanOrEqual(0);
  });
});
