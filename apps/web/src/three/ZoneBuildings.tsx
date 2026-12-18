import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  MeshStandardMaterial,
  MeshToonMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Group,
  type Material,
} from "three";
import type { Zone } from "@dd/engine";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rbox } from "./geo";
import { PALETTE, shade, tint } from "./palette";
import { worldTime } from "./Sea";
import { TOON_RAMP } from "./toon";

/**
 * Zoned city buildings: the shape tells the zone (houses, shops, works, parks) and the
 * owner's colour picks out roofs, awnings and banners. Every geometry and material here is
 * shared module-wide, so a full board of parcels costs draw calls but no extra GPU memory.
 */

// ── Shared geometry ─────────────────────────────────────────────────────────
const GEO = {
  cone4: new ConeGeometry(1, 1, 4),
  cone8: new ConeGeometry(1, 1, 8),
  cyl8: new CylinderGeometry(1, 1, 1, 10),
  cylTaper: new CylinderGeometry(0.7, 1, 1, 14),
  sphere: new SphereGeometry(1, 12, 10),
  dome: new SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
  disc: new CircleGeometry(1, 20),
  ring: new TorusGeometry(1, 0.18, 6, 20),
};

// ── Shared materials ────────────────────────────────────────────────────────
const toonCache = new Map<string, MeshToonMaterial>();
function toon(color: string): MeshToonMaterial {
  let m = toonCache.get(color);
  if (!m) {
    m = new MeshToonMaterial({ color, gradientMap: TOON_RAMP });
    toonCache.set(color, m);
  }
  return m;
}

/** One window material for every zoned building; brightens and warms at dusk. */
export const windowMat = new MeshToonMaterial({ color: PALETTE.window, emissive: PALETTE.window, emissiveIntensity: 0.25, gradientMap: TOON_RAMP });
const goldMat = new MeshStandardMaterial({ color: PALETTE.gold, emissive: PALETTE.goldDeep, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.4 });
const waterMat = new MeshToonMaterial({ color: "#7fd6f2", emissive: "#5fc8ec", emissiveIntensity: 0.25, gradientMap: TOON_RAMP });

const C = {
  wall: PALETTE.wall,
  brick: "#f2b9a0",
  stone: "#e9e1f2",
  metal: "#c9cfdc",
  metalDark: "#9aa3b8",
  leaf: "#6fd38f",
  leafDark: "#4fbf78",
  trunk: "#b98a62",
  glass: "#bfe9ff",
  path: "#f3e6cf",
  white: PALETTE.white,
};

/** Mount once in the Canvas: animates the shared window glow with the dusk cycle. */
export function ZoneWindowGlow() {
  useFrame(() => {
    const d = worldTime.dusk;
    windowMat.emissiveIntensity = 0.2 + d * 0.9;
    windowMat.emissive.setRGB(0.56 + d * 0.44, 0.83 - d * 0.05, 1 - d * 0.55);
  });
  return null;
}

type V3 = [number, number, number];

/**
 * Zoned buildings render bigger than classic ones (Building wraps them in this scale), and
 * rise steeply with level so a developed board reads as a skyline: level 0–1 stay low,
 * level 2 roughly doubles, level 3 towers, landmarks top out near 1.8 tiles-high.
 */
export const ZONE_SCALE = 1.22;

function Part({ geo, mat, p, s, r, shadow = false }: { geo: BufferGeometry; mat: Material; p: V3; s?: V3; r?: V3; shadow?: boolean }) {
  return <mesh geometry={geo} material={mat} position={p} scale={s} rotation={r} castShadow={shadow} raycast={() => null} />;
}

/** Rounded box centred at `p` (bottom at p.y - h/2 is the caller's job). */
function Box({ w, h, d, p, mat, r = 0.04, shadow = false, rot }: { w: number; h: number; d: number; p: V3; mat: Material; r?: number; shadow?: boolean; rot?: V3 }) {
  return <Part geo={rbox(w, h, d, r, 2)} mat={mat} p={p} r={rot} shadow={shadow} />;
}

/**
 * Window rows on the front and both sides of a block, merged into ONE geometry per size so
 * a tall tower is still a single draw call for all its windows.
 */
