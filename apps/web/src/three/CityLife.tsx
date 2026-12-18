import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, InstancedMesh, Matrix4, MeshBasicMaterial, OctahedronGeometry, Quaternion, SphereGeometry, Vector3 } from "three";
import { useAmbient } from "./quality";
import { lotTransform, TILE_TOP, type TileModel } from "./Tile";
import { chimneyTops, ZONE_SCALE } from "./ZoneBuildings";

/**
 * Ambient life for zoned parcels, in three instanced draw calls total:
 * - smoke puffs rising from every chimney,
 * - a lazy smog haze over industrial clusters (bigger where works sit side by side),
 * - happy twinkles drifting up around civic parcels and the homes next to them.
 * Off in LOW_FX (tier 0); the smog haze (transparent overdraw) needs tier 2. Slow and calm under reduced motion.
 */

const PUFFS_PER_CHIMNEY = 3;
const MAX_PUFFS = 120;
const MAX_SMOG = 40;
const MAX_TWINKLES = 120;

const puffGeo = new SphereGeometry(1, 8, 6);
const smogGeo = new SphereGeometry(1, 10, 8);
const twinkleGeo = new OctahedronGeometry(1, 0);
const puffMat = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.7, depthWrite: false });
const smogMat = new MeshBasicMaterial({ color: "#9c8f86", transparent: true, opacity: 0.18, depthWrite: false });
const twinkleMat = new MeshBasicMaterial({ toneMapped: false });

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const _c = new Color();
const HIDE = new Matrix4().makeScale(0, 0, 0);
const UP = new Vector3(0, 1, 0);

interface Spot {
  x: number;
  y: number;
  z: number;
  /** Size / strength. */
  k: number;
  seed: number;
}

function useInstances(count: number) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < mesh.instanceMatrix.count; i++) mesh.setMatrixAt(i, HIDE);
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }, [count]);
  return ref;
}

