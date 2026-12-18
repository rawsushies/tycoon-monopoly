/** City Tycoon (Phase C): zoning, adjacency, districts, per-turn city economy. See docs/RULES.md. */
import { leaderOf, underdogOf } from "./rules";
import { emit, playerById, tileAt, type Ctx } from "./state";
import type { CityConfig, CityStats, FortuneEffect, GameState, PerkDef, PlayerId, PropertyState, TileIndex, Zone } from "./types";

/** Zone order used for legal-action enumeration and stats. */
export const ZONES: readonly Zone[] = ["residential", "commercial", "industrial", "civic"];

/** City Tycoon rules are on when the effective balance has a `city` config. */
export function isCityMode(state: GameState): boolean {
  return state.balance.city !== undefined;
}

const NO_PERK: PerkDef = {};

/** The mayor perk modifiers of `playerId` (an empty def when none, or outside city mode). */
export function perkOf(state: GameState, playerId: PlayerId): PerkDef {
  const perk = playerById(state, playerId)?.perk;
  return (perk && state.balance.city?.perks?.[perk]) || NO_PERK;
}

/** Pollution factor of the owner of `tile` (Industrial Baron). */
function pollutionFactorAt(state: GameState, tile: TileIndex): number {
  const owner = state.properties[tile]?.owner;
  return owner === undefined ? 1 : (perkOf(state, owner).pollutionFactor ?? 1);
}

/** The board neighbours (index ± 1, wrapping) of `tile` that are city parcels. */
export function adjacentParcels(state: GameState, tile: TileIndex): TileIndex[] {
  const n = state.map.tiles.length;
  if (!tileAt(state, tile) || n === 0) return [];
  const out: TileIndex[] = [];
  for (const t of [(tile - 1 + n) % n, (tile + 1) % n]) {
    if (t !== tile && !out.includes(t) && tileAt(state, t)?.kind === "city") out.push(t);
  }
  return out;
}

/** Building units of a zoned parcel (`level + 1`); 0 for unowned, unzoned or non-city tiles. */
function unitsOf(state: GameState, tile: TileIndex): number {
  const prop = state.properties[tile];
  return prop?.zone && tileAt(state, tile)?.kind === "city" ? prop.level + 1 : 0;
}

function zoneOf(state: GameState, tile: TileIndex): Zone | undefined {
  return tileAt(state, tile)?.kind === "city" ? state.properties[tile]?.zone : undefined;
}

/** City tiles of `group` (a district), ascending. */
function districtTiles(state: GameState, group: string): TileIndex[] {
  const out: TileIndex[] = [];
  state.map.tiles.forEach((t, i) => {
    if (t.kind === "city" && t.group === group) out.push(i);
  });
  return out;
}

/** Civic parcels `owner` holds in district `group`. */
function ownCivicInDistrict(state: GameState, group: string, owner: PlayerId): number {
  const n = districtTiles(state, group).filter((t) => state.properties[t]?.owner === owner && state.properties[t]?.zone === "civic").length;
  return n * (1 + (perkOf(state, owner).civicDistrictExtra ?? 0));
}

/**
 * District development gate: may `owner` build the landmark on `tile`? True outside city mode or
 * without `landmarkMinDistrictParcels`; otherwise needs ≥ min(gate, district size) owned parcels there (any owner).
 */
export function landmarkAllowed(state: GameState, tile: TileIndex, owner: PlayerId): boolean {
  const min = state.balance.city?.landmarkMinDistrictParcels;
  const def = tileAt(state, tile);
  if (!min || !def || def.kind !== "city") return true;
  const tiles = districtTiles(state, def.group);
  // A developed neighbourhood: parcels owned by anyone count (the owner must own `tile` itself).
  return state.properties[tile]?.owner === owner && tiles.filter((t) => state.properties[t]).length >= Math.min(min, tiles.length);
}

/**
 * Cost to rezone `tile` (round(value × rezoneCostRate)), or null when rezoning isn't possible:
 * not city mode, no `rezoneCostRate`, not a zoned, owned city parcel.
 */
export function rezoneCost(state: GameState, tile: TileIndex): number | null {
  const rate = state.balance.city?.rezoneCostRate;
  const prop = state.properties[tile];
  if (rate === undefined || !prop?.zone || tileAt(state, tile)?.kind !== "city") return null;
  return Math.round(prop.value * rate * (perkOf(state, prop.owner).rezoneCostFactor ?? 1));
}

/** Whether `playerId` (standing in awaitBuild on `tile`) may rezone it now (ignores the once-per-visit flag). */
export function canRezone(state: GameState, playerId: PlayerId, tile: TileIndex, cash: number): boolean {
  const cost = rezoneCost(state, tile);
  return cost !== null && state.properties[tile]!.owner === playerId && cost <= cash;
}

