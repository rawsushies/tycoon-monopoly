/**
 * City Tycoon presentation helpers: zone metadata (names, glyphs, short effect lines) and
 * thin wrappers round the engine's city queries. The client never computes outcomes; in a
 * classic match the wrappers return null and the UI hides the city bits.
 */
import * as engine from "@dd/engine";
import type { CityStats, GameState, PlayerId, TileIndex, Zone } from "@dd/engine";

export const ZONES: readonly Zone[] = ["residential", "commercial", "industrial", "civic"] as const;

export interface ZoneInfo {
  zone: Zone;
  label: string;
  /** One-word plural for counts: "homes", "shops"… */
  short: string;
  /** Short effect line for the picker. */
  effect: string;
  /** Longer hint for the inspector / tips. */
  hint: string;
  color: string;
  /** Darker ink for text on the zone colour. */
  ink: string;
}

export const ZONE_INFO: Record<Zone, ZoneInfo> = {
  residential: {
    zone: "residential",
    label: "Residential",
    short: "homes",
    effect: "+ residents · likes parks",
    hint: "Adds residents. Earns more when your city is happy; smoke next door hurts it.",
    color: "#4fc97f",
    ink: "#1f6b40",
  },
  commercial: {
    zone: "commercial",
    label: "Commercial",
    short: "shops",
    effect: "rent ↑ · needs residents",
    hint: "Higher tolls. Earns with demand (residents per job) and next to homes.",
    color: "#3fa9ff",
    ink: "#155b96",
  },
  industrial: {
    zone: "industrial",
    label: "Industrial",
    short: "works",
    effect: "steady cash · pollutes",
    hint: "Reliable income, more when clustered. Pollution lowers nearby happiness.",
    color: "#f5a623",
    ink: "#8a5300",
  },
  civic: {
    zone: "civic",
    label: "Civic",
    short: "parks",
    effect: "happiness · small fees",
    hint: "Earns only small service fees, but lifts happiness of your city and its neighbours, and boosts your other parcels in its district.",
    color: "#b78cff",
    ink: "#5b3a9c",
  },
};

export const isCityMode = (state: GameState): boolean => engine.isCityMode(state);

export function cityStatsOf(state: GameState, playerId: PlayerId): CityStats | null {
  return engine.isCityMode(state) ? engine.cityStatsOf(state, playerId) : null;
}

/** Engine-computed gross income of a parcel for its owner, or null outside city mode. */
export function parcelIncome(state: GameState, tile: TileIndex): number | null {
  return engine.isCityMode(state) ? engine.parcelIncome(state, tile) : null;
}

export const adjacentParcels = (state: GameState, tile: TileIndex): TileIndex[] => engine.adjacentParcels(state, tile);

export function metropolisTarget(state: GameState): number | null {
  const target = state.balance.city?.metropolisPopulation;
  return target && target > 0 ? target : null;
}

export interface AdjacencyNote {
  text: string;
  tone: "good" | "bad";
}

/**
 * Readable adjacency effects on a zoned parcel, worded from the rules (docs/RULES.md
 * "Adjacency"). Purely descriptive; the numbers shown come from the balance config.
 */
