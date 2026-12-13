/**
 * Pure board analysis used by the bots.
 *
 * Everything here is computed from `GameState` + `BalanceConfig` per docs/RULES.md, so the bots
 * do not depend on the engine's runtime helpers (only on its types).
 */
import type { GameState, MapDef, PlayerId, PlayerState, RollBias, TileIndex } from "@dd/engine";

// ───────────────────────────── Board structure ─────────────────────────────

export interface BoardInfo {
  n: number;
  /** City tiles per colour group. */
  groups: Map<string, TileIndex[]>;
  /** City/resort tiles per side ("line"), corners excluded. */
  sides: TileIndex[][];
  resorts: TileIndex[];
  /** All city/resort tiles. */
  properties: TileIndex[];
}

const boardCache = new WeakMap<MapDef, BoardInfo>();

export function boardInfo(map: MapDef): BoardInfo {
  const cached = boardCache.get(map);
  if (cached) return cached;
  const groups = new Map<string, TileIndex[]>();
  const sides: TileIndex[][] = [[], [], [], []];
  const resorts: TileIndex[] = [];
  const properties: TileIndex[] = [];
  map.tiles.forEach((def, i) => {
    if (def.kind !== "city" && def.kind !== "resort") return;
    properties.push(i);
    const side = sideOfTile(map, i);
    if (side !== null) (sides[side] ??= []).push(i);
    if (def.kind === "resort") resorts.push(i);
    else {
      const g = groups.get(def.group) ?? [];
      g.push(i);
      groups.set(def.group, g);
    }
  });
  const info: BoardInfo = { n: map.tiles.length, groups, sides, resorts, properties };
  boardCache.set(map, info);
  return info;
}

/** Side 0..3 of a tile, or null for corners. */
export function sideOfTile(map: MapDef, tile: TileIndex): number | null {
  const s = map.sideLength;
  if (tile % s === 0) return null;
  return Math.floor(tile / s);
}

export function priceOf(map: MapDef, tile: TileIndex): number {
  const def = map.tiles[tile];
  return def && (def.kind === "city" || def.kind === "resort") ? def.price : 0;
}

export function playerById(state: GameState, id: PlayerId): PlayerState | undefined {
  return state.players.find((p) => p.id === id);
}

/** Owner of a tile if it is owned by a live player, else null. */
export function ownerOf(state: GameState, tile: TileIndex): PlayerId | null {
  const prop = state.properties[tile];
  if (!prop) return null;
  const owner = playerById(state, prop.owner);
  return owner && !owner.bankrupt ? prop.owner : null;
}

// ───────────────────────────── Money ─────────────────────────────

/** Cost to go from `fromLevel` (-1 = unowned) to `toLevel`. */
export function buildCostOf(
  state: GameState,
  tile: TileIndex,
  fromLevel: number,
  toLevel: number,
): number {
  const price = priceOf(state.map, tile);
  let mult = 0;
  for (let l = fromLevel + 1; l <= toLevel; l++) mult += state.balance.buildCostMultipliers[l] ?? 0;
  return Math.round(price * mult);
}

export function resortsOwnedBy(state: GameState, id: PlayerId): number {
  return boardInfo(state.map).resorts.filter((t) => ownerOf(state, t) === id).length;
}

/** City toll at a given level (gala applied if the tile hosts it). */
export function cityTollAtLevel(state: GameState, tile: TileIndex, level: number): number {
  const price = priceOf(state.map, tile);
  const gala = state.galaTile === tile ? state.balance.galaMultiplier : 1;
  return Math.round(price * (state.balance.tollMultipliers[level] ?? 0) * gala);
}

/** Toll a visitor would pay on `tile` right now. */
export function tollAt(state: GameState, tile: TileIndex): number {
  const def = state.map.tiles[tile];
  const prop = state.properties[tile];
  const owner = ownerOf(state, tile);
  if (!def || !prop || owner === null) return 0;
  if (def.kind === "city") return cityTollAtLevel(state, tile, prop.level);
  if (def.kind === "resort") {
    const mults = state.balance.resortTollMultipliers;
    const count = resortsOwnedBy(state, owner);
    const m = mults[Math.min(count, mults.length) - 1] ?? 0;
    return Math.round(def.price * m);
  }
  return 0;
}

