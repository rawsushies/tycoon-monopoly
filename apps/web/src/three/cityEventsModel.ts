import type { FortuneCard, GameState, PlayerId, PropertyState, TileIndex, Zone } from "@dd/engine";
import { cityStatsOf, metropolisTarget } from "../game/city";

/** Which 3D city show a fortune card triggers (null: an ordinary card, no world effect). */
export type CityShow = "boom" | "tour" | "smog" | "fair";

export function cityShowFor(card: FortuneCard): CityShow | null {
  const e = card.effect;
  if (e.type === "cityBoom") return card.id === "tourist-wave" || e.multiplier < 2 ? "tour" : "boom";
  if (e.type === "smogFine") return "smog";
  if (e.type === "festival") return "fair";
  return null;
}

/** City parcels a player owns (optionally only one zone), in board order. */
export function parcelsOf(game: GameState, properties: Record<TileIndex, PropertyState>, playerId: PlayerId, zone?: Zone): TileIndex[] {
  const out: TileIndex[] = [];
  for (const [k, p] of Object.entries(properties)) {
    const tile = Number(k);
    if (p.owner !== playerId || game.map.tiles[tile]?.kind !== "city") continue;
    if (zone && p.zone !== zone) continue;
    out.push(tile);
  }
  return out.sort((a, b) => a - b);
}

/** The parcel to crown: highest level, then highest value, then lowest tile. */
export function tallestParcel(game: GameState, properties: Record<TileIndex, PropertyState>, playerId: PlayerId): TileIndex | null {
  let best: TileIndex | null = null;
  for (const t of parcelsOf(game, properties, playerId)) {
    const p = properties[t];
    const b = best === null ? undefined : properties[best];
    if (!p) continue;
    if (!b || p.level > b.level || (p.level === b.level && p.value > b.value)) best = t;
  }
  return best;
}

export interface Beacon {
  owner: PlayerId;
  tile: TileIndex;
  /** Population / target, 0.8 … 1+. */
  progress: number;
}

/** Metropolis approach: the live population leader at ≥ `threshold` of the target gets a beacon. */
export function metropolisBeacon(game: GameState, properties: Record<TileIndex, PropertyState>, bankrupt: Record<PlayerId, boolean>, threshold = 0.8): Beacon | null {
  const target = metropolisTarget(game);
  if (!target) return null;
  const shown: GameState = { ...game, properties };
  let lead: { id: PlayerId; pop: number } | null = null;
  for (const p of game.players) {
    if (bankrupt[p.id] ?? p.bankrupt) continue;
    const pop = cityStatsOf(shown, p.id)?.population ?? 0;
    if (!lead || pop > lead.pop) lead = { id: p.id, pop };
  }
  if (!lead || lead.pop < target * threshold) return null;
  const tile = tallestParcel(game, properties, lead.id);
  return tile === null ? null : { owner: lead.id, tile, progress: lead.pop / target };
}

export interface Ghost {
  tile: TileIndex;
  level: number;
  zone?: Zone;
  landmark: boolean;
}

/** Buildings a newly bankrupt player left behind (from the properties shown just before). */
export function ghostsOf(game: GameState, before: Record<TileIndex, PropertyState>, playerId: PlayerId): Ghost[] {
  return Object.entries(before)
    .filter(([, p]) => p.owner === playerId)
    .map(([k, p]) => ({ tile: Number(k), level: p.level, zone: p.zone, landmark: p.level >= game.balance.landmarkLevel }));
}

/** Approximate roof height of a building above the tile top (for beacons and searchlights). */
export function roofHeight(level: number, landmark: boolean, city: boolean): number {
  if (landmark) return city ? 1.75 : 1.5;
  return city ? 0.42 + level * 0.3 : 0.35 + level * 0.25;
}