const facadeCache = new Map<string, BufferGeometry>();
function facadeGeo(w: number, d: number, rows: number, y0: number, gap: number): BufferGeometry {
  const key = `${w}:${d}:${rows}:${y0}:${gap}`;
  let g = facadeCache.get(key);
  if (!g) {
    const parts: BufferGeometry[] = [];
    for (let i = 0; i < rows; i++) {
      const y = y0 + i * gap;
      parts.push(new BoxGeometry(w * 0.74, 0.055, 0.02).translate(0, y, d / 2 + 0.004));
      parts.push(new BoxGeometry(0.02, 0.055, d * 0.66).translate(w / 2 + 0.004, y, 0));
      parts.push(new BoxGeometry(0.02, 0.055, d * 0.66).translate(-w / 2 - 0.004, y, 0));
    }
    g = mergeGeometries(parts) ?? new BoxGeometry(0, 0, 0);
    parts.forEach((q) => q.dispose());
    facadeCache.set(key, g);
  }
  return g;
}

function Facade({ w, d, h, y0 = 0.12, gap = 0.15, x = 0, z = 0 }: { w: number; d: number; h: number; y0?: number; gap?: number; x?: number; z?: number }) {
  const rows = Math.max(1, Math.floor((h - y0 - 0.06) / gap) + 1);
  return <Part geo={facadeGeo(w, d, rows, y0, gap)} mat={windowMat} p={[x, 0, z]} />;
}

function Tree({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <Part geo={GEO.cyl8} mat={toon(C.trunk)} p={[0, 0.06, 0]} s={[0.025, 0.12, 0.025]} />
      <Part geo={GEO.sphere} mat={toon(C.leaf)} p={[0, 0.17, 0]} s={[0.085, 0.09, 0.085]} />
    </group>
  );
}

/** Thin mast with a gold ball: crowns every landmark so it reads as iconic from far away. */
function Spire({ x, y, z, h = 0.26 }: { x: number; y: number; z: number; h?: number }) {
  return (
    <group position={[x, y, z]}>
      <Part geo={GEO.cyl8} mat={toon(C.white)} p={[0, h / 2, 0]} s={[0.012, h, 0.012]} />
      <Part geo={GEO.sphere} mat={goldMat} p={[0, h + 0.02, 0]} s={[0.035, 0.035, 0.035]} />
    </group>
  );
}

// ── Residential ─────────────────────────────────────────────────────────────
function Cottage({ x, z, roof, s = 1, rot = 0 }: { x: number; z: number; roof: string; s?: number; rot?: number }) {
  return (
    <group position={[x, 0, z]} scale={s} rotation={[0, rot, 0]}>
      <Box w={0.2} h={0.16} d={0.18} p={[0, 0.08, 0]} mat={toon(C.wall)} shadow />
      <Part geo={GEO.cone4} mat={toon(roof)} p={[0, 0.22, 0]} s={[0.17, 0.13, 0.17]} r={[0, Math.PI / 4, 0]} shadow />
      <Box w={0.05} h={0.08} d={0.01} p={[0, 0.04, 0.092]} mat={toon(shade(roof, 0.3))} r={0.01} />
    </group>
  );
}

function Apartment({ h, roof, w = 0.3, d = 0.26, x = 0, z = 0, wall = C.brick }: { h: number; roof: string; w?: number; d?: number; x?: number; z?: number; wall?: string }) {
  return (
    <group position={[x, 0, z]}>
      <Box w={w} h={h} d={d} p={[0, h / 2, 0]} mat={toon(wall)} r={0.05} shadow />
      <Facade w={w} d={d} h={h} />
      <Box w={w + 0.04} h={0.05} d={d + 0.04} p={[0, h + 0.02, 0]} mat={toon(roof)} r={0.02} />
    </group>
  );
}

