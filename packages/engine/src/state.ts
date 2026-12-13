/** Internal helpers shared by the engine modules. A `Ctx` wraps a private, mutable draft of the state. */
import type { GameEvent, GameState, PlayerId, PlayerState, PropertyState, TileDef, TileIndex } from "./types";

export interface Ctx {
  /** Private draft: a copy of the input state that the reducer may mutate freely. */
  s: GameState;
  events: GameEvent[];
}

/**
 * Copy everything the reducer may mutate (players, properties). `map`, `balance` and
 * `fortuneDeck` are shared by reference and never mutated; phase / lastRoll / winner are
 * only ever replaced wholesale.
 */
export function cloneState(s: GameState): GameState {
  const properties: Record<TileIndex, PropertyState> = {};
  for (const [k, v] of Object.entries(s.properties)) properties[Number(k)] = { ...v };
  return { ...s, players: s.players.map((p) => ({ ...p })), properties };
}

export function emit(ctx: Ctx, e: GameEvent): void {
  ctx.events.push(e);
}

export function cur(ctx: Ctx): PlayerState {
  return ctx.s.players[ctx.s.current]!;
}

export function playerById(s: GameState, id: PlayerId): PlayerState | undefined {
  return s.players.find((p) => p.id === id);
}

export function tileAt(s: GameState, tile: TileIndex): TileDef | undefined {
  return Number.isInteger(tile) ? s.map.tiles[tile] : undefined;
}

export function findTile(s: GameState, kind: TileDef["kind"]): TileIndex | null {
  const i = s.map.tiles.findIndex((t) => t.kind === kind);
  return i < 0 ? null : i;
}

/** Tiles owned by `id`, ascending. */
export function ownedTiles(s: GameState, id: PlayerId): TileIndex[] {
  return Object.keys(s.properties)
    .map(Number)
    .filter((t) => s.properties[t]!.owner === id)
    .sort((a, b) => a - b);
}

export function ownedCities(s: GameState, id: PlayerId): TileIndex[] {
  return ownedTiles(s, id).filter((t) => tileAt(s, t)?.kind === "city");
}

export function addCash(ctx: Ctx, p: PlayerState, delta: number, reason: string): void {
  if (delta === 0) return;
  p.cash += delta;
  emit(ctx, { type: "cashChanged", playerId: p.id, delta, reason });
}
