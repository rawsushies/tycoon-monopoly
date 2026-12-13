/** CLI argument parsing for `pnpm sim` (node:util parseArgs, no deps). */
import { parseArgs } from "node:util";
import type { BotLevel } from "@dd/engine";
import { DEFAULT_MAX_STEPS } from "./match";

export interface CliOptions {
  games: number;
  players: number;
  levels: BotLevel[];
  seed: number;
  maxSteps: number;
  json: boolean;
  /** undefined = default (rotate when mixed). */
  rotate: boolean | undefined;
  help: boolean;
}

export const USAGE = `Usage: pnpm sim -- [options]

  --games <n>        number of games (default 200)
  --players <n>      players per game, 2-4 (default 4)
  --levels <list>    comma-separated bot levels per seat: easy,normal,hard (default normal)
  --seed <n>         seed of the first game; game i uses seed+i (default 1)
  --max-steps <n>    per-game safety cap on actions (default ${DEFAULT_MAX_STEPS})
  --no-rotate        keep levels on fixed seats (default: rotate when levels are mixed)
  --json             print machine-readable JSON instead of a table
  -h, --help         show this help`;

const LEVELS: readonly BotLevel[] = ["easy", "normal", "hard"];

function int(
  name: string,
  raw: string | undefined,
  fallback: number,
  min: number,
  max = Number.MAX_SAFE_INTEGER,
): number {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`--${name} must be an integer between ${min} and ${max} (got "${raw}")`);
  }
  return n;
}

export function parseCliArgs(argv: string[]): CliOptions {
  // `pnpm sim -- --games 5` forwards a literal "--"; drop it.
  const args = argv.filter((a) => a !== "--");
  const { values } = parseArgs({
    args,
    strict: true,
    allowPositionals: false,
    options: {
      games: { type: "string" },
      players: { type: "string" },
      levels: { type: "string" },
      seed: { type: "string" },
      "max-steps": { type: "string" },
      json: { type: "boolean", default: false },
      rotate: { type: "boolean" },
      "no-rotate": { type: "boolean" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  const levels = (values.levels ?? "normal")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  for (const l of levels) {
    if (!LEVELS.includes(l as BotLevel))
      throw new Error(`unknown bot level "${l}" (expected ${LEVELS.join(", ")})`);
  }
  const players = int("players", values.players, 4, 2, 4);
  if (levels.length > players)
    throw new Error(`--levels lists ${levels.length} levels for ${players} players`);

  return {
    games: int("games", values.games, 200, 1),
    players,
    levels: levels as BotLevel[],
    seed: int("seed", values.seed, 1, 0),
    maxSteps: int("max-steps", values["max-steps"], DEFAULT_MAX_STEPS, 1),
    json: values.json ?? false,
    rotate: values["no-rotate"] ? false : values.rotate ? true : undefined,
    help: values.help ?? false,
  };
}
