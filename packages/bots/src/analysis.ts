/**
 * Pure board analysis used by the bots.
 *
 * Everything here is computed from `GameState` + `BalanceConfig` per docs/RULES.md, so the bots
 * do not depend on the engine's runtime helpers (only on its types).
 */
import type { BalanceConfig, GameState, MapDef, PlayerId, PlayerState, RollBias, TileIndex } from "@dd/engine";

// ───────────────────────────── Board structure ─────────────────────────────

export interface BoardInfo {
  n: number;
  /** City tiles per colour group. */
  groups: Map<string, TileIndex[]>;
  /** City/resort tiles per side ("line"), corners excluded. */
  sides: TileIndex[][];
  /** City tiles per side (the line monopoly when `lineMonopolyCitiesOnly`). */
  sideCities: TileIndex[][];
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
  const sideCities: TileIndex[][] = [[], [], [], []];
  const resorts: TileIndex[] = [];
  const properties: TileIndex[] = [];
  map.tiles.forEach((def, i) => {
    if (def.kind !== "city" && def.kind !== "resort") return;
    properties.push(i);
    const side = sideOfTile(map, i);
    if (side !== null) (sides[side] ??= []).push(i);
    if (side !== null && def.kind === "city") (sideCities[side] ??= []).push(i);
    if (def.kind === "resort") resorts.push(i);
    else {
      const g = groups.get(def.group) ?? [];
      g.push(i);
      groups.set(def.group, g);
    }
  });
  const info: BoardInfo = { n: map.tiles.length, groups, sides, sideCities, resorts, properties };
  boardCache.set(map, info);
  return info;
}

/** Tiles of each side's line monopoly under the state's rules (mirrors engine `lineTiles`). */
export function lineTilesOf(state: GameState): TileIndex[][] {
  const info = boardInfo(state.map);
  return state.balance.lineMonopolyCitiesOnly ? info.sideCities : info.sides;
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

/** Late-game toll multiplier (mirrors engine `tollEscalation`). */
export function tollEscalation(balance: BalanceConfig, round: number): number {
  const e = balance.lateTollEscalation;
  if (!e || round < e.startRound) return 1;
  return 1 + e.perRound * (round - e.startRound + 1);
}

/** Average toll escalation over the next `rounds` rounds (for valuing future toll income). */
export function futureTollFactor(state: GameState, rounds: number): number {
  const last = Math.min(state.balance.turnLimit, state.round + Math.max(1, rounds) - 1);
  let sum = 0;
  for (let r = state.round; r <= last; r++) sum += tollEscalation(state.balance, r);
  return sum / Math.max(1, last - state.round + 1);
}

/** City toll at a given level (gala and late escalation applied). */
export function cityTollAtLevel(state: GameState, tile: TileIndex, level: number): number {
  const price = priceOf(state.map, tile);
  const gala = state.galaTile === tile ? state.balance.galaMultiplier : 1;
  const late = tollEscalation(state.balance, state.round);
  return Math.round(price * (state.balance.tollMultipliers[level] ?? 0) * gala * late);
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
    return Math.round(def.price * m * tollEscalation(state.balance, state.round));
  }
  return 0;
}

/** Can a rival ever take `tile` over? (cities below landmark; resorts when enabled) */
export function takeoverable(state: GameState, tile: TileIndex): boolean {
  const def = state.map.tiles[tile];
  const prop = state.properties[tile];
  if (!def || !prop) return false;
  if (def.kind === "city") return prop.level < state.balance.landmarkLevel;
  return def.kind === "resort" && state.balance.resortTakeoverMultiplier !== undefined;
}

/** Takeover price of an owned tile (Infinity if it can't be taken over). */
export function takeoverPriceOf(state: GameState, tile: TileIndex): number {
  const prop = state.properties[tile];
  if (!prop || !takeoverable(state, tile)) return Number.POSITIVE_INFINITY;
  const resort = state.map.tiles[tile]?.kind === "resort";
  const mult = resort ? state.balance.resortTakeoverMultiplier! : state.balance.takeoverMultiplier;
  return Math.round(mult * prop.value);
}

/** Mirrors engine `underdogOf`: the live player with the strictly lowest net worth, or null. */
export function underdogOf(state: GameState): PlayerId | null {
  return extremeOf(state, -1);
}

/** Mirrors engine `leaderOf`: the live player with the strictly highest net worth, or null. */
export function leaderOf(state: GameState): PlayerId | null {
  return extremeOf(state, 1);
}

function extremeOf(state: GameState, sign: 1 | -1): PlayerId | null {
  let best: { id: PlayerId; worth: number } | null = null;
  let tie = false;
  const live = alivePlayers(state);
  for (const p of live) {
    const w = sign * netWorthOf(state, p.id);
    if (!best || w > best.worth) {
      best = { id: p.id, worth: w };
      tie = false;
    } else if (w === best.worth) tie = true;
  }
  return live.length >= 2 && best && !tie ? best.id : null;
}

