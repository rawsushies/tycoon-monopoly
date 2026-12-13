/** Read-only rule calculations (costs, tolls, worth, board geometry). */
import { playerById, tileAt } from "./state";
import type { GameState, PlayerId, TileIndex } from "./types";

/** Side ("line") 0..3 a tile belongs to, or null for corners / invalid tiles. */
export function sideOf(state: GameState, tile: TileIndex): number | null {
  if (!tileAt(state, tile)) return null;
  const L = state.map.sideLength;
  if (tile % L === 0) return null;
  return Math.floor(tile / L);
}

/**
 * Cost to go from `fromLevel` (-1 = unowned) to `toLevel`.
 * Each level's cost is rounded individually so the per-level `built` events add up exactly
 * to this total. Invalid requests (not a property, resort above level 0, out of range) cost Infinity.
 */
export function buildCost(state: GameState, tile: TileIndex, fromLevel: number, toLevel: number): number {
  const def = tileAt(state, tile);
  if (!def || (def.kind !== "city" && def.kind !== "resort")) return Infinity;
  const maxLevel = def.kind === "resort" ? 0 : state.balance.buildCostMultipliers.length - 1;
  if (!Number.isInteger(fromLevel) || !Number.isInteger(toLevel) || fromLevel < -1 || toLevel > maxLevel) return Infinity;
  let total = 0;
  for (let l = fromLevel + 1; l <= toLevel; l++) total += levelCost(state, def.price, l);
  return total;
}

export function levelCost(state: GameState, price: number, level: number): number {
  return Math.round(price * (state.balance.buildCostMultipliers[level] ?? Infinity));
}

/** Highest level in (from, cap] whose cost from `from` is ≤ cash; `from` if none is affordable. */
export function maxAffordableLevel(state: GameState, tile: TileIndex, from: number, cap: number, cash: number): number {
  let best = from;
  for (let l = from + 1; l <= cap; l++) if (buildCost(state, tile, from, l) <= cash) best = l;
  return best;
}

/** Toll a visitor would pay on `tile` right now (0 if unowned / owner bankrupt / not a property). */
export function tollFor(state: GameState, tile: TileIndex): number {
  const def = tileAt(state, tile);
  const prop = state.properties[tile];
  if (!def || !prop) return 0;
  const owner = playerById(state, prop.owner);
  if (!owner || owner.bankrupt) return 0;
  const b = state.balance;
  if (def.kind === "city") {
    const gala = state.galaTile === tile ? b.galaMultiplier : 1;
    return Math.round(def.price * (b.tollMultipliers[prop.level] ?? 0) * gala);
  }
  if (def.kind === "resort") {
    const count = Object.keys(state.properties).filter(
      (k) => state.properties[Number(k)]!.owner === owner.id && tileAt(state, Number(k))?.kind === "resort",
    ).length;
    const mults = b.resortTollMultipliers;
    // More resorts than multipliers: use the last (highest) one.
    const m = mults[Math.min(count, mults.length) - 1] ?? 0;
    return Math.round(def.price * m);
  }
  return 0;
}

export function takeoverPrice(state: GameState, tile: TileIndex): number {
  const prop = state.properties[tile];
  return prop ? Math.round(state.balance.takeoverMultiplier * prop.value) : Infinity;
}

/** Cash + sum of property values. */
export function netWorth(state: GameState, playerId: PlayerId): number {
  const p = playerById(state, playerId);
  if (!p) return 0;
  let total = p.cash;
  for (const prop of Object.values(state.properties)) if (prop.owner === playerId) total += prop.value;
  return total;
}
