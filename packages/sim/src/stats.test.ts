import type { BotLevel } from "@dd/engine";
import { describe, expect, it } from "vitest";
import { formatReport } from "./format";
import { rotate, runBatch } from "./index";
import type { MatchOptions } from "./match";
import { formatComparison } from "./format";
import { applyOverrides } from "./overrides";
import { defaultBalance } from "@dd/content";
import { aggregate, ci95, leadChangesOf, median, percentile, rate, type MatchEndReason, type MatchResult } from "./stats";

function fake(
  seat: number | null,
  reason: MatchEndReason,
  rounds: number,
  levels: BotLevel[],
  steps = 100,
  extra: Partial<MatchResult> = {},
): MatchResult {
  return {
    seed: 0,
    winner: seat === null ? null : { seat, playerId: `p${seat}`, level: levels[seat]! },
    reason,
    rounds,
    steps,
    turns: steps / 2,
    landmarks: 0,
    takeovers: 0,
    luckUsed: 0,
    leaders: [],
    ...extra,
    finalNetWorths: levels.map((_, i) => (i === seat ? 5_000_000 : 1_000_000)),
    levels,
  };
}

describe("aggregate", () => {
  const L4: BotLevel[] = ["normal", "normal", "hard", "easy"];
  const results = [
    fake(0, "turnLimit", 30, L4, 200),
    fake(0, "groupMonopoly", 12, L4, 80),
    fake(2, "turnLimit", 30, L4, 220),
    fake(null, "maxSteps", 40, L4, 1000),
  ];
  const s = aggregate(results);

  it("computes round and step stats", () => {
    expect(s.games).toBe(4);
    expect(s.players).toBe(4);
    expect(s.rounds).toEqual({ avg: 28, median: 30, min: 12, max: 40 });
    expect(s.avgSteps).toBe(375);
    expect(s.maxStepsHit).toBe(1);
    expect(s.avgWinnerNetWorth).toBe(5_000_000);
  });

  it("computes win-reason distribution in %", () => {
    expect(s.winReasons).toEqual({ turnLimit: 50, groupMonopoly: 25, maxSteps: 25 });
    expect(Object.keys(s.winReasons)[0]).toBe("turnLimit"); // most common first
  });

  it("computes win rate by seat and by level", () => {
    expect(s.seats.map((x) => x.wins)).toEqual([2, 0, 1, 0]);
    expect(s.seats[0]!.winPct).toBe(50);
    const byLevel = Object.fromEntries(s.levels.map((l) => [l.level, l]));
    expect(byLevel.normal).toMatchObject({ seats: 8, wins: 2, winPct: 25 });
    expect(byLevel.hard).toMatchObject({ seats: 4, wins: 1, winPct: 25 });
    expect(byLevel.easy).toMatchObject({ seats: 4, wins: 0, winPct: 0 });
  });

  it("handles an empty batch", () => {
    const e = aggregate([]);
    expect(e.games).toBe(0);
    expect(e.rounds.avg).toBe(0);
    expect(e.seats).toEqual([]);
  });

  it("median handles even and odd lengths", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBe(0);
  });

  it("formats a readable report", () => {
    const text = formatReport(s, { levels: L4, seed: 1, rotated: true });
    expect(text).toMatch(/4 games, 4 players/);
    expect(text).toMatch(/turnLimit\s+50%/);
    expect(text).toMatch(/hard\s+4\s+1\s+25%/);
  });
});

describe("runBatch (injected match runner)", () => {
  it("runs consecutive seeds and rotates mixed levels across seats", () => {
    const calls: MatchOptions[] = [];
    const batch = runBatch({
      games: 4,
      seed: 10,
      players: 4,
      levels: ["hard", "normal", "normal", "normal"],
      runMatch: (o) => {
        calls.push(o);
        const levels = o.levels!;
        return fake(levels.indexOf("hard"), "turnLimit", 30, levels);
      },
    });
    expect(calls.map((c) => c.seed)).toEqual([10, 11, 12, 13]);
    expect(calls.map((c) => c.levels!.indexOf("hard"))).toEqual([0, 1, 2, 3]);
    expect(batch.seats.map((x) => x.wins)).toEqual([1, 1, 1, 1]);
    expect(batch.levels.find((l) => l.level === "hard")).toMatchObject({ wins: 4, winPct: 100 });
    expect(batch.results).toHaveLength(4);
  });

  it("does not rotate uniform line-ups unless asked, and cycles short level lists", () => {
    const seen: string[] = [];
    runBatch({
      games: 2,
      players: 3,
      levels: ["easy"],
      runMatch: (o) => {
        seen.push(o.levels!.join(","));
        return fake(0, "bankruptcy", 5, o.levels!);
      },
    });
    expect(seen).toEqual(["easy,easy,easy", "easy,easy,easy"]);
  });

  it("rotate shifts right", () => {
    expect(rotate([1, 2, 3], 1)).toEqual([3, 1, 2]);
    expect(rotate([1, 2, 3], 3)).toEqual([1, 2, 3]);
    expect(rotate([], 2)).toEqual([]);
  });
});