/** Units `playerId` owns in `zone` (each zoned parcel counts `level + 1`). */
export function zoneUnits(state: GameState, playerId: PlayerId, zone: Zone): number {
  let n = 0;
  for (const [k, prop] of Object.entries(state.properties)) {
    if (prop.owner === playerId && prop.zone === zone && tileAt(state, Number(k))?.kind === "city") n += prop.level + 1;
  }
  return n;
}

/** Fortune effects that only exist in city mode (removed from the deck otherwise). */
export function isCityFortune(effect: FortuneEffect): boolean {
  return effect.type === "cityBoom" || effect.type === "smogFine" || effect.type === "festival";
}

/** District (and hub) multiplier for the parcel `tile` owned by its current owner. 1 outside city mode. */
export function districtFactor(state: GameState, tile: TileIndex): number {
  const city = state.balance.city;
  const def = tileAt(state, tile);
  const prop = state.properties[tile];
  if (!city || !def || def.kind !== "city" || !prop) return 1;
  const tiles = districtTiles(state, def.group);
  if (!tiles.every((t) => state.properties[t]?.owner === prop.owner)) return 1;
  const zone = prop.zone;
  const hub = zone !== undefined && tiles.every((t) => state.properties[t]?.zone === zone);
  return city.districtMultiplier * (hub ? city.hubMultiplier : 1);
}

