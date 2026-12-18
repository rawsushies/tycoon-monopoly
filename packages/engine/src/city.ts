/** City Tycoon (Phase C): zoning, adjacency, districts, per-turn city economy. See docs/RULES.md. */
import { emit, playerById, tileAt, type Ctx } from "./state";
import type { CityConfig, CityStats, GameState, PlayerId, PropertyState, TileIndex, Zone } from "./types";

/** Zone order used for legal-action enumeration and stats. */
export const ZONES: readonly Zone[] = ["residential", "commercial", "industrial", "civic"];

/** City Tycoon rules are on when the effective balance has a `city` config. */
export function isCityMode(state: GameState): boolean {
  return state.balance.city !== undefined;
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
  for (const [k, prop] of Object.entries(state.properties)) {
    const tile = Number(k);
    if (prop.owner !== playerId || !prop.zone || tileAt(state, tile)?.kind !== "city") continue;
    const z = city.zones[prop.zone];
    const u = prop.level + 1;
    population += u * z.population;
    jobs += u * z.jobs;
    pollution += u * z.pollution;
    civic += u * z.happiness;
    if (prop.zone === "residential") {
      for (const t of adjacentParcels(state, tile)) {
        const nz = zoneOf(state, t);
        if (!nz) continue;
        const nu = unitsOf(state, t);
        if (nz === "civic") adjacency += city.adjacencyCivicHappiness * nu;
        adjacency -= city.adjacencyPollutionHappiness * nu * city.zones[nz].pollution;
      }
    }
  }
  const happiness = city.baseHappiness + civic - pollution + adjacency;
  const demand = jobs > 0 ? clamp(population / jobs, city.demandFactorMin, city.demandFactorMax) : 1;
  return { population, jobs, pollution, happiness, demand };
}

function incomeWith(state: GameState, city: CityConfig, tile: TileIndex, prop: PropertyState, t: Totals): number {
  const def = tileAt(state, tile);
  if (!def || def.kind !== "city" || !prop.zone) return 0;
  const z = city.zones[prop.zone];
  let income = def.price * z.incomeRate * (prop.level + 1);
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
      return 0;
  }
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
  if (st.parcels.length === 0) return;
  const net = Math.max(st.net, -p.cash);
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
  });
}