describe("phase 2 metrics", () => {
  const L2: BotLevel[] = ["normal", "normal"];
  const games = [
    // Leader after round 10 (seat 0) wins; one lead change (1 → 0) along the way.
    fake(0, "turnLimit", 30, L2, 100, { leaders: [1, ...Array(29).fill(0)], landmarks: 2, takeovers: 1, luckUsed: 3 }),
    // Leader after round 10 (seat 0) loses to seat 1.
    fake(1, "groupMonopoly", 12, L2, 100, { leaders: Array(11).fill(0) }),
    // Too short to have a round-10 leader.
    fake(0, "bankruptcy", 5, L2, 100, { leaders: [0, 0, 0, 0] }),
  ];
  const s = aggregate(games);

  it("counts lead changes including the final winner", () => {
    expect(games.map(leadChangesOf)).toEqual([1, 1, 0]);
    expect(s.leadChanges).toEqual({ avg: 0.7, median: 1 });
  });

  it("computes P(win | leader at round k) over games that completed round k", () => {
    expect(s.leaderWins[10]).toMatchObject({ pct: 50, n: 2 });
    expect(s.leaderWins[5]).toMatchObject({ pct: 50, n: 2 });
    expect(s.leaderWins[20]).toMatchObject({ pct: 100, n: 1 });
  });

  it("reports landmark / takeover / luck rates and the turn-limit margin", () => {
    expect(s.landmarksPerGame).toBe(0.67);
    expect(s.landmarkGames).toMatchObject({ pct: 33.3, n: 3 });
    expect(s.takeoversPerGame).toBe(0.33);
    expect(s.luckPerGame).toBe(1);
    // fake(): winner 5M vs 1M → 80% margin.
    expect(s.turnLimitMarginPct).toBe(80);
    expect(s.turnLimitClose).toMatchObject({ pct: 0, n: 1 });
    expect(s.turns).toMatchObject({ median: 50, p90: 50 });
  });

  it("95% confidence intervals use the normal approximation", () => {
    expect(ci95(50, 100)).toBe(9.8);
    expect(ci95(0, 0)).toBe(0);
    expect(rate(25, 100)).toEqual({ pct: 25, ci: 8.5, n: 100 });
    expect(s.winReasonRates.turnLimit).toEqual({ pct: 33.3, ci: 53.3, n: 3 });
    expect(s.seats[0]).toMatchObject({ wins: 2, winPct: 66.7 });
    expect(s.seatSpread).toBe(33.4);
    expect(percentile([5, 1, 4, 2, 3], 0.9)).toBe(5);
  });

  it("formats a side-by-side comparison", () => {
    const text = formatComparison([
      { label: "2p", stats: s },
      { label: "2p again", stats: s },
    ]);
    expect(text.split("\n")[0]).toMatch(/metric\s+2p\s+2p again/);
    expect(text).toMatch(/leader@10 wins\s+50% ±\d/);
    expect(text).toMatch(/turnLimit\s+33.3% ±53.3/);
  });
});

describe("applyOverrides", () => {
  it("sets top-level and per-player-count fields from JSON values", () => {
    const before = structuredClone(defaultBalance);
    const b = applyOverrides(defaultBalance, [
      "maxLevelOnPurchase=3",
      'lateTollEscalation={"startRound":18,"perRound":0.1}',
      "2.groupMonopolyCount=2",
      "startLandingFreeUpgrade=true",
    ]);
    expect(b.maxLevelOnPurchase).toBe(3);
    expect(b.lateTollEscalation).toEqual({ startRound: 18, perRound: 0.1 });
    expect(b.byPlayerCount?.[2]?.groupMonopolyCount).toBe(2);
    expect(b.startLandingFreeUpgrade).toBe(true);
    expect(defaultBalance).toEqual(before); // never mutated
  });

  it("sets nested city fields without touching the original", () => {
    const before = structuredClone(defaultBalance);
    const b = applyOverrides(defaultBalance, ["city.civicDistrictBonus=0.7", "city.zones.civic.happiness=9"]);
    expect(b.city?.civicDistrictBonus).toBe(0.7);
    expect(b.city?.zones.civic.happiness).toBe(9);
    expect(b.city?.zones.residential).toEqual(defaultBalance.city?.zones.residential);
    expect(defaultBalance).toEqual(before);
    expect(() => applyOverrides(defaultBalance, ["city.nope.x=1"])).toThrow(/bad key/);
  });

  it("rejects malformed overrides", () => {
    expect(() => applyOverrides(defaultBalance, ["nonsense"])).toThrow(/key=value/);
    expect(() => applyOverrides(defaultBalance, ["a.b.c=1"])).toThrow(/bad key/);
  });
});
