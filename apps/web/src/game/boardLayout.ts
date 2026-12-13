/**
 * Board geometry shared by the 3D scene and tests. The board is a square ring of
 * `4 * sideLength` tiles; with sideLength 8 each edge holds 9 cells (corners shared).
 * Tile 0 is the bottom-right corner (nearest the camera) and movement runs clockwise
 * when seen from above: along the bottom to the left, up the left side, etc.
 */
export const CELL = 1.1;

export interface TilePlacement {
  /** World x/z of the tile centre. */
  x: number;
  z: number;
  /** 0 bottom, 1 left, 2 top, 3 right. */
  side: number;
  corner: boolean;
}

export function tilePlacement(index: number, sideLength: number): TilePlacement {
  const side = Math.floor(index / sideLength) % 4;
  const k = index % sideLength;
  const n = sideLength; // cells per edge minus one
  let cx: number;
  let cz: number;
  switch (side) {
    case 0:
      cx = n - k;
      cz = n;
      break;
    case 1:
      cx = 0;
      cz = n - k;
      break;
    case 2:
      cx = k;
      cz = 0;
      break;
    default:
      cx = n;
      cz = k;
      break;
  }
  const half = n / 2;
  return { x: (cx - half) * CELL, z: (cz - half) * CELL, side, corner: k === 0 };
}

/** Tiles visited when walking `steps` (may be negative) from `from` on a ring of `count`. */
export function walkPath(from: number, steps: number, count: number): number[] {
  const path: number[] = [];
  const dir = Math.sign(steps);
  let at = from;
  for (let i = 0; i < Math.abs(steps); i++) {
    at = (((at + dir) % count) + count) % count;
    path.push(at);
  }
  return path;
}

/** Small offsets so several tokens on one tile don't overlap. */
export function tokenOffset(slot: number, total: number): [number, number] {
  if (total <= 1) return [0, 0];
  const r = 0.24;
  const angle = (slot / total) * Math.PI * 2 + Math.PI / 4;
  return [Math.cos(angle) * r, Math.sin(angle) * r];
}