/** Toll `visitor` would pay on `tile` (0 if they own it or it is unowned). */
export function tollFor(state: GameState, tile: TileIndex, visitor: PlayerId): number {
  const owner = ownerOf(state, tile);
  return owner === null || owner === visitor ? 0 : tollAt(state, tile);
}

export function ownedTiles(state: GameState, id: PlayerId): TileIndex[] {
  return Object.entries(state.properties)
    .filter(([, p]) => p.owner === id)
    .map(([t]) => Number(t));
}

export function propertyValueOf(state: GameState, id: PlayerId): number {
  return ownedTiles(state, id).reduce((sum, t) => sum + (state.properties[t]?.value ?? 0), 0);
}

export function netWorthOf(state: GameState, id: PlayerId): number {
  const p = playerById(state, id);
  if (!p || p.bankrupt) return 0;
  return p.cash + propertyValueOf(state, id);
}

/** Cash obtainable by selling everything to the bank. */
export function liquidationValue(state: GameState, id: PlayerId): number {
  return Math.round(propertyValueOf(state, id) * state.balance.sellBackRatio);
}

export function taxFor(state: GameState, id: PlayerId): number {
  return Math.round(state.balance.taxRate * Math.max(0, propertyValueOf(state, id)));
}

/** Highest toll any rival currently charges anywhere on the board. */
export function maxRivalToll(state: GameState, me: PlayerId): number {
  let max = 0;
  for (const t of boardInfo(state.map).properties) max = Math.max(max, tollFor(state, t, me));
  return max;
}

/** Highest rival toll reachable with one roll (2..12 steps) from `from`. */
export function maxRivalTollInReach(state: GameState, me: PlayerId, from: TileIndex): number {
  const n = state.map.tiles.length;
  let max = 0;
  for (let s = 2; s <= 12; s++) max = Math.max(max, tollFor(state, (from + s) % n, me));
  return max;
}

export function alivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.bankrupt);
}

// ───────────────────────────── Dice ─────────────────────────────

function biasMatches(bias: RollBias, total: number): boolean {
  switch (bias) {
    case "odd":
      return total % 2 === 1;
    case "even":
      return total % 2 === 0;
    case "low":
      return total >= 2 && total <= 6;
    case "high":
      return total >= 8 && total <= 12;
  }
}

/**
 * Probability of each 2d6 total (index = total, 0..12). With a bias and strength > 0 the engine
 * re-rolls once (with probability `strength`) when the total doesn't match the bias.
 */
export function diceDistribution(bias?: RollBias, strength = 0): number[] {
  const base = Array.from({ length: 13 }, (_, s) => (s < 2 ? 0 : (6 - Math.abs(s - 7)) / 36));
  if (!bias || strength <= 0) return base;
  const pMatch = base.reduce((acc, p, s) => (biasMatches(bias, s) ? acc + p : acc), 0);
  return base.map((p, s) => {
    const first = biasMatches(bias, s) ? p : p * (1 - strength);
    return first + (1 - pMatch) * strength * p;
  });
}

// ───────────────────────────── Win-condition distance ─────────────────────────────

/** Hypothetical ownership change applied on top of the state. */
export interface OwnershipOverride {
  tile: TileIndex;
  owner: PlayerId | null;
}

/** Weight of a missing tile: unowned = 1, rival-owned = 1.5 (needs a takeover), landmark = impossible. */
function missingWeight(
  state: GameState,
  tile: TileIndex,
  owner: PlayerId | null,
  overridden: boolean,
): number {
  if (owner === null) return 1;
  const level = state.properties[tile]?.level ?? 0;
  // A rival's landmark can never be taken over. (A hypothetical new owner keeps the level too.)
  if (level >= state.balance.landmarkLevel && !overridden) return Number.POSITIVE_INFINITY;
  return 1.5;
}

/**
 * Weighted missing tiles for each win condition `id` could pursue: [groups, side0..3, resorts].
 * 0 = that condition is met; Infinity = unreachable (e.g. blocked by a rival landmark).
 */
