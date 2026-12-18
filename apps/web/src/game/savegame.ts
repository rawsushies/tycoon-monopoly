/**
 * Save & resume. A match is stored as its starting config plus every applied action; resuming
 * replays the actions through the (deterministic) engine. Only data the client already has
 * locally is stored.
 */
import type { Action, GameEvent, GameState, PlayerSetup } from "@dd/engine";
import { defaultBalance } from "@dd/content";
import { applyAction, createMatch, MAPS } from "./engineAdapter";

export const SAVE_KEY = "dice-dynasty:save:v1";
const VERSION = 1;

export interface SaveRecord {
  seed: number;
  mapId: string;
  players: PlayerSetup[];
  actions: Action[];
}

interface SaveFile extends SaveRecord {
  v: number;
  /** Which balance table the match was played with; a retune makes old saves incompatible. */
  balance: string;
  /** Final round and cash, checked after replay so a silently diverging replay is rejected. */
  check: { round: number; cash: number[] };
}

/** Small stable hash (FNV-1a) of the balance table. */
function hashText(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
let balanceId: string | null = null;
export const balanceFingerprint = (): string => (balanceId ??= `default:${hashText(JSON.stringify(defaultBalance))}`);

export function newRecord(state: GameState, mapId: string): SaveRecord {
  return {
    seed: state.seed,
    mapId,
    players: state.players.map((p) => {
      const out: PlayerSetup = { id: p.id, name: p.name, color: p.color, isBot: p.isBot };
      if (p.botLevel) out.botLevel = p.botLevel;
      if (p.perk) out.perk = p.perk;
      return out;
    }),
    actions: [],
  };
}

export function serializeSave(record: SaveRecord, state: GameState): string {
  const file: SaveFile = { v: VERSION, balance: balanceFingerprint(), ...record, check: { round: state.round, cash: state.players.map((p) => p.cash) } };
  return JSON.stringify(file);
}

export type ParsedSave = { ok: true; save: SaveFile } | { ok: false; error: string };

export function parseSave(text: string | null): ParsedSave | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "unreadable" };
  }
  const o = raw as Partial<SaveFile> | null;
  if (!o || typeof o !== "object") return { ok: false, error: "unreadable" };
  if (o.v !== VERSION) return { ok: false, error: "old version" };
  if (o.balance !== balanceFingerprint()) return { ok: false, error: "rules changed" };
  if (typeof o.seed !== "number" || typeof o.mapId !== "string" || !MAPS.some((m) => m.id === o.mapId)) return { ok: false, error: "unknown map" };
  if (!Array.isArray(o.players) || o.players.length < 2 || !Array.isArray(o.actions)) return { ok: false, error: "unreadable" };
  if (!o.check || typeof o.check.round !== "number" || !Array.isArray(o.check.cash)) return { ok: false, error: "unreadable" };
  return { ok: true, save: o as SaveFile };
}

export type ReplayResult = { ok: true; state: GameState; record: SaveRecord } | { ok: false; error: string };

/**
 * Rebuilds the match: same seed + same actions ⇒ same state. `onStep` sees every intermediate
 * state and its events (used to rebuild the net-worth history).
 */
export function replaySave(save: SaveFile, onStep?: (state: GameState, events: GameEvent[]) => void): ReplayResult {
  let state: GameState;
  try {
    state = createMatch(save.seed, save.players, save.mapId);
  } catch {
    return { ok: false, error: "bad setup" };
  }
  onStep?.(state, []);
  for (const action of save.actions) {
    const result = applyAction(state, action);
    if (!result.ok) return { ok: false, error: "replay diverged" };
    state = result.state;
    onStep?.(state, result.events);
  }
  if (state.phase.type === "gameOver") return { ok: false, error: "match already over" };
  if (state.round !== save.check.round || state.players.some((p, i) => p.cash !== save.check.cash[i])) return { ok: false, error: "replay diverged" };
  return { ok: true, state, record: { seed: save.seed, mapId: save.mapId, players: save.players, actions: [...save.actions] } };
}

// ─── Storage (private mode / quota errors are ignored: saving is a nicety) ───

export function readSaveText(): string | null {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

export function writeSave(record: SaveRecord, state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, serializeSave(record, state));
  } catch {
    // ignore
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

/** Round of the stored match for the title screen, or null when there is none / it is corrupt. */
export function peekSaveRound(): number | null {
  const parsed = parseSave(readSaveText());
  return parsed?.ok ? parsed.save.check.round : null;
}

/** True when a save exists but cannot be used (title screen discards it with a toast). */
export function saveIsBroken(): boolean {
  const parsed = parseSave(readSaveText());
  return parsed !== null && !parsed.ok;
}
