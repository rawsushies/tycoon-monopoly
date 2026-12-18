import type { BotLevel, PerkId, PlayerSetup } from "@dd/engine";
import { BOT_LEVELS, SEAT_NAMES, seatColor } from "./constants";
import { botPerk, isPerkId } from "./engineAdapter";

export interface MatchSetup {
  playerName: string;
  /** One entry per bot seat (1–3). */
  bots: BotLevel[];
  /** Empty string = random seed. */
  seed: string;
  /** Id of a map from `maps` in @dd/content; unknown ids fall back to the first map. */
  mapId?: string;
  /** Your mayor perk (bots take the perk of their personality). */
  perk?: PerkId;
  /** No mayor perks for anyone (Daily City: the same city for everyone). */
  noPerks?: boolean;
}

export const DEFAULT_SETUP: MatchSetup = { playerName: "You", bots: ["normal", "normal", "normal"], seed: "", perk: "planner" };
const STORAGE_KEY = "dice-dynasty:setup:v1";

function isBotLevel(value: unknown): value is BotLevel {
  return typeof value === "string" && (BOT_LEVELS as string[]).includes(value);
}

/** Validates untrusted JSON into a MatchSetup, falling back to defaults field by field. */
export function parseSetup(raw: unknown): MatchSetup {
  if (typeof raw !== "object" || raw === null) return DEFAULT_SETUP;
  const obj = raw as Record<string, unknown>;
  const playerName =
    typeof obj.playerName === "string" && obj.playerName.trim() ? obj.playerName.slice(0, 16) : DEFAULT_SETUP.playerName;
  const bots = Array.isArray(obj.bots) ? obj.bots.filter(isBotLevel).slice(0, 3) : [];
  const seed = typeof obj.seed === "string" ? obj.seed.slice(0, 12) : "";
  const out: MatchSetup = { playerName, bots: bots.length ? bots : DEFAULT_SETUP.bots, seed, perk: isPerkId(obj.perk) ? obj.perk : DEFAULT_SETUP.perk };
  if (typeof obj.mapId === "string" && obj.mapId) out.mapId = obj.mapId.slice(0, 40);
  return out;
}

export function loadSetup(): MatchSetup {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text ? parseSetup(JSON.parse(text)) : DEFAULT_SETUP;
  } catch {
    return DEFAULT_SETUP;
  }
}

export function saveSetup(setup: MatchSetup): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(setup));
  } catch {
    // Private mode / quota: persistence is a nicety only.
  }
}

/** Turn a seed string into a uint32; numeric strings are used as-is, others hashed. */
export function resolveSeed(seed: string, fallback: () => number = () => Math.floor(Math.random() * 2 ** 31)): number {
  const trimmed = seed.trim();
  if (!trimmed) return fallback();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) >>> 0;
  let h = 2166136261;
  for (let i = 0; i < trimmed.length; i++) h = Math.imul(h ^ trimmed.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Seats for a match. With `seed`, bots take their personality's perk (unless `noPerks`). */
export function playersFromSetup(setup: MatchSetup, seed?: number): PlayerSetup[] {
  const perks = !setup.noPerks;
  const human: PlayerSetup = { id: "p0", name: setup.playerName.trim() || "You", color: seatColor(0), isBot: false };
  if (perks && setup.perk) human.perk = setup.perk;
  const bots = setup.bots.map(
    (level, i): PlayerSetup => ({
      id: `p${i + 1}`,
      name: SEAT_NAMES[i + 1] ?? `Bot ${i + 1}`,
      color: seatColor(i + 1),
      isBot: true,
      botLevel: level,
      ...(perks && seed !== undefined ? { perk: botPerk(seed, i + 1) } : {}),
    }),
  );
  return [human, ...bots];
}