/** Salary `id` would receive when passing start now (includes the underdog bonus). */
export function salaryFor(state: GameState, id: PlayerId): number {
  const b = state.balance;
  const m = b.underdogSalaryMultiplier ?? 1;
  return m !== 1 && underdogOf(state) === id ? Math.round(b.salary * m) : b.salary;
}

/** Toll `visitor` would pay on `tile` (0 if they own it or it is unowned). */
export function tollFor(state: GameState, tile: TileIndex, visitor: PlayerId): number {
  const owner = ownerOf(state, tile);
  if (owner === null || owner === visitor) return 0;
  // Mirrors engine tenant relief (city comeback rule).
  const rate = state.balance.city?.tenantReliefRate ?? 0;
  const relief = rate > 0 && underdogOf(state) === visitor && leaderOf(state) === owner ? 1 - rate : 1;
  return Math.round(tollAt(state, tile) * relief);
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

/**
 * Weight of a missing tile: unowned = 1, rival-owned = 1.5 (needs a takeover; resorts 2 when
 * resort takeovers are on), impossible = Infinity (a rival landmark, or a rival resort while
 * resorts can't be taken over).
 */
function missingWeight(
  state: GameState,
  tile: TileIndex,
  owner: PlayerId | null,
  overridden: boolean,
): number {
  if (owner === null) return 1;
  if (state.map.tiles[tile]?.kind === "resort") {
    return state.balance.resortTakeoverMultiplier === undefined ? Number.POSITIVE_INFINITY : 2;
  }
  if (overridden) return 1.5; // a hypothetical new owner: the current level may not apply
  const level = state.properties[tile]?.level ?? 0;
  if (level >= state.balance.landmarkLevel) return Number.POSITIVE_INFINITY;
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
  const perGroup = [...info.groups.values()].map(missing);
  let group = Number.POSITIVE_INFINITY;
  const groupMissing = [...perGroup].sort((a, b) => a - b);
  const need = state.balance.groupMonopolyCount;
  if (need > 0 && groupMissing.length >= need)
    group = groupMissing.slice(0, need).reduce((a, b) => a + b, 0);
  const minCities = state.balance.groupMonopolyMinCities;
  if (minCities !== undefined) {
    for (const subset of groupSubsetsFor(state.map, minCities)) {
      let d = 0;
      for (const g of subset) d += perGroup[g]!;
      group = Math.min(group, d);
    }
  }
  if (Number.isFinite(group) || need > 0 || minCities !== undefined) out.push(group);
  for (const side of lineTilesOf(state)) {
    if (side.length === 0) continue;
    const need = Math.min(side.length, state.balance.lineMonopolyMinTiles ?? side.length);
    // The cheapest `need` tiles of the side (owned tiles weigh 0).
    const weights = side.map((t) => missing([t])).sort((a, b) => a - b);
    out.push(weights.slice(0, need).reduce((a, b) => a + b, 0));
  }
  if (info.resorts.length > 0) out.push(missing(info.resorts));
  return out;
}

const subsetCache = new WeakMap<MapDef, Map<number, number[][]>>();

/**
 * Minimal sets of colour groups (indices in `boardInfo(map).groups` order) whose cities add up to
 * at least `minCities` — the ways to win a group monopoly under `groupMonopolyMinCities`.
 */
export function groupSubsetsFor(map: MapDef, minCities: number): number[][] {
  let byN = subsetCache.get(map);
  if (!byN) subsetCache.set(map, (byN = new Map()));
  const hit = byN.get(minCities);
  if (hit) return hit;
  const sizes = [...boardInfo(map).groups.values()].map((g) => g.length);
  const out: number[][] = [];
  for (let mask = 1; mask < 1 << sizes.length; mask++) {
    const members = sizes.flatMap((_, i) => ((mask >> i) & 1 ? [i] : []));
    const total = members.reduce((a, i) => a + sizes[i]!, 0);
    // Minimal: dropping any member falls below the threshold.
    if (total >= minCities && members.every((i) => total - sizes[i]! < minCities)) out.push(members);
  }
  byN.set(minCities, out);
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
  const line = side === null ? [] : (lineTilesOf(state)[side] ?? []);
  if (!line.includes(tile)) return false;
  const need = Math.min(line.length, state.balance.lineMonopolyMinTiles ?? line.length);
  const owned = line.filter((t) => t === tile || ownerOf(state, t) === me).length;
  return owned >= need && owned - 1 < need;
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
  const line = side === null ? [] : (lineTilesOf(state)[side] ?? []);
  if (line.includes(tile)) best = Math.max(best, share(line));
  return best;
}
