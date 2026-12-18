/**
 * The ONLY module that talks to @dd/engine and @dd/bots. Everything else in the UI goes
 * through here.
 */
import * as engine from "@dd/engine";
import * as bots from "@dd/bots";
import { defaultBalance, fortuneDeck, maps, PERK_IDS, perkEffect, perks } from "@dd/content";
import type { Action, ApplyResult, BotLevel, GameState, MapDef, PerkId, PlayerId, PlayerSetup, TileIndex } from "@dd/engine";

/** Kept for the debug snapshot (`window.__dd`) and tests; the engine is always real now. */
export const ENGINE_READY = true;

/** Every playable map, in menu order. */
export const MAPS: readonly MapDef[] = maps;

/** The map with this id, or the first map when the id is missing or unknown. */
export function mapById(id: string | undefined): MapDef {
  const found = id ? maps.find((m) => m.id === id) : undefined;
  const first = maps[0];
  if (!found && !first) throw new Error("no maps in @dd/content");
  return (found ?? first)!;
}

export function createMatch(seed: number, players: PlayerSetup[], mapId?: string): GameState {
  return engine.createGame({ seed, map: mapById(mapId), balance: defaultBalance, fortuneDeck, players });
}

export const applyAction = (state: GameState, action: Action): ApplyResult => engine.applyAction(state, action);
export const legalActions = (state: GameState): Action[] => engine.getLegalActions(state);
export const tollFor = (state: GameState, tile: TileIndex): number => engine.tollFor(state, tile);
export const netWorth = (state: GameState, playerId: PlayerId): number => engine.netWorth(state, playerId);
export const buildCost = (state: GameState, tile: TileIndex, fromLevel: number, toLevel: number): number =>
  engine.buildCost(state, tile, fromLevel, toLevel);
export const sideOf = (state: GameState, tile: TileIndex): number | null => engine.sideOf(state, tile);

/** Price to take `tile` over right now, or null if it can't be (unowned, landmark, resort rules). */
export function takeoverPrice(state: GameState, tile: TileIndex): number | null {
  return engine.canBeTakenOver(state, tile) ? engine.takeoverPrice(state, tile) : null;
}

// ─── Bots ───────────────────────────────────────────────────────────────────

export const BOTS_READY = true;

export function chooseBotAction(state: GameState, level: BotLevel): Action {
  return bots.chooseAction(state, legalActions(state), { level });
}

export function botDelayMs(level: BotLevel): number {
  return bots.botDelayMs(level);
}

export type Personality = bots.Personality;

/**
 * A bot's personality, which the bots derive from the match seed and the seat. Works before the
 * match exists (setup screen) from just the seed and the player ids.
 */
export function botPersonality(seed: number, playerIds: readonly PlayerId[], playerId: PlayerId): Personality {
  const stub = { seed, players: playerIds.map((id) => ({ id })) } as unknown as GameState;
  return bots.personalityOf(stub, playerId);
}

/** The city-strategy personality of a seat in a live match. */
export const personalityOfPlayer = (state: GameState, playerId: PlayerId): Personality => bots.personalityOf(state, playerId);

export const PERSONALITY_INFO: Record<Personality, { label: string; blurb: string }> = {
  mayor: { label: "Mayor", blurb: "homes & parks" },
  merchant: { label: "Merchant", blurb: "shops first" },
  industrialist: { label: "Industrialist", blurb: "smoky works" },
  shark: { label: "Shark", blurb: "takeovers" },
};

/** The mayor perk a bot takes in `seat` (0 = the human seat) of a match with `seed`. */
export const botPerk = (seed: number, seat: number): PerkId => bots.botPerkFor(seed, seat);

/** Every mayor perk, in picker order, with its one-line effect from the shipping balance. */
export const PERKS: readonly { id: PerkId; name: string; icon: string; effect: string }[] = PERK_IDS.map((id) => ({ ...perks[id], effect: perkEffect(id) }));

export const isPerkId = (v: unknown): v is PerkId => typeof v === "string" && (PERK_IDS as readonly string[]).includes(v);

/** Display data for a perk id (undefined for none). */
export const perkInfo = (id: PerkId | undefined) => (id ? PERKS.find((p) => p.id === id) : undefined);

/** Fee to rezone an owned, zoned parcel, or null when it can't be rezoned at all. */
export const rezoneCost = (state: GameState, tile: TileIndex): number | null => engine.rezoneCost(state, tile);
