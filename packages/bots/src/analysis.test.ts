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
  futureTollFactor,
  groupSubsetsFor,
  lineTilesOf,
  salaryFor,
  sideOfTile,
  takeoverPriceOf,
  takeoverable,
  tollAt,
  tollEscalation,
  tollFor,
  underdogOf,
  winDistance,
  winDistances,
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

describe("phase 2 rule mirrors", () => {
  const withBalance = (s: ReturnType<typeof makeState>, b: object) => ({ ...s, balance: { ...s.balance, ...b } });

  it("applies late toll escalation like the engine", () => {
    const base = makeState({ owned: { 1: [1, 1], 5: [1, 0] }, round: 12 });
    const s = withBalance(base, { lateTollEscalation: { startRound: 10, perRound: 0.1 } });
    expect(tollEscalation(s.balance, 9)).toBe(1);
    expect(tollAt(s, 1)).toBe(Math.round(100_000 * 0.6 * 1.3));
    expect(tollAt(s, 5)).toBe(Math.round(200_000 * 0.5 * 1.3));
    expect(futureTollFactor(s, 3)).toBeCloseTo((1.3 + 1.4 + 1.5) / 3);
  });

  it("mirrors the underdog salary", () => {
    const s = withBalance(makeState({ players: [{ cash: 1_000_000 }, {}, {}, {}] }), { underdogSalaryMultiplier: 1.5 });
    expect(underdogOf(s)).toBe("p0");
    expect(salaryFor(s, "p0")).toBe(450_000);
    expect(salaryFor(s, "p1")).toBe(300_000);
    expect(underdogOf(makeState())).toBeNull(); // everyone tied
  });

  it("line tiles follow lineMonopolyCitiesOnly; min tiles shorten the distance", () => {
    const s = makeState({ owned: { 1: [0, 0], 2: [0, 0], 4: [0, 0], 6: [0, 0], 5: [1, 0] } });
    expect(lineTilesOf(s)[0]).toEqual([1, 2, 4, 5, 6, 7]);
    // Phase 1 rule: the rival resort blocks side 0 for good (only other conditions remain).
    expect(winDistances(s, "p0")[1]).toBe(Number.POSITIVE_INFINITY);
    const cities = withBalance(s, { lineMonopolyCitiesOnly: true });
    expect(lineTilesOf(cities)[0]).toEqual([1, 2, 4, 6, 7]);
    expect(winDistances(cities, "p0")[1]).toBe(1);
    expect(completesSet(cities, "p0", 7)).toBe(true);
    const fiveOfSix = withBalance(s, { lineMonopolyMinTiles: 5 });
    expect(winDistances(fiveOfSix, "p0")[1]).toBe(1);
    // With resort takeovers on, the rival resort is contestable again.
    expect(winDistances(withBalance(s, { resortTakeoverMultiplier: 2 }), "p0")[1]).toBe(3);
  });

  it("group monopoly by city count: minimal group sets and distances", () => {
    const s = makeState();
    const subsets = groupSubsetsFor(s.map, 5);
    // Any 2-city group with any 3-city group (4 × 4), or two 3-city groups (6), or three 2-city groups (4).
    expect(subsets).toHaveLength(26);
    // mint complete + peach missing one → distance 1 with minCities 5, 2+ otherwise.
    const near = makeState({ owned: { 1: [0, 0], 2: [0, 0], 4: [0, 0], 6: [0, 0] } });
    expect(winDistances(withBalance(near, { groupMonopolyMinCities: 5 }), "p0")[0]).toBe(1);
    expect(winDistances(near, "p0")[0]).toBe(3);
  });

  it("takeover helpers include resorts only when enabled", () => {
    const s = makeState({ owned: { 5: [1, 0], 1: [1, 2], 2: [1, 4] } });
    expect(takeoverable(s, 1)).toBe(true);
    expect(takeoverable(s, 2)).toBe(false);
    expect(takeoverable(s, 5)).toBe(false);
    const r = withBalance(s, { resortTakeoverMultiplier: 2.5 });
    expect(takeoverable(r, 5)).toBe(true);
    expect(takeoverPriceOf(r, 5)).toBe(500_000);
    expect(takeoverPriceOf(s, 1)).toBe(500_000);
  });
});
