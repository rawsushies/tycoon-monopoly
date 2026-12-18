/**
 * Pure model for the central "Metro": which mini-skyline blocks stand, how tall they are and
 * whose colour tops them, from the players' populations. Kept free of three.js so it is testable.
 */

export interface MetroSlot {
  x: number;
  z: number;
  /** Footprint (world units). */
  w: number;
  d: number;
  /** Full-growth height. */
  h: number;
  /** 0..1, order in which slots fill (lower first). */
  rank: number;
  /** 0..1, stable per slot; picks the owner accent. */
  pick: number;
}

/** Deterministic hash → 0..1. */
export function hash01(i: number): number {
  let h = Math.imul(i + 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Circles that must stay clear: trees, fountain, dice landing, lamps. */
const KEEP_CLEAR: [number, number, number][] = [
  [-2.85, 0.2, 0.32],
  [2.85, -0.3, 0.32],
  [2.75, 2.0, 0.32],
  [0, 2.35, 0.85],
  [-2.75, -2.72, 0.4],
  [2.75, -2.7, 0.4],
  [-2.25, -2.92, 0.3],
  [2.3, -2.95, 0.3],
  [-2.7, 2.62, 0.4],
  [-2.2, 2.85, 0.3],
  [2.72, 2.6, 0.4],
];

/** Where the metropolis tower stands (left band, clear of the logo and dice). */
export const TOWER_AT: [number, number] = [-2.42, -0.95];

/**
 * Lots inside the park road: two side bands (tallest), a low strip behind the logo and two
 * small clusters flanking the fountain. Everything stays inside the road loop.
 */
export function metroSlots(): MetroSlot[] {
  const out: MetroSlot[] = [];
  let i = 0;
  const add = (x: number, z: number, w: number, d: number, h: number, bias: number) => {
    i++;
    if (KEEP_CLEAR.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + Math.max(w, d) / 2)) return;
    if (Math.hypot(x - TOWER_AT[0], z - TOWER_AT[1]) < 0.5) return;
    const jitter = hash01(i * 7);
    out.push({ x, z, w, d, h: h * (0.7 + jitter * 0.6), rank: Math.min(1, bias + hash01(i * 13) * 0.5), pick: hash01(i * 31) });
  };
  // Side bands: inner column first to fill, outer column a touch later.
  for (const sx of [-1, 1]) {
    for (let z = -1.95; z <= 1.75; z += 0.42) {
      add(sx * 2.12, z, 0.34, 0.32, 1.15, 0.05);
      add(sx * 2.56, z + 0.2, 0.3, 0.3, 1.5, 0.25);
    }
  }
  // Behind the logo: low so the far tiles stay readable.
  for (let x = -1.75; x <= 1.76; x += 0.38) add(x, -2.78, 0.28, 0.24, 0.35, 0.3);
  // Fountain flanks: small shops near the camera.
  for (const sx of [-1, 1]) {
    add(sx * 1.25, 2.1, 0.26, 0.26, 0.3, 0.45);
    add(sx * 1.55, 2.55, 0.24, 0.24, 0.25, 0.5);
  }
  return out.sort((a, b) => a.rank - b.rank);
}

export interface MetroPlayer {
  id: string;
  color: string;
  population: number;
}

export interface MetroBlock {
  slot: MetroSlot;
  /** 0..1 grown height factor. */
  grow: number;
  /** Accent colour (owner) or null for neutral blocks. */
  accent: string | null;
}

export interface MetroState {
  /** 0..1 how built-up the whole metro is. */
  fill: number;
  blocks: MetroBlock[];
  /** Metropolis tower: 0..1 progress of the closest player, and their colour. */
  tower: { progress: number; color: string | null };
}

/**
 * Growth from the total population of all living players. `target` is the metropolis
 * population one player needs to win; the metro is "full" at 1.5× that across the table.
 */
export function metroState(slots: MetroSlot[], players: MetroPlayer[], target: number | null): MetroState {
  const goal = Math.max(1, (target ?? 300) * 1.5);
  const total = players.reduce((s, p) => s + Math.max(0, p.population), 0);
  const fill = Math.min(1, total / goal);
  const shown = fill <= 0 ? 0 : Math.max(2, Math.round(slots.length * (0.2 + fill * 0.8)));
  const ranked = players.filter((p) => p.population > 0).sort((a, b) => b.population - a.population || a.id.localeCompare(b.id));
  const blocks: MetroBlock[] = slots.slice(0, shown).map((slot, i) => {
    let accent: string | null = null;
    if (ranked.length && total > 0) {
      let acc = 0;
      for (const p of ranked) {
        acc += p.population / total;
        if (slot.pick < acc) {
          accent = p.color;
          break;
        }
      }
      accent ??= ranked[ranked.length - 1]?.color ?? null;
    }
    // Early blocks grow first; late ones start short.
    const grow = Math.min(1, 0.35 + fill * 0.9 - (i / Math.max(1, slots.length)) * 0.3);
    return { slot, grow: Math.max(0.3, grow), accent };
  });
  const best = ranked[0];
  const progress = best && target ? Math.min(1, best.population / target) : 0;
  return { fill, blocks, tower: { progress, color: best?.color ?? null } };
}

export type MetroRoof = "dome" | "gable" | "flat";
export type MetroProp = "tank" | "garden" | "antenna" | null;

export interface MetroStyle {
  roof: MetroRoof;
  prop: MetroProp;
  /** Tall blocks step back: a narrower upper tier sits on a wider base. */
  setback: boolean;
}

/**
 * Stable chibi silhouette for a lot: low shops get pitched or domed roofs, tall blocks step
 * back, flat roofs carry a water tank, a roof garden or an antenna. Pure, keyed off the slot.
 */
export function metroStyle(slot: MetroSlot): MetroStyle {
  const a = hash01(Math.round(slot.x * 1000) * 31 + Math.round(slot.z * 1000) * 17);
  const b = hash01(Math.round(slot.x * 1000) * 7 - Math.round(slot.z * 1000) * 13);
  const tall = slot.h > 0.9;
  const roof: MetroRoof = tall ? (a < 0.55 ? "flat" : a < 0.8 ? "dome" : "gable") : a < 0.4 ? "gable" : a < 0.7 ? "dome" : "flat";
  const prop: MetroProp = roof === "flat" ? (b < 0.4 ? "tank" : b < 0.75 ? "garden" : "antenna") : tall && b < 0.5 ? "antenna" : null;
  return { roof, prop, setback: tall };
}
