/** `pnpm sim -- --games 1000 --players 4 --levels normal,normal,hard,easy --seed 1 [--json]` */
import { parseCliArgs, USAGE } from "./args";
import { formatReport } from "./format";
import { runBatch, seatLevels } from "./index";

function main(argv: string[]): number {
  let opts;
  try {
    opts = parseCliArgs(argv);
  } catch (e) {
    console.error(`sim: ${(e as Error).message}\n\n${USAGE}`);
    return 2;
  }
  if (opts.help) {
    console.log(USAGE);
    return 0;
  }
  const levels = seatLevels(opts.players, opts.levels);
  const rotated = opts.rotate ?? new Set(levels).size > 1;
  const started = performance.now();
  const showProgress = !opts.json && process.stderr.isTTY;
  const batch = runBatch({
    games: opts.games,
    players: opts.players,
    levels,
    seed: opts.seed,
    maxSteps: opts.maxSteps,
    rotateLevels: rotated,
    onProgress: showProgress
      ? (done, total) => {
          if (done % 25 === 0 || done === total) process.stderr.write(`\r${done}/${total} games`);
        }
      : undefined,
  });
  if (showProgress) process.stderr.write("\n");
  const ms = performance.now() - started;
  const { results: _results, ...stats } = batch;
  if (opts.json) {
    console.log(
      JSON.stringify(
        { options: { ...opts, levels, rotate: rotated }, ms: Math.round(ms), stats },
        null,
        2,
      ),
    );
  } else {
    console.log(formatReport(stats, { levels, seed: opts.seed, rotated, ms }));
  }
  return stats.maxStepsHit > 0 ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
