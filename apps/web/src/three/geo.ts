import { BufferGeometry, Shape, ShapeGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const cache = new Map<string, BufferGeometry>();

/** Shared rounded-box geometry: one GPU buffer per size instead of one per mesh. */
export function rbox(w: number, h: number, d: number, radius: number, segments = 3): BufferGeometry {
  const r = Math.min(radius, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const key = `rb:${w}:${h}:${d}:${r}:${segments}`;
  let g = cache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, segments, r);
    cache.set(key, g);
  }
  return g;
}

/** Rounded rectangle path (centred), used for roads, foam rings and tile frames. */
export function roundedRectShape(halfW: number, halfH: number, r: number): Shape {
  const s = new Shape();
  s.moveTo(-halfW + r, -halfH);
  s.lineTo(halfW - r, -halfH);
  s.quadraticCurveTo(halfW, -halfH, halfW, -halfH + r);
  s.lineTo(halfW, halfH - r);
  s.quadraticCurveTo(halfW, halfH, halfW - r, halfH);
  s.lineTo(-halfW + r, halfH);
  s.quadraticCurveTo(-halfW, halfH, -halfW, halfH - r);
  s.lineTo(-halfW, -halfH + r);
  s.quadraticCurveTo(-halfW, -halfH, -halfW + r, -halfH);
  return s;
}

/** Flat rounded-rect ring (outer minus inner), in the XY plane. */
export function frameGeometry(outer: number, inner: number, rOuter: number, rInner: number): BufferGeometry {
  const key = `frame:${outer}:${inner}:${rOuter}:${rInner}`;
  let g = cache.get(key);
  if (!g) {
    const shape = roundedRectShape(outer, outer, rOuter);
    shape.holes.push(roundedRectShape(inner, inner, rInner));
    g = new ShapeGeometry(shape, 6);
    cache.set(key, g);
  }
  return g;
}