function Residential({ level, color, landmark }: { level: number; color: string; landmark: boolean }) {
  if (landmark) {
    // Twin residential towers joined by a sky bridge, roof garden and a golden crown.
    return (
      <group>
        <Apartment x={-0.12} h={1.5} w={0.26} roof={color} />
        <Apartment x={0.16} z={0.02} h={1.08} w={0.22} d={0.22} roof={tint(color, 0.25)} wall={C.wall} />
        <Box w={0.12} h={0.08} d={0.12} p={[0.02, 0.86, 0.01]} mat={toon(color)} r={0.02} />
        <Part geo={GEO.sphere} mat={toon(C.leaf)} p={[-0.12, 1.56, 0]} s={[0.1, 0.05, 0.1]} />
        <Part geo={GEO.dome} mat={goldMat} p={[-0.12, 1.58, 0]} s={[0.07, 0.09, 0.07]} shadow />
        <Spire x={-0.12} y={1.64} z={0} />
        <Tree x={0.32} z={0.1} s={0.8} />
      </group>
    );
  }
  switch (level) {
    case 0:
      return (
        <group>
          <Cottage x={0} z={0} roof={color} />
          <Tree x={0.2} z={0.06} s={0.8} />
        </group>
      );
    case 1:
      return (
        <group>
          <Cottage x={-0.14} z={0} roof={color} s={1.1} />
          <Cottage x={0.15} z={0.02} roof={tint(color, 0.25)} s={0.95} />
        </group>
      );
    case 2:
      return (
        <group>
          <Apartment x={-0.12} h={0.62} w={0.26} roof={color} />
          <Cottage x={0.18} z={0.03} roof={tint(color, 0.25)} s={0.95} />
        </group>
      );
    default:
      return (
        <group>
          <Apartment x={-0.12} h={1.0} w={0.26} roof={color} />
          <Apartment x={0.16} z={0.02} h={0.66} w={0.22} d={0.22} roof={tint(color, 0.25)} wall={C.wall} />
          <Tree x={0.33} z={0.1} s={0.75} />
        </group>
      );
  }
}

// ── Commercial ──────────────────────────────────────────────────────────────
function Shop({ x, w, h, awning }: { x: number; w: number; h: number; awning: string }) {
  return (
    <group position={[x, 0, 0]}>
      <Box w={w} h={h} d={0.24} p={[0, h / 2, 0]} mat={toon(C.wall)} shadow />
      <Box w={w * 0.7} h={h * 0.4} d={0.02} p={[0, h * 0.32, 0.122]} mat={windowMat} r={0.01} />
      {/* Striped awning: owner colour with a white band. */}
      <Box w={w + 0.03} h={0.035} d={0.1} p={[0, h * 0.66, 0.15]} mat={toon(awning)} r={0.015} rot={[0.45, 0, 0]} />
      <Box w={w + 0.03} h={0.012} d={0.1} p={[0, h * 0.66 + 0.02, 0.15]} mat={toon(C.white)} r={0.005} rot={[0.45, 0, 0]} />
    </group>
  );
}

/** Glass office tower standing at (x, y0) with a coloured cap. */
function GlassTower({ x, y0, h, w, d, color }: { x: number; y0: number; h: number; w: number; d: number; color: string }) {
  return (
    <group position={[x, y0, 0]}>
      <Box w={w} h={h} d={d} p={[0, h / 2, 0]} mat={toon(C.glass)} r={0.05} shadow />
      <Facade w={w} d={d} h={h} y0={0.1} gap={0.13} />
      <Box w={w + 0.04} h={0.05} d={d + 0.04} p={[0, h + 0.02, 0]} mat={toon(color)} r={0.02} />
    </group>
  );
}