export function adjacencyNotes(state: GameState, tile: TileIndex): AdjacencyNote[] {
  const city = state.balance.city;
  const zone = state.properties[tile]?.zone;
  if (!city || !zone) return [];
  const notes: AdjacencyNote[] = [];
  const near = adjacentParcels(state, tile).map((i) => state.properties[i]).filter((p): p is NonNullable<typeof p> => !!p?.zone);
  const units = (z: Zone) => near.filter((p) => p.zone === z).reduce((s, p) => s + p.level + 1, 0);
  const count = (z: Zone) => near.filter((p) => p.zone === z).length;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  if (zone === "residential") {
    const civic = units("civic") * city.adjacencyCivicHappiness;
    const smog = units("industrial") * city.zones.industrial.pollution * city.adjacencyPollutionHappiness;
    if (civic > 0) notes.push({ text: `Park next door: +${Math.round(civic)} happiness`, tone: "good" });
    if (smog > 0) notes.push({ text: `Smoke next door: −${Math.round(smog)} happiness`, tone: "bad" });
  } else if (zone === "commercial") {
    const homes = count("residential");
    if (homes > 0) notes.push({ text: `${homes} home lot${homes > 1 ? "s" : ""} next door: +${pct(homes * city.commercialNearResidentialBonus)} income`, tone: "good" });
  } else if (zone === "industrial") {
    const works = count("industrial");
    if (works > 0) notes.push({ text: `Industrial cluster: +${pct(works * city.industrialClusterBonus)} income`, tone: "good" });
    const homes = count("residential");
    if (homes > 0) notes.push({ text: `Pollutes ${homes} neighbouring home lot${homes > 1 ? "s" : ""}`, tone: "bad" });
  } else if (zone === "civic") {
    const homes = count("residential");
    if (homes > 0) notes.push({ text: `Cheers up ${homes} neighbouring home lot${homes > 1 ? "s" : ""}`, tone: "good" });
  }
  const def = state.map.tiles[tile];
  const owner = state.properties[tile]?.owner;
  if (def?.kind === "city" && owner) {
    const group = state.map.tiles.flatMap((t, i) => (t.kind === "city" && t.group === def.group ? [i] : []));
    if (group.every((i) => state.properties[i]?.owner === owner)) {
      const hub = group.every((i) => state.properties[i]?.zone === zone);
      notes.push({
        text: hub ? `${ZONE_INFO[zone].label} hub: ×${+(city.districtMultiplier * city.hubMultiplier).toFixed(2)} toll & income` : `Full district: ×${city.districtMultiplier} toll & income`,
        tone: "good",
      });
    }
  }
  return notes;
}

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** 24×24 glyph per zone (house, shop, factory, tree), shared by the HUD icons and tile faces. */
export const ZONE_GLYPH: Record<Zone, { d: string; opacity?: number; white?: boolean }[]> = {
  residential: [{ d: "M4 11.5 12 4.5l8 7V20h-5.5v-5h-5v5H4z" }],
  commercial: [{ d: "M3.5 9 5.5 4h13l2 5z" }, { d: "M5 10.5h14V20H5z", opacity: 0.85 }, { d: "M10 14h4v6h-4z", white: true }],
  industrial: [{ d: "M3 20V11l5 3v-3l5 3v-3l5 3V5h3v15z" }, { d: circle(19.5, 2.6, 1.6), opacity: 0.6 }],
  civic: [{ d: circle(12, 9, 6) }, { d: "M10.8 13h2.4v8h-2.4z" }],
};

export interface ZoneForecast {
  zone: Zone;
  /** Change in the player's per-turn city net income if they take this zone. */
  income: number;
  /** Change in the player's city population. */
  population: number;
}

/**
 * Preview only: for each zone with a legal `build`, apply the cheapest such build to a copy of
 * the state with the engine and compare the player's `cityStatsOf` before and after. Nothing is
 * decided here; the engine still resolves the real action. Empty outside city mode.
 */
export function zoneForecasts(state: GameState, playerId: PlayerId, legal: readonly engine.Action[]): Partial<Record<Zone, ZoneForecast>> {
  const out: Partial<Record<Zone, ZoneForecast>> = {};
  const before = cityStatsOf(state, playerId);
  if (!before) return out;
  for (const zone of ZONES) {
    const builds = legal.filter((a): a is Extract<engine.Action, { type: "build" }> => a.type === "build" && a.zone === zone);
    if (builds.length === 0) continue;
    const cheapest = builds.reduce((m, a) => (a.level < m.level ? a : m));
    const res = engine.applyAction(state, cheapest);
    if (!res.ok) continue;
    const after = engine.cityStatsOf(res.state, playerId);
    out[zone] = { zone, income: after.net - before.net, population: after.population - before.population };
  }
  return out;
}