export function CityLife({ tiles }: { tiles: TileModel[] }) {
  const { tier, pace } = useAmbient();
  const { chimneys, smog, twinkles } = useMemo(() => {
    const chimneys: Spot[] = [];
    const smog: Spot[] = [];
    const twinkles: Spot[] = [];
    const n = tiles.length;
    tiles.forEach((t, i) => {
      const b = t.building;
      if (!b?.zone) return;
      const lot = lotTransform(t.lot);
      const ox = t.x + lot.x + (t.kind === "resort" ? -0.28 : 0);
      const oz = t.z + lot.z;
      const cos = Math.cos(lot.rot);
      const sin = Math.sin(lot.rot);
      if (b.zone === "industrial") {
        for (const [lx, cy, lz] of chimneyTops(b.level, b.landmark)) {
          // Rotate the local chimney offset by the lot's yaw (same convention as three's rotation.y).
          const cx = lx * cos + lz * sin;
          const cz = -lx * sin + lz * cos;
          chimneys.push({ x: ox + cx * ZONE_SCALE, y: TILE_TOP + cy * ZONE_SCALE, z: oz + cz * ZONE_SCALE, k: 1 + b.level * 0.15, seed: i * 1.7 + lx * 9 });
        }
        const neighbours = [tiles[(i - 1 + n) % n], tiles[(i + 1) % n]].filter((u) => u?.building?.zone === "industrial").length;
        smog.push({ x: ox, y: TILE_TOP + 1.1 + b.level * 0.12, z: oz + 0.1, k: 0.35 + b.level * 0.06 + neighbours * 0.12, seed: i });
      } else if (b.zone === "civic") {
        twinkles.push({ x: ox, y: TILE_TOP + 0.2, z: oz, k: 1 + b.level * 0.25, seed: i });
        for (const u of [tiles[(i - 1 + n) % n], tiles[(i + 1) % n]]) {
          if (u?.building?.zone === "residential") {
            const ul = lotTransform(u.lot);
            twinkles.push({ x: u.x + ul.x, y: TILE_TOP + 0.2, z: u.z + ul.z, k: 0.6, seed: i + 0.5 });
          }
        }
      }
    });
    return { chimneys: chimneys.slice(0, MAX_PUFFS / PUFFS_PER_CHIMNEY), smog: smog.slice(0, MAX_SMOG), twinkles };
  }, [tiles]);

  const puffCount = chimneys.length * PUFFS_PER_CHIMNEY;
  const twinkleSlots = Math.min(MAX_TWINKLES, twinkles.reduce((s, t) => s + Math.round(3 * t.k), 0));
  const puffs = useInstances(puffCount);
  const haze = useInstances(smog.length * 2);
  const stars = useInstances(twinkleSlots);

  // Twinkle colours are fixed per slot (white / gold / mint).
  useLayoutEffect(() => {
    const mesh = stars.current;
    if (!mesh) return;
    const colors = ["#fff6b0", "#ffffff", "#9ff0c0", "#ffd1e6"];
    for (let i = 0; i < Math.max(1, twinkleSlots); i++) mesh.setColorAt(i, _c.set(colors[i % colors.length] ?? "#fff"));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [twinkleSlots, stars]);

  const time = useRef(0);
  useFrame((_, dt) => {
    time.current += Math.min(dt, 0.05) * pace;
    const t = time.current;
    _q.identity();
    const pm = puffs.current;
    if (pm) {
      chimneys.forEach((c, ci) => {
        for (let j = 0; j < PUFFS_PER_CHIMNEY; j++) {
          const k = (t * 0.45 + j / PUFFS_PER_CHIMNEY + c.seed * 0.13) % 1;
          const size = (0.03 + k * 0.07) * c.k * (k > 0.8 ? (1 - k) * 5 : 1);
          _p.set(c.x + k * 0.12 + Math.sin(t + c.seed) * 0.02, c.y + k * 0.45, c.z - k * 0.04);
          _m.compose(_p, _q, _s.setScalar(size));
          pm.setMatrixAt(ci * PUFFS_PER_CHIMNEY + j, _m);
        }
      });
      pm.instanceMatrix.needsUpdate = true;
    }
    const hm = haze.current;
    if (hm) {
      smog.forEach((s, i) => {
        for (let j = 0; j < 2; j++) {
          const a = t * 0.25 + s.seed + j * Math.PI;
          _p.set(s.x + Math.cos(a) * 0.18, s.y + j * 0.08 + Math.sin(t * 0.6 + s.seed) * 0.04, s.z + Math.sin(a) * 0.12);
          const breathe = 1 + Math.sin(t * 0.7 + s.seed + j) * 0.08;
          _m.compose(_p, _q, _s.set(s.k * 1.3 * breathe, s.k * 0.45 * breathe, s.k * breathe));
          hm.setMatrixAt(i * 2 + j, _m);
        }
      });
      hm.instanceMatrix.needsUpdate = true;
    }
    const sm = stars.current;
    if (sm && twinkleSlots > 0) {
      let slot = 0;
      for (const s of twinkles) {
        const n = Math.round(3 * s.k);
        for (let j = 0; j < n && slot < twinkleSlots; j++, slot++) {
          const k = (t * 0.35 + j / n + s.seed * 0.37) % 1;
          const a = j * 2.4 + s.seed;
          _p.set(s.x + Math.cos(a) * 0.3, s.y + k * 0.7, s.z + Math.sin(a) * 0.18);
          _m.compose(_p, _q.setFromAxisAngle(UP, t * 2 + j), _s.setScalar(0.028 * Math.sin(k * Math.PI)));
          sm.setMatrixAt(slot, _m);
        }
      }
      sm.instanceMatrix.needsUpdate = true;
    }
  });

  if (tier === 0) return null;
  return (
    <group>
      <instancedMesh ref={puffs} args={[puffGeo, puffMat, MAX_PUFFS]} frustumCulled={false} raycast={() => null} visible={puffCount > 0} />
      <instancedMesh ref={haze} args={[smogGeo, smogMat, MAX_SMOG * 2]} frustumCulled={false} raycast={() => null} visible={tier >= 2 && smog.length > 0} renderOrder={2} />
      <instancedMesh ref={stars} args={[twinkleGeo, twinkleMat, MAX_TWINKLES]} frustumCulled={false} raycast={() => null} visible={twinkleSlots > 0} />
    </group>
  );
}
