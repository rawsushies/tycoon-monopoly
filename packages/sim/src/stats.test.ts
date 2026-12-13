import type { BotLevel } from "@dd/engine";
import { describe, expect, it } from "vitest";
import { formatReport } from "./format";
import { rotate, runBatch } from "./index";
import type { MatchOptions } from "./match";
import { aggregate, median, type MatchEndReason, type MatchResult } from "./stats";

function fake(
  seat: number | null,
  reason: MatchEndReason,
  rounds: number,
  levels: BotLevel[],
  steps = 100,
): MatchResult {
  return {
    seed: 0,
    winner: seat === null ? null : { seat, playerId: `p${seat}`, level: levels[seat]! },
    reason,
    rounds,
    steps,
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
