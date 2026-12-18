/** CLI argument parsing for `pnpm sim` (node:util parseArgs, no deps). */
import { parseArgs } from "node:util";
import type { BotLevel, Zone } from "@dd/engine";
import { maps } from "@dd/content";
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
  /** Run 2, 3 and 4 players and print one side-by-side table (with `--set`: default vs variant). */
  compare: boolean;
  /** Balance overrides, `key=value` (see overrides.ts). */
  set: string[];
  help: boolean;
  /** Exploit search: one rotating seat always zones this zone. */
  forceZone?: Zone;
  /** City mode: bots take no mayor perk. */
  noPerks?: boolean;
  /** Map id from @dd/content `maps` (default: the launch map). */
  map?: string;
}

export const USAGE = `Usage: pnpm sim -- [options]

  --games <n>        number of games (default 200)
  --players <n>      players per game, 2-4 (default 4)
  --levels <list>    comma-separated bot levels per seat: easy,normal,hard (default normal)
  --seed <n>         seed of the first game; game i uses seed+i (default 1)
  --max-steps <n>    per-game safety cap on actions (default ${DEFAULT_MAX_STEPS})
  --no-rotate        keep levels on fixed seats (default: rotate when levels are mixed)
  --compare          run 2, 3 and 4 players and print one side-by-side table; with --set,
                     each player count gets a "default" and a "variant" column
  --set <k=v>        override a balance field (repeatable; JSON values), e.g.
                     --set maxLevelOnPurchase=3 --set 2.groupMonopolyCount=2
                     --set 'lateTollEscalation={"startRound":18,"perRound":0.1}'
  --force-zone <z>   exploit search: one seat (rotating by game) always zones z
                     (residential, commercial, industrial, civic) and never rezones
  --no-perks         city mode: bots take no mayor perk (default: the perk of their personality)
  --map <id>         board map id (${maps.map((m) => m.id).join(", ")}; default ${maps[0]!.id})
  --json             print machine-readable JSON instead of a table
  -h, --help         show this help`;

const ZONE_NAMES: readonly Zone[] = ["residential", "commercial", "industrial", "civic"];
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
      compare: { type: "boolean", default: false },
      set: { type: "string", multiple: true },
      "force-zone": { type: "string" },
      "no-perks": { type: "boolean" },
      map: { type: "string" },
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
  const forceZone = values["force-zone"];
  if (forceZone !== undefined && !ZONE_NAMES.includes(forceZone as Zone))
    throw new Error(`unknown zone "${forceZone}" (expected ${ZONE_NAMES.join(", ")})`);
  const map = values.map;
  if (map !== undefined && !maps.some((m) => m.id === map))
    throw new Error(`unknown map "${map}" (expected ${maps.map((m) => m.id).join(", ")})`);
  const players = int("players", values.players, 4, 2, 4);
  if (levels.length > players && !values.compare)
    throw new Error(`--levels lists ${levels.length} levels for ${players} players`);

  return {
    games: int("games", values.games, 200, 1),
    players,
    levels: levels as BotLevel[],
    seed: int("seed", values.seed, 1, 0),
    maxSteps: int("max-steps", values["max-steps"], DEFAULT_MAX_STEPS, 1),
    json: values.json ?? false,
    rotate: values["no-rotate"] ? false : values.rotate ? true : undefined,
    compare: values.compare ?? false,
    set: values.set ?? [],
    help: values.help ?? false,
    ...(forceZone ? { forceZone: forceZone as Zone } : {}),
    ...(map ? { map } : {}),
    ...(values["no-perks"] ? { noPerks: true } : {}),
  };
}
