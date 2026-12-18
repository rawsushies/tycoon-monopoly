import type { GameState, PropertyState, Zone } from "@dd/engine";
import { CELL, tilePlacement } from "../game/boardLayout";

const TILE_SIZE = CELL * 0.94;

export interface DistrictModel {
  id: string;
  owner: string;
  color: string;
  hub: Zone | null;
  /** Plate centre and size (world units). */
  x: number;
  z: number;
  w: number;
  d: number;
  /** Banner position (inside the ring, facing the camera). */
  bx: number;
  bz: number;
}

/** Fully owned districts from the (animated) property map. Pure: exported for tests. */
export function ownedDistricts(game: GameState, properties: Record<number, PropertyState>): DistrictModel[] {
  const out: DistrictModel[] = [];
  const n = game.map.sideLength;
  const city = !!game.balance.city;
  for (const g of game.map.groups) {
    const tiles: number[] = [];
    game.map.tiles.forEach((t, i) => {
      if (t.kind === "city" && t.group === g.id) tiles.push(i);
    });
    if (tiles.length < 2) continue;
    const owner = properties[tiles[0] ?? -1]?.owner;
    if (!owner || !tiles.every((t) => properties[t]?.owner === owner)) continue;
    const zone = properties[tiles[0] ?? -1]?.zone;
    const hub = city && zone && tiles.every((t) => properties[t]?.zone === zone) ? zone : null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let side = 0;
    for (const t of tiles) {
      const p = tilePlacement(t, n);
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
      side = p.side;
    }
    const pad = TILE_SIZE / 2 + 0.1;
    const x = (minX + maxX) / 2;
    const z = (minZ + maxZ) / 2;
    // Banners stand where they hide no tile names from the default (front) camera: inside the
    // ring for the near row, behind the board edge for the far row and the side columns.
    const [ix, iz] = side === 0 ? [0, -1] : side === 1 ? [-1, 0] : side === 2 ? [0, -1] : [1, 0];
    const reach = TILE_SIZE / 2 + (side === 0 ? 0.32 : 0.22);
    const color = game.players.find((p) => p.id === owner)?.color ?? "#999999";
    out.push({ id: g.id, owner, color, hub, x, z, w: maxX - minX + pad * 2, d: maxZ - minZ + pad * 2, bx: x + ix * reach, bz: z + iz * reach });
  }
  return out;
}

