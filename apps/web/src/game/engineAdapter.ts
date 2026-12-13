/**
 * The ONLY module that talks to @dd/engine and @dd/bots. Everything else in the UI goes
 * through here.
 */
import * as engine from "@dd/engine";
import * as bots from "@dd/bots";
import { defaultBalance, fortuneDeck, sunnyMetro } from "@dd/content";
import type { Action, ApplyResult, BotLevel, GameState, PlayerId, PlayerSetup, TileIndex } from "@dd/engine";

/** Kept for the debug snapshot (`window.__dd`) and tests; the engine is always real now. */
export const ENGINE_READY = true;

export function createMatch(seed: number, players: PlayerSetup[]): GameState {
  return engine.createGame({ seed, map: sunnyMetro, balance: defaultBalance, fortuneDeck, players });
}

export const applyAction = (state: GameState, action: Action): ApplyResult => engine.applyAction(state, action);
export const legalActions = (state: GameState): Action[] => engine.getLegalActions(state);
export const tollFor = (state: GameState, tile: TileIndex): number => engine.tollFor(state, tile);
export const netWorth = (state: GameState, playerId: PlayerId): number => engine.netWorth(state, playerId);
export const buildCost = (state: GameState, tile: TileIndex, fromLevel: number, toLevel: number): number =>
  engine.buildCost(state, tile, fromLevel, toLevel);
export const sideOf = (state: GameState, tile: TileIndex): number | null => engine.sideOf(state, tile);

export function takeoverPrice(state: GameState, tile: TileIndex): number | null {
  const prop = state.properties[tile];
  const def = state.map.tiles[tile];
  if (!prop || def?.kind !== "city" || prop.level >= state.balance.landmarkLevel) return null;
  return Math.round(prop.value * state.balance.takeoverMultiplier);
}

// ─── Bots ───────────────────────────────────────────────────────────────────

export const BOTS_READY = true;

export function chooseBotAction(state: GameState, level: BotLevel): Action {
  return bots.chooseAction(state, legalActions(state), { level });
}

export function botDelayMs(level: BotLevel): number {
  return bots.botDelayMs(level);
}
