/**
 * `pnpm sim -- --games 1000 --players 4 --levels normal,normal,hard,easy --seed 1 [--json]`
 * `pnpm sim -- --games 2000 --compare [--set maxLevelOnPurchase=3]`
 */
import { defaultBalance, maps } from "@dd/content";
import type { BalanceConfig } from "@dd/engine";
import { parseCliArgs, USAGE, type CliOptions } from "./args";
import { formatComparison, formatReport } from "./format";
import { runBatch, seatLevels } from "./index";
import { applyOverrides } from "./overrides";
import type { BatchStats } from "./stats";

function batch(opts: CliOptions, players: number, balance: BalanceConfig, label: string, progress: boolean): BatchStats {
  // In compare mode, a level list longer than the player count is cut to fit.
  const levels = seatLevels(players, opts.levels.slice(0, players));
  const rotated = opts.rotate ?? new Set(levels).size > 1;
  const res = runBatch({
    games: opts.games,
    players,
    levels,
    seed: opts.seed,
    maxSteps: opts.maxSteps,
    rotateLevels: rotated,
    balance,
    forceZone: opts.forceZone,
    noPerks: opts.noPerks,
    map: maps.find((m) => m.id === opts.map),
    onProgress: progress
      ? (done, total) => {
          if (done % 50 === 0 || done === total) process.stderr.write(`\r${label}: ${done}/${total} games`);
        }
      : undefined,
  });
  if (progress) process.stderr.write("\n");
  const { results: _results, ...stats } = res;
  return stats;
}

function main(argv: string[]): number {
  let opts: CliOptions;
  let variant: BalanceConfig;
  try {
    opts = parseCliArgs(argv);
    variant = applyOverrides(defaultBalance, opts.set);
  } catch (e) {
    console.error(`sim: ${(e as Error).message}\n\n${USAGE}`);
    return 2;
  }
  if (opts.help) {
    console.log(USAGE);
    return 0;
  }
  const progress = !opts.json && process.stderr.isTTY;
  const started = performance.now();

  if (opts.compare) {
    const columns: { label: string; stats: BatchStats }[] = [];
    for (const players of [2, 3, 4]) {
      if (opts.set.length > 0) {
        columns.push({ label: `${players}p default`, stats: batch(opts, players, defaultBalance, `${players}p default`, progress) });
        columns.push({ label: `${players}p variant`, stats: batch(opts, players, variant, `${players}p variant`, progress) });
      } else {
        columns.push({ label: `${players}p`, stats: batch(opts, players, defaultBalance, `${players}p`, progress) });
      }
    }
    const ms = Math.round(performance.now() - started);
    if (opts.json) {
      console.log(JSON.stringify({ options: opts, ms, columns }, null, 2));
    } else {
      const levels = opts.levels.join(",");
      console.log(
        `Dice Dynasty sim — compare, ${opts.games} games per column, levels [${levels}], seeds ${opts.seed}..${opts.seed + opts.games - 1}` +
          (opts.set.length ? `, variant: ${opts.set.join(" ")}` : "") +
          `, ${(ms / 1000).toFixed(1)}s\n`,
      );
      console.log(formatComparison(columns));
    }
    return columns.some((c) => c.stats.maxStepsHit > 0) ? 1 : 0;
  }

  const levels = seatLevels(opts.players, opts.levels);
  const rotated = opts.rotate ?? new Set(levels).size > 1;
  const stats = batch(opts, opts.players, variant, "sim", progress);
  const ms = performance.now() - started;
  if (opts.json) {
    console.log(JSON.stringify({ options: { ...opts, levels, rotate: rotated }, ms: Math.round(ms), stats }, null, 2));
  } else {
    console.log(formatReport(stats, { levels, seed: opts.seed, rotated, ms }));
  }
  return stats.maxStepsHit > 0 ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