function Commercial({ level, color, landmark }: { level: number; color: string; landmark: boolean }) {
  if (landmark || level >= 3) {
    const h = landmark ? 1.32 : 0.86;
    return (
      <group>
        <Box w={0.56} h={0.22} d={0.32} p={[0, 0.11, 0]} mat={toon(C.wall)} r={0.05} shadow />
        <Box w={0.46} h={0.08} d={0.02} p={[0, 0.12, 0.162]} mat={windowMat} r={0.01} />
        <Box w={0.6} h={0.04} d={0.36} p={[0, 0.235, 0]} mat={toon(color)} r={0.02} />
        <GlassTower x={0.08} y0={0.25} h={h} w={0.26} d={0.24} color={color} />
        {landmark ? (
          <>
            <Part geo={GEO.ring} mat={goldMat} p={[0.08, 0.36 + h, 0]} s={[0.09, 0.09, 0.09]} />
            <Spire x={0.08} y={0.3 + h} z={0} h={0.3} />
            {/* Rooftop billboard in the owner's colour. */}
            <Box w={0.2} h={0.12} d={0.02} p={[-0.17, 0.36, 0.02]} mat={toon(color)} r={0.02} />
          </>
        ) : (
          <Part geo={GEO.cyl8} mat={toon(C.metal)} p={[0.08, 0.38 + h, 0]} s={[0.012, 0.14, 0.012]} />
        )}
      </group>
    );
  }
  switch (level) {
    case 0:
      // Market cart with a striped parasol.
      return (
        <group>
          <Box w={0.18} h={0.1} d={0.12} p={[0, 0.07, 0]} mat={toon(C.wall)} r={0.03} shadow />
          <Part geo={GEO.cyl8} mat={toon(C.metal)} p={[0, 0.2, 0]} s={[0.01, 0.22, 0.01]} />
          <Part geo={GEO.cone8} mat={toon(color)} p={[0, 0.32, 0]} s={[0.13, 0.07, 0.13]} shadow />
          <Part geo={GEO.sphere} mat={toon(C.brick)} p={[0.15, 0.04, 0.06]} s={[0.04, 0.04, 0.04]} />
        </group>
      );
    case 1:
      return <Shop x={0} w={0.34} h={0.32} awning={color} />;
    default:
      return (
        <group>
          <Shop x={-0.16} w={0.28} h={0.34} awning={color} />
          <GlassTower x={0.15} y0={0} h={0.62} w={0.24} d={0.22} color={tint(color, 0.15)} />
        </group>
      );
  }
}

// ── Industrial ──────────────────────────────────────────────────────────────
/** Chimney top heights (local, before lot offset) per level; CityLife puffs smoke from them. */
export function chimneyTops(level: number, landmark: boolean): V3[] {
  if (landmark) return [[0.24, 1.2, -0.06]];
  if (level >= 3) return [[0.2, 0.98, -0.05], [0.3, 0.84, -0.05]];
  if (level === 2) return [[0.22, 0.8, -0.04]];
  if (level === 1) return [[0.17, 0.55, -0.04]];
  return [[0.12, 0.32, -0.04]];
}

function Chimney({ top }: { top: V3 }) {
  const [x, y, z] = top;
  return (
    <group>
      <Part geo={GEO.cyl8} mat={toon(C.brick)} p={[x, y / 2, z]} s={[0.035, y, 0.035]} shadow />
      <Part geo={GEO.cyl8} mat={toon(C.white)} p={[x, y - 0.06, z]} s={[0.04, 0.03, 0.04]} />
      <Part geo={GEO.cyl8} mat={toon(C.white)} p={[x, y * 0.55, z]} s={[0.04, 0.03, 0.04]} />
    </group>
  );
}

function Workshop({ w, h, band }: { w: number; h: number; band: string }) {
  return (
    <group>
      <Box w={w} h={h} d={0.3} p={[0, h / 2, 0]} mat={toon(C.stone)} shadow />
      <Box w={w + 0.01} h={0.04} d={0.31} p={[0, h * 0.62, 0]} mat={toon(band)} r={0.01} />
      {/* Saw-tooth roof. */}
      {[-1, 0, 1].map((i) => (
        <Part key={i} geo={GEO.cone4} mat={toon(C.metalDark)} p={[i * (w / 3), h + 0.04, 0]} s={[w / 4.2, 0.08, 0.2]} r={[0, Math.PI / 4, 0]} />
      ))}
      <Box w={0.1} h={0.12} d={0.02} p={[-w * 0.25, 0.06, 0.152]} mat={toon(shade(band, 0.25))} r={0.01} />
    </group>
  );
}

function Silo({ x, z, h }: { x: number; z: number; h: number }) {
  return (
    <group position={[x, 0, z]}>
      <Part geo={GEO.cyl8} mat={toon(C.metal)} p={[0, h / 2, 0]} s={[0.07, h, 0.07]} shadow />
      <Part geo={GEO.dome} mat={toon(C.metal)} p={[0, h, 0]} s={[0.07, 0.045, 0.07]} />
    </group>
  );
}

