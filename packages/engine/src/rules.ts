/** Read-only rule calculations (costs, tolls, worth, board geometry). */
import { tollEscalationOf } from "./balance";
import { cityTollFactor } from "./city";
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

/**
 * Toll a visitor would pay on `tile` right now (0 if unowned / owner bankrupt / not a property).
 * Includes the gala and the late-game escalation (`lateTollEscalation`); rounded once at the end.
 */
export function tollFor(state: GameState, tile: TileIndex): number {
  const def = tileAt(state, tile);
  const prop = state.properties[tile];
  if (!def || !prop) return 0;
  const owner = playerById(state, prop.owner);
  if (!owner || owner.bankrupt) return 0;
  const b = state.balance;
  const late = tollEscalationOf(state);
  if (def.kind === "city") {
    const gala = state.galaTile === tile ? b.galaMultiplier : 1;
    return Math.round(def.price * (b.tollMultipliers[prop.level] ?? 0) * gala * late * cityTollFactor(state, tile));
  }
  if (def.kind === "resort") {
    const count = Object.keys(state.properties).filter(
      (k) => state.properties[Number(k)]!.owner === owner.id && tileAt(state, Number(k))?.kind === "resort",
    ).length;
    const mults = b.resortTollMultipliers;
    // More resorts than multipliers: use the last (highest) one.
    const m = mults[Math.min(count, mults.length) - 1] ?? 0;
    return Math.round(def.price * m * late);
  }
  return 0;
}

/** Price to take `tile` over (resorts use `resortTakeoverMultiplier`). */
export function takeoverPrice(state: GameState, tile: TileIndex): number {
  const prop = state.properties[tile];
  if (!prop) return Infinity;
  const resort = tileAt(state, tile)?.kind === "resort";
  const mult = resort ? state.balance.resortTakeoverMultiplier : state.balance.takeoverMultiplier;
  return mult === undefined ? Infinity : Math.round(mult * prop.value);
}

/** Whether `tile` can ever be taken over by a rival (cities below landmark; resorts if enabled). */
export function canBeTakenOver(state: GameState, tile: TileIndex): boolean {
  const prop = state.properties[tile];
  const kind = tileAt(state, tile)?.kind;
  if (!prop) return false;
  if (kind === "city") return prop.level < state.balance.landmarkLevel;
  return kind === "resort" && state.balance.resortTakeoverMultiplier !== undefined;
}

/**
 * The live player with the strictly lowest net worth (comeback lever), or null on a tie or when
 * fewer than two players are alive.
 */
export function underdogOf(state: GameState): PlayerId | null {
  return extremeOf(state, -1);
}

/** The live player with the strictly highest net worth, or null on a tie or with fewer than two alive. */
export function leaderOf(state: GameState): PlayerId | null {
  return extremeOf(state, 1);
}

/** sign −1: strictly lowest net worth; +1: strictly highest. */
function extremeOf(state: GameState, sign: 1 | -1): PlayerId | null {
  let best: { id: PlayerId; worth: number } | null = null;
  let tie = false;
  let live = 0;
  for (const p of state.players) {
    if (p.bankrupt) continue;
    live++;
    const w = sign * netWorth(state, p.id);
    if (!best || w > best.worth) {
      best = { id: p.id, worth: w };
      tie = false;
    } else if (w === best.worth) tie = true;
  }
  return live >= 2 && best && !tie ? best.id : null;
}

/** Cash + sum of property values. */
export function netWorth(state: GameState, playerId: PlayerId): number {
  const p = playerById(state, playerId);
  if (!p) return 0;
  let total = p.cash;
  for (const prop of Object.values(state.properties)) if (prop.owner === playerId) total += prop.value;
  return total;
}