/** Toll multiplier from the zone and district/hub ownership (1 outside city mode / for resorts). */
export function cityTollFactor(state: GameState, tile: TileIndex): number {
  const city = state.balance.city;
  if (!city || tileAt(state, tile)?.kind !== "city") return 1;
  const zone = state.properties[tile]?.zone;
  return (zone ? city.zones[zone].tollMultiplier : 1) * districtFactor(state, tile);
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

interface Totals {
  population: number;
  jobs: number;
  pollution: number;
  happiness: number;
  demand: number;
}

function totalsOf(state: GameState, city: CityConfig, playerId: PlayerId): Totals {
  let population = 0;
  let jobs = 0;
  let pollution = 0;
  let civic = 0;
  let adjacency = 0;
  const perk = perkOf(state, playerId);
  const ownPollution = perk.pollutionFactor ?? 1;
  for (const [k, prop] of Object.entries(state.properties)) {
    const tile = Number(k);
    if (prop.owner !== playerId || !prop.zone || tileAt(state, tile)?.kind !== "city") continue;
    const z = city.zones[prop.zone];
    const u = prop.level + 1;
    population += u * z.population;
    jobs += u * z.jobs;
    pollution += u * z.pollution * ownPollution;
    civic += u * z.happiness;
    if (prop.zone === "residential") {
      for (const t of adjacentParcels(state, tile)) {
        const nz = zoneOf(state, t);
        if (!nz) continue;
        const nu = unitsOf(state, t);
        if (nz === "civic") adjacency += city.adjacencyCivicHappiness * nu;
        adjacency -= city.adjacencyPollutionHappiness * nu * city.zones[nz].pollution * pollutionFactorAt(state, t);
      }
    }
  }
  const happiness = city.baseHappiness + (perk.happiness ?? 0) + civic - pollution + adjacency;
  const demand = jobs > 0 ? clamp(population / jobs, city.demandFactorMin, city.demandFactorMax) : 1;
  return { population, jobs, pollution, happiness, demand };
}

function incomeWith(state: GameState, city: CityConfig, tile: TileIndex, prop: PropertyState, t: Totals): number {
  const def = tileAt(state, tile);
  if (!def || def.kind !== "city" || !prop.zone) return 0;
  const z = city.zones[prop.zone];
  let income = def.price * z.incomeRate * (prop.level + 1) * (perkOf(state, prop.owner).incomeFactor?.[prop.zone] ?? 1);
  const near = adjacentParcels(state, tile).map((n) => zoneOf(state, n));
  switch (prop.zone) {
    case "residential":
      income *= clamp(t.happiness / city.baseHappiness, city.happinessFactorMin, city.happinessFactorMax);
      break;
    case "commercial":
      income *= t.demand * (1 + city.commercialNearResidentialBonus * near.filter((x) => x === "residential").length);
      break;
    case "industrial":
      income *= (1 + city.industrialClusterBonus * near.filter((x) => x === "industrial").length);
      break;
    case "civic":
      // Steady service fees (incomeRate 0 = none); no civic-district bonus on civic itself.
      return Math.round(income * districtFactor(state, tile));
  }
  if (city.civicDistrictBonus) income *= 1 + city.civicDistrictBonus * ownCivicInDistrict(state, def.group, prop.owner);
  return Math.round(income * districtFactor(state, tile));
}

/** Gross per-turn income of the parcel `tile` for its current owner (0 if unowned, unzoned or not city mode). */
export function parcelIncome(state: GameState, tile: TileIndex): number {
  const city = state.balance.city;
  const prop = state.properties[tile];
  if (!city || !prop) return 0;
  const owner = playerById(state, prop.owner);
  if (!owner || owner.bankrupt) return 0;
  return incomeWith(state, city, tile, prop, totalsOf(state, city, prop.owner));
}

function emptyZones(): Record<Zone, number> {
  return { residential: 0, commercial: 0, industrial: 0, civic: 0 };
}

/** Aggregated city stats of `playerId` (all zeros / neutral outside city mode). */
export function cityStatsOf(state: GameState, playerId: PlayerId): CityStats {
  const city = state.balance.city;
  if (!city) {
    return {
      population: 0, jobs: 0, happiness: 0, pollution: 0, demand: 1, gross: 0, upkeep: 0, net: 0,
      zones: emptyZones(), districts: [], parcels: [],
    };
  }
  const t = totalsOf(state, city, playerId);
  const zones = emptyZones();
  const parcels: { tile: TileIndex; income: number }[] = [];
  let gross = 0;
  let upkeep = 0;
  const tiles = Object.keys(state.properties)
    .map(Number)
    .filter((k) => state.properties[k]!.owner === playerId && tileAt(state, k)?.kind === "city")
    .sort((a, b) => a - b);
  for (const tile of tiles) {
    const prop = state.properties[tile]!;
    if (!prop.zone) continue;
    zones[prop.zone]++;
    const income = incomeWith(state, city, tile, prop, t);
    parcels.push({ tile, income });
    gross += income;
    upkeep += prop.value * city.zones[prop.zone].upkeepRate;
  }
  upkeep = Math.round(upkeep);
  const districts: string[] = [];
  for (const g of state.map.groups) {
    const dt = districtTiles(state, g.id);
    if (dt.length > 0 && dt.every((k) => state.properties[k]?.owner === playerId)) districts.push(g.id);
  }
  return {
    population: t.population,
    jobs: t.jobs,
    happiness: t.happiness,
    pollution: t.pollution,
    demand: t.demand,
    gross,
    upkeep,
    net: gross - upkeep,
    zones,
    districts,
    parcels,
  };
}

/** Whether `playerId` has reached the metropolis population target (city mode, target > 0). */
export function reachedMetropolis(state: GameState, playerId: PlayerId): boolean {
  const target = state.balance.city?.metropolisPopulation ?? 0;
  if (target <= 0) return false;
  return cityStatsOf(state, playerId).population >= target;
}

/**
 * Settle the current player's city at the start of their turn: emit `cityIncome` and apply the net.
 * A negative net is capped at the player's cash (never debt); the event's `net` is the amount applied.
 * Nothing happens outside city mode or when the player owns no zoned parcel.
 */
export function settleCity(ctx: Ctx): void {
  const s = ctx.s;
  if (!isCityMode(s)) return;
  const p = s.players[s.current]!;
  if (p.bankrupt) return;
  const st = cityStatsOf(s, p.id);
  const grant = councilGrantOf(s, p.id);
  if (st.parcels.length === 0 && grant === 0) return;
  const levy = leaderLevyOf(s, p.id, st.gross);
  p.cash += grant;
  const net = Math.max(st.net - levy, -p.cash);
  p.cash += net;
  emit(ctx, {
    type: "cityIncome",
    playerId: p.id,
    gross: st.gross,
    upkeep: st.upkeep,
    net,
    population: st.population,
    happiness: st.happiness,
    parcels: st.parcels,
    ...(grant > 0 ? { grant } : {}),
    ...(levy > 0 ? { levy } : {}),
  });
}

/** Leader levy `playerId` would pay at the start of their turn now: round(rate × gross city income) if strictly richest, else 0. */
export function leaderLevyOf(state: GameState, playerId: PlayerId, gross = cityStatsOf(state, playerId).gross): number {
  const rate = state.balance.city?.leaderLevyRate ?? 0;
  if (rate <= 0 || gross <= 0 || leaderOf(state) !== playerId) return 0;
  return Math.round(rate * gross);
}

/** City council grant `playerId` would collect at the start of their turn now (0 unless strictly poorest). */
export function councilGrantOf(state: GameState, playerId: PlayerId): number {
  const per = state.balance.city?.councilGrantPerRound ?? 0;
  if (per <= 0 || underdogOf(state) !== playerId) return 0;
  return Math.round(per * state.round);
}

/** Tenant relief: the toll factor for `payer` paying `owner` (1 − rate when strictly poorest → strictly richest). */
export function tollReliefFactor(state: GameState, payer: PlayerId, owner: PlayerId): number {
  const rate = state.balance.city?.tenantReliefRate ?? 0;
  if (rate <= 0 || payer === owner) return 1;
  return underdogOf(state) === payer && leaderOf(state) === owner ? 1 - rate : 1;
}