function Industrial({ level, color, landmark }: { level: number; color: string; landmark: boolean }) {
  const tops = chimneyTops(level, landmark);
  if (landmark) {
    return (
      <group>
        {/* Cooling tower + plant block + tall stack. */}
        <Part geo={GEO.cylTaper} mat={toon(C.stone)} p={[-0.16, 0.5, -0.02]} s={[0.17, 1.0, 0.17]} shadow />
        <Part geo={GEO.ring} mat={toon(color)} p={[-0.16, 0.66, -0.02]} s={[0.13, 0.13, 0.13]} r={[Math.PI / 2, 0, 0]} />
        <Part geo={GEO.ring} mat={toon(color)} p={[-0.16, 0.36, -0.02]} s={[0.15, 0.15, 0.15]} r={[Math.PI / 2, 0, 0]} />
        <Part geo={GEO.cyl8} mat={goldMat} p={[-0.16, 1.0, -0.02]} s={[0.13, 0.025, 0.13]} />
        <group position={[0.12, 0, 0.04]}>
          <Workshop w={0.3} h={0.34} band={color} />
        </group>
        {tops.map((t, i) => (
          <Chimney key={i} top={t} />
        ))}
      </group>
    );
  }
  switch (level) {
    case 0:
      return (
        <group>
          <Box w={0.24} h={0.16} d={0.2} p={[-0.02, 0.08, 0]} mat={toon(C.stone)} shadow />
          <Part geo={GEO.cone4} mat={toon(color)} p={[-0.02, 0.2, 0]} s={[0.18, 0.08, 0.15]} r={[0, Math.PI / 4, 0]} />
          <Box w={0.08} h={0.08} d={0.08} p={[-0.2, 0.04, 0.08]} mat={toon(C.trunk)} r={0.01} />
          {tops.map((t, i) => (
            <Chimney key={i} top={t} />
          ))}
        </group>
      );
    case 1:
    case 2:
      return (
        <group>
          <group position={[-0.05, 0, 0]}>
            <Workshop w={level === 1 ? 0.34 : 0.42} h={level === 1 ? 0.26 : 0.32} band={color} />
          </group>
          {level === 2 && <Silo x={-0.32} z={0.06} h={0.44} />}
          {tops.map((t, i) => (
            <Chimney key={i} top={t} />
          ))}
        </group>
      );
    default:
      return (
        <group>
          <group position={[-0.08, 0, 0]}>
            <Workshop w={0.46} h={0.4} band={color} />
          </group>
          <Silo x={-0.36} z={0.08} h={0.56} />
          <Silo x={-0.24} z={0.12} h={0.46} />
          {tops.map((t, i) => (
            <Chimney key={i} top={t} />
          ))}
        </group>
      );
  }
}

// ── Civic ───────────────────────────────────────────────────────────────────
function Fountain({ animate }: { animate: boolean }) {
  const jet = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = jet.current;
    if (!g || !animate) return;
    g.scale.y = 1 + Math.sin(clock.elapsedTime * 5) * 0.18;
  });
  return (
    <group>
      <Part geo={GEO.cyl8} mat={toon(C.stone)} p={[0, 0.035, 0]} s={[0.14, 0.07, 0.14]} shadow />
      <Part geo={GEO.disc} mat={waterMat} p={[0, 0.072, 0]} s={[0.115, 0.115, 1]} r={[-Math.PI / 2, 0, 0]} />
      <group ref={jet}>
        <Part geo={GEO.cone8} mat={waterMat} p={[0, 0.15, 0]} s={[0.035, 0.16, 0.035]} />
      </group>
    </group>
  );
}

function Banner({ x, y, z, color }: { x: number; y: number; z: number; color: string }) {
  return (
    <group position={[x, 0, z]}>
      <Part geo={GEO.cyl8} mat={toon(C.white)} p={[0, y / 2, 0]} s={[0.012, y, 0.012]} />
      <Box w={0.12} h={0.07} d={0.015} p={[0.065, y - 0.05, 0]} mat={toon(color)} r={0.006} />
    </group>
  );
}