export function winDistances(
  state: GameState,
  id: PlayerId,
  override?: OwnershipOverride,
): number[] {
  const info = boardInfo(state.map);
  const ownerAt = (t: TileIndex): PlayerId | null =>
    override && override.tile === t ? override.owner : ownerOf(state, t);
  const missing = (tiles: TileIndex[]): number =>
    tiles.reduce((sum, t) => {
      const o = ownerAt(t);
      return o === id ? sum : sum + missingWeight(state, t, o, override?.tile === t);
    }, 0);

  const out: number[] = [];
  const groupMissing = [...info.groups.values()].map(missing).sort((a, b) => a - b);
  const need = state.balance.groupMonopolyCount;
  if (need > 0 && groupMissing.length >= need)
    out.push(groupMissing.slice(0, need).reduce((a, b) => a + b, 0));
  for (const side of info.sides) if (side.length > 0) out.push(missing(side));
  if (info.resorts.length > 0) out.push(missing(info.resorts));
  return out;
}

/** How far `id` is from its closest monopoly win (weighted missing tiles). 0 = winning now. */
export function winDistance(state: GameState, id: PlayerId, override?: OwnershipOverride): number {
  return Math.min(Number.POSITIVE_INFINITY, ...winDistances(state, id, override));
}

/** Sum of the urgency of every win condition — rises whenever any monopoly gets closer. */
export function totalPotential(
  state: GameState,
  id: PlayerId,
  override?: OwnershipOverride,
): number {
  return winDistances(state, id, override).reduce((sum, d) => sum + potential(d), 0);
}

export const WIN_POTENTIAL = 1_000_000;

/** Urgency of a win distance: grows steeply as the distance shrinks. */
export function potential(distance: number): number {
  if (distance <= 0) return WIN_POTENTIAL;
  if (!Number.isFinite(distance)) return 0;
  return 1000 / (distance * distance);
}

export interface StrategicDelta {
  /** Potential gained by `me`. */
  selfGain: number;
  /** Potential removed from rivals (sum over rivals). */
  blockGain: number;
  /** The acquisition wins the game outright. */
  wins: boolean;
  /** The acquisition completes the tile's colour group, its side, or the resort set. */
  completesSet: boolean;
}

/** Effect of `me` acquiring `tile` (buying it or taking it over). */
export function acquisitionDelta(state: GameState, me: PlayerId, tile: TileIndex): StrategicDelta {
  const override: OwnershipOverride = { tile, owner: me };
  let blockGain = 0;
  for (const r of alivePlayers(state)) {
    if (r.id === me) continue;
    blockGain += Math.max(0, totalPotential(state, r.id) - totalPotential(state, r.id, override));
  }
  return {
    selfGain: totalPotential(state, me, override) - totalPotential(state, me),
    blockGain,
    wins: winDistance(state, me, override) <= 0,
    completesSet: completesSet(state, me, tile),
  };
}

/** Potential `me` would lose by giving up `tile` (selling it to the bank). */
export function lossOnRelease(state: GameState, me: PlayerId, tile: TileIndex): number {
  return Math.max(0, totalPotential(state, me) - totalPotential(state, me, { tile, owner: null }));
}

/** Would owning `tile` give `me` every tile of its group, its side, or every resort? */
export function completesSet(state: GameState, me: PlayerId, tile: TileIndex): boolean {
  const info = boardInfo(state.map);
  const def = state.map.tiles[tile];
  const ownsAll = (tiles: TileIndex[]): boolean =>
    tiles.length > 0 && tiles.every((t) => t === tile || ownerOf(state, t) === me);
  if (def?.kind === "city" && ownsAll(info.groups.get(def.group) ?? [])) return true;
  if (def?.kind === "resort" && ownsAll(info.resorts)) return true;
  const side = sideOfTile(state.map, tile);
  return side !== null && ownsAll(info.sides[side] ?? []);
}

/** Share (0..1) of the tile's group/side already owned by `me` — "strengthens" a set. */
export function setShare(state: GameState, me: PlayerId, tile: TileIndex): number {
  const info = boardInfo(state.map);
  const def = state.map.tiles[tile];
  const share = (tiles: TileIndex[]): number =>
    tiles.length === 0 ? 0 : tiles.filter((t) => ownerOf(state, t) === me).length / tiles.length;
  let best = 0;
  if (def?.kind === "city") best = Math.max(best, share(info.groups.get(def.group) ?? []));
  if (def?.kind === "resort") best = Math.max(best, share(info.resorts));
  const side = sideOfTile(state.map, tile);
  if (side !== null) best = Math.max(best, share(info.sides[side] ?? []));
  return best;
}
