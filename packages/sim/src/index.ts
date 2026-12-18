/**
 * @dd/sim — headless balance harness: bot-vs-bot matches on the real engine plus aggregate stats.
 */
import type { BotLevel, Zone } from "@dd/engine";
import { runMatch, seatLevels, type MatchOptions } from "./match";
import { aggregate, type BatchStats, type MatchResult } from "./stats";

export interface BatchOptions extends Omit<MatchOptions, "seed" | "levels" | "forceZone"> {
  games: number;
  /** Seed of the first game; game i uses seed + i. */
  seed?: number;
  levels?: BotLevel[];
  /**
   * Rotate the level line-up by one seat every game so seat advantage and level strength are not
   * confounded. Defaults to true when the levels are mixed.
   */
  rotateLevels?: boolean;
  onProgress?: (done: number, total: number) => void;
  /** Exploit search: one seat (rotating by game: seat g % players) always zones this zone. */
  forceZone?: Zone;
  /** Injectable for tests. */
  runMatch?: (opts: MatchOptions) => MatchResult;
}

export interface BatchResult extends BatchStats {
  results: MatchResult[];
}

export function rotate<T>(xs: T[], by: number): T[] {
  if (xs.length === 0) return xs;
  const k = ((by % xs.length) + xs.length) % xs.length;
  return [...xs.slice(xs.length - k), ...xs.slice(0, xs.length - k)];
}

export function runBatch(opts: BatchOptions): BatchResult {
  const base = seatLevels(opts.players, opts.levels);
  const mixed = new Set(base).size > 1;
  const rotateLevels = opts.rotateLevels ?? mixed;
  const play = opts.runMatch ?? runMatch;
  const startSeed = opts.seed ?? 1;
  const results: MatchResult[] = [];
  for (let g = 0; g < opts.games; g++) {
    results.push(
      play({
        seed: startSeed + g,
        players: opts.players,
        levels: rotateLevels ? rotate(base, g) : base,
        map: opts.map,
        balance: opts.balance,
        fortuneDeck: opts.fortuneDeck,
        maxSteps: opts.maxSteps,
        ...(opts.noPerks ? { noPerks: true } : {}),
        ...(opts.forceZone ? { forceZone: { seat: g % opts.players, zone: opts.forceZone } } : {}),
      }),
    );
    opts.onProgress?.(g + 1, opts.games);
  }
  return { ...aggregate(results), results };
}

export { leaderSeat, runMatch, seatLevels, DEFAULT_MAX_STEPS } from "./match";
export type { MatchOptions } from "./match";
export { aggregate, ci95, leadChangesOf, median, percentile, rate, LEADER_CHECKPOINTS } from "./stats";
export type { BatchStats, Distribution, LevelStat, MatchEndReason, MatchResult, Rate, SeatStat } from "./stats";
export { parseCliArgs, type CliOptions } from "./args";
export { formatComparison, formatReport } from "./format";
export { applyOverrides } from "./overrides";