function Civic({ level, color, landmark, animate }: { level: number; color: string; landmark: boolean; animate: boolean }) {
  const path = <Part geo={GEO.disc} mat={toon(C.path)} p={[0, 0.004, 0.02]} s={[0.26, 0.17, 1]} r={[-Math.PI / 2, 0, 0]} />;
  if (landmark) {
    // Grand town hall: stepped plinth, columns, drum, gold dome, lantern and banners.
    return (
      <group>
        <Box w={0.56} h={0.08} d={0.38} p={[0, 0.04, 0]} mat={toon(C.stone)} shadow />
        <Box w={0.46} h={0.42} d={0.28} p={[0, 0.29, -0.02]} mat={toon(C.wall)} shadow />
        <Facade w={0.46} d={0.28} h={0.42} y0={0.32} gap={0.2} z={-0.02} />
        {[-0.17, -0.06, 0.06, 0.17].map((x) => (
          <Part key={x} geo={GEO.cyl8} mat={toon(C.white)} p={[x, 0.29, 0.14]} s={[0.022, 0.42, 0.022]} />
        ))}
        <Box w={0.5} h={0.05} d={0.32} p={[0, 0.52, -0.01]} mat={toon(color)} r={0.02} />
        <Part geo={GEO.cyl8} mat={toon(C.wall)} p={[0, 0.62, -0.02]} s={[0.13, 0.16, 0.13]} />
        <Part geo={GEO.dome} mat={goldMat} p={[0, 0.7, -0.02]} s={[0.15, 0.2, 0.15]} shadow />
        <Spire x={0} y={0.88} z={-0.02} h={0.2} />
        <Banner x={0.3} y={0.62} z={0.1} color={color} />
        <Banner x={-0.36} y={0.62} z={0.1} color={color} />
      </group>
    );
  }
  switch (level) {
    case 0:
      return (
        <group>
          {path}
          <Tree x={-0.12} z={0} s={1.1} />
          <Tree x={0.14} z={-0.04} s={0.9} />
          <Box w={0.12} h={0.03} d={0.04} p={[0.02, 0.04, 0.1]} mat={toon(color)} r={0.01} />
        </group>
      );
    case 1:
      return (
        <group>
          {path}
          <Fountain animate={animate} />
          <Tree x={-0.24} z={-0.04} s={1.2} />
          <Tree x={0.25} z={-0.02} s={1.1} />
          <Banner x={0.12} y={0.36} z={-0.1} color={color} />
        </group>
      );
    case 2:
      // School house with a tall bell tower.
      return (
        <group>
          <Box w={0.42} h={0.26} d={0.26} p={[0, 0.13, 0]} mat={toon(C.brick)} shadow />
          <Part geo={GEO.cone4} mat={toon(color)} p={[0, 0.34, 0]} s={[0.33, 0.14, 0.2]} r={[0, Math.PI / 4, 0]} />
          <Box w={0.1} h={0.3} d={0.1} p={[0, 0.5, 0]} mat={toon(C.wall)} r={0.02} />
          <Part geo={GEO.cone4} mat={toon(color)} p={[0, 0.72, 0]} s={[0.09, 0.12, 0.09]} r={[0, Math.PI / 4, 0]} shadow />
          <Box w={0.3} h={0.06} d={0.02} p={[0, 0.15, 0.132]} mat={windowMat} r={0.01} />
          <Tree x={0.3} z={0.06} s={0.9} />
        </group>
      );
    default:
      // Clock tower on a plaza.
      return (
        <group>
          {path}
          <Box w={0.2} h={0.96} d={0.2} p={[0, 0.48, -0.02]} mat={toon(C.wall)} r={0.04} shadow />
          <Facade w={0.2} d={0.2} h={0.6} y0={0.2} gap={0.18} z={-0.02} />
          <Part geo={GEO.disc} mat={toon(C.white)} p={[0, 0.8, 0.082]} s={[0.07, 0.07, 1]} />
          <Part geo={GEO.ring} mat={toon(color)} p={[0, 0.8, 0.083]} s={[0.07, 0.07, 0.07]} />
          <Part geo={GEO.cone4} mat={toon(color)} p={[0, 1.04, -0.02]} s={[0.16, 0.18, 0.16]} r={[0, Math.PI / 4, 0]} shadow />
          <Tree x={-0.26} z={0.04} s={1.1} />
          <Tree x={0.26} z={0.06} />
        </group>
      );
  }
}

/** The zoned building for a parcel at `level` (landmark at `landmarkLevel`). */
export function ZoneBuilding({ zone, level, color, landmark, animate }: { zone: Zone; level: number; color: string; landmark: boolean; animate: boolean }) {
  switch (zone) {
    case "residential":
      return <Residential level={level} color={color} landmark={landmark} />;
    case "commercial":
      return <Commercial level={level} color={color} landmark={landmark} />;
    case "industrial":
      return <Industrial level={level} color={color} landmark={landmark} />;
    case "civic":
      return <Civic level={level} color={color} landmark={landmark} animate={animate} />;
  }
}
