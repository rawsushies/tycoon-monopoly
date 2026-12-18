import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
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
const windowMat = new MeshToonMaterial({ color: PALETTE.window, emissive: PALETTE.window, emissiveIntensity: 0.25, gradientMap: TOON_RAMP });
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

/** Zoned buildings render a touch bigger than classic ones (Building wraps them in this scale). */
export const ZONE_SCALE = 1.12;

function Part({ geo, mat, p, s, r, shadow = false }: { geo: BufferGeometry; mat: Material; p: V3; s?: V3; r?: V3; shadow?: boolean }) {
  return <mesh geometry={geo} material={mat} position={p} scale={s} rotation={r} castShadow={shadow} raycast={() => null} />;
}

/** Rounded box centred at `p` (bottom at p.y - h/2 is the caller's job). */
function Box({ w, h, d, p, mat, r = 0.04, shadow = false, rot }: { w: number; h: number; d: number; p: V3; mat: Material; r?: number; shadow?: boolean; rot?: V3 }) {
  return <Part geo={rbox(w, h, d, r, 2)} mat={mat} p={p} r={rot} shadow={shadow} />;
}

function Tree({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <Part geo={GEO.cyl8} mat={toon(C.trunk)} p={[0, 0.06, 0]} s={[0.025, 0.12, 0.025]} />
      <Part geo={GEO.sphere} mat={toon(C.leaf)} p={[0, 0.17, 0]} s={[0.085, 0.09, 0.085]} />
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

function Apartment({ h, roof, w = 0.3 }: { h: number; roof: string; w?: number }) {
  const rows = Math.max(1, Math.round((h - 0.1) / 0.14));
  return (
    <group>
      <Box w={w} h={h} d={0.28} p={[0, h / 2, 0]} mat={toon(C.brick)} r={0.05} shadow />
      {Array.from({ length: rows }, (_, i) => (
        <Box key={i} w={w * 0.72} h={0.055} d={0.02} p={[0, 0.12 + i * 0.14, 0.142]} mat={windowMat} r={0.01} />
      ))}
      <Box w={w + 0.04} h={0.05} d={0.32} p={[0, h + 0.02, 0]} mat={toon(roof)} r={0.02} />
    </group>
  );
}

function Residential({ level, color, landmark }: { level: number; color: string; landmark: boolean }) {
  if (landmark) {
    return (
      <group>
        <group position={[-0.12, 0, 0]}>
          <Apartment h={0.78} roof={color} w={0.24} />
        </group>
        <group position={[0.15, 0, 0.02]}>
          <Apartment h={0.56} roof={color} w={0.22} />
        </group>
        {/* Rooftop garden + golden heart-ish dome on the tall tower. */}
        <Part geo={GEO.sphere} mat={toon(C.leaf)} p={[-0.12, 0.86, 0]} s={[0.1, 0.05, 0.1]} />
        <Part geo={GEO.dome} mat={goldMat} p={[-0.12, 0.88, 0]} s={[0.06, 0.08, 0.06]} />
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
          <Cottage x={-0.13} z={0} roof={color} />
          <Cottage x={0.14} z={0.02} roof={tint(color, 0.25)} s={0.9} />
        </group>
      );
    case 2:
      return (
        <group>
          <Cottage x={-0.2} z={0.03} roof={color} s={0.85} />
          <Cottage x={0.02} z={-0.03} roof={tint(color, 0.25)} s={1.05} />
          <Cottage x={0.23} z={0.04} roof={color} s={0.85} />
        </group>
      );
    default:
      return (
        <group>
          <Apartment h={0.58} roof={color} />
          <Tree x={0.25} z={0.08} s={0.8} />
          <Tree x={-0.25} z={0.08} s={0.7} />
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

function Commercial({ level, color, landmark }: { level: number; color: string; landmark: boolean }) {
  if (landmark || level >= 3) {
    const h = landmark ? 0.86 : 0.5;
    return (
      <group>
        <Box w={0.56} h={0.22} d={0.32} p={[0, 0.11, 0]} mat={toon(C.wall)} r={0.05} shadow />
        <Box w={0.46} h={0.08} d={0.02} p={[0, 0.12, 0.162]} mat={windowMat} r={0.01} />
        <Box w={0.6} h={0.04} d={0.36} p={[0, 0.235, 0]} mat={toon(color)} r={0.02} />
        <Box w={0.26} h={h} d={0.24} p={[0.08, 0.22 + h / 2, -0.02]} mat={toon(C.glass)} r={0.05} shadow />
        {Array.from({ length: landmark ? 5 : 2 }, (_, i) => (
          <Box key={i} w={0.2} h={0.05} d={0.02} p={[0.08, 0.32 + i * 0.13, 0.102]} mat={windowMat} r={0.01} />
        ))}
        <Box w={0.3} h={0.05} d={0.28} p={[0.08, 0.24 + h, -0.02]} mat={toon(color)} r={0.02} />
        {landmark && <Part geo={GEO.ring} mat={goldMat} p={[0.08, 0.36 + h, -0.02]} s={[0.07, 0.07, 0.07]} />}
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
      return <Shop x={0} w={0.32} h={0.28} awning={color} />;
    default:
      return (
        <group>
          <Shop x={-0.16} w={0.28} h={0.3} awning={color} />
          <Shop x={0.16} w={0.28} h={0.36} awning={tint(color, 0.3)} />
        </group>
      );
  }
}

// ── Industrial ──────────────────────────────────────────────────────────────
/** Chimney top heights (local, before lot offset) per level; CityLife puffs smoke from them. */
export function chimneyTops(level: number, landmark: boolean): V3[] {
  if (landmark) return [[-0.17, 0.78, -0.02], [0.2, 0.62, -0.06]];
  if (level >= 3) return [[0.18, 0.7, -0.05], [0.27, 0.62, -0.05]];
  if (level === 2) return [[0.2, 0.55, -0.04]];
  if (level === 1) return [[0.17, 0.48, -0.04]];
  return [[0.12, 0.3, -0.04]];
}

function Chimney({ top }: { top: V3 }) {
  const [x, y, z] = top;
  return (
    <group>
      <Part geo={GEO.cyl8} mat={toon(C.brick)} p={[x, y / 2, z]} s={[0.035, y, 0.035]} shadow />
      <Part geo={GEO.cyl8} mat={toon(C.white)} p={[x, y - 0.06, z]} s={[0.04, 0.03, 0.04]} />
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

function Industrial({ level, color, landmark }: { level: number; color: string; landmark: boolean }) {
  const tops = chimneyTops(level, landmark);
  if (landmark) {
    return (
      <group>
        {/* Cooling tower + plant block. */}
        <Part geo={GEO.cylTaper} mat={toon(C.stone)} p={[-0.17, 0.39, -0.02]} s={[0.15, 0.78, 0.15]} shadow />
        <Part geo={GEO.ring} mat={toon(color)} p={[-0.17, 0.5, -0.02]} s={[0.12, 0.12, 0.12]} r={[Math.PI / 2, 0, 0]} />
        <group position={[0.14, 0, 0.02]}>
          <Workshop w={0.32} h={0.3} band={color} />
        </group>
        <Part geo={GEO.cyl8} mat={goldMat} p={[-0.17, 0.79, -0.02]} s={[0.11, 0.02, 0.11]} />
        <Chimney top={tops[1] ?? [0.2, 0.6, -0.06]} />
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
            <Workshop w={level === 1 ? 0.34 : 0.42} h={level === 1 ? 0.24 : 0.28} band={color} />
          </group>
          {level === 2 && <Part geo={GEO.cyl8} mat={toon(C.metal)} p={[-0.32, 0.12, 0.06]} s={[0.07, 0.24, 0.07]} shadow />}
          {tops.map((t, i) => (
            <Chimney key={i} top={t} />
          ))}
        </group>
      );
    default:
      return (
        <group>
          <group position={[-0.08, 0, 0]}>
            <Workshop w={0.46} h={0.34} band={color} />
          </group>
          <Part geo={GEO.cyl8} mat={toon(C.metal)} p={[-0.38, 0.14, 0.08]} s={[0.07, 0.28, 0.07]} />
          <Part geo={GEO.dome} mat={toon(C.metal)} p={[-0.38, 0.28, 0.08]} s={[0.07, 0.04, 0.07]} />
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
        <Part geo={GEO.cone8} mat={waterMat} p={[0, 0.13, 0]} s={[0.035, 0.12, 0.035]} />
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
    // Town hall: columns, a gold dome and a banner.
    return (
      <group>
        <Box w={0.5} h={0.08} d={0.34} p={[0, 0.04, 0]} mat={toon(C.stone)} shadow />
        <Box w={0.42} h={0.3} d={0.26} p={[0, 0.23, -0.02]} mat={toon(C.wall)} shadow />
        {[-0.15, -0.05, 0.05, 0.15].map((x) => (
          <Part key={x} geo={GEO.cyl8} mat={toon(C.white)} p={[x, 0.23, 0.13]} s={[0.022, 0.3, 0.022]} />
        ))}
        <Box w={0.46} h={0.05} d={0.3} p={[0, 0.41, -0.01]} mat={toon(color)} r={0.02} />
        <Part geo={GEO.dome} mat={goldMat} p={[0, 0.43, -0.02]} s={[0.14, 0.16, 0.14]} shadow />
        <Banner x={0.3} y={0.5} z={0.08} color={color} />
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
          <Tree x={-0.24} z={-0.04} s={1.1} />
          <Tree x={0.25} z={-0.02} />
          <Banner x={0.12} y={0.3} z={-0.1} color={color} />
        </group>
      );
    case 2:
      // School house with a little bell tower.
      return (
        <group>
          <Box w={0.42} h={0.22} d={0.26} p={[0, 0.11, 0]} mat={toon(C.brick)} shadow />
          <Part geo={GEO.cone4} mat={toon(color)} p={[0, 0.3, 0]} s={[0.33, 0.14, 0.2]} r={[0, Math.PI / 4, 0]} />
          <Box w={0.08} h={0.12} d={0.08} p={[0, 0.42, 0]} mat={toon(C.wall)} r={0.02} />
          <Part geo={GEO.cone4} mat={toon(color)} p={[0, 0.52, 0]} s={[0.07, 0.08, 0.07]} r={[0, Math.PI / 4, 0]} />
          <Box w={0.3} h={0.06} d={0.02} p={[0, 0.13, 0.132]} mat={windowMat} r={0.01} />
          <Tree x={0.3} z={0.06} s={0.8} />
        </group>
      );
    default:
      // Clock tower on a plaza.
      return (
        <group>
          {path}
          <Box w={0.18} h={0.62} d={0.18} p={[0, 0.31, -0.02]} mat={toon(C.wall)} r={0.04} shadow />
          <Part geo={GEO.disc} mat={toon(C.white)} p={[0, 0.5, 0.072]} s={[0.065, 0.065, 1]} />
          <Part geo={GEO.ring} mat={toon(color)} p={[0, 0.5, 0.073]} s={[0.065, 0.065, 0.065]} />
          <Part geo={GEO.cone4} mat={toon(color)} p={[0, 0.7, -0.02]} s={[0.14, 0.16, 0.14]} r={[0, Math.PI / 4, 0]} shadow />
          <Tree x={-0.25} z={0.02} />
          <Tree x={0.25} z={0.04} s={0.9} />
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
