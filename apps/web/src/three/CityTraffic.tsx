import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, CapsuleGeometry, Color, InstancedMesh, Matrix4, MeshLambertMaterial, OctahedronGeometry, Quaternion, Vector3 } from "three";
import { CELL } from "../game/boardLayout";
import { loopAt, ROAD_HALF, ROAD_R, ROAD_W, ROAD_Y } from "./Park";
import { useAmbient } from "./quality";
import { lotTransform, TILE_TOP, type TileModel } from "./Tile";

/**
 * The city's street life, scaled by how built-up the board is, in four instanced draw calls:
 * - toy cars circling the inner road loop (more as the cities grow),
 * - delivery vans shuttling along the lane in front of shops (cars and vans share two meshes),
 * - tiny pedestrians strolling in front of homes and shops,
 * - birds wheeling over parks.
 * Off in LOW_FX (tier 0); tier 1 keeps only the vehicles. Reduced motion slows everything down.
 */

const MAX_CARS = 6;
const MAX_VANS = 8;
const MAX_WALKERS = 24;
const MAX_BIRDS = 15;
const MAX_VEHICLES = MAX_CARS + MAX_VANS;

const bodyGeo = new BoxGeometry(1, 1, 1);
const capsuleGeo = new CapsuleGeometry(0.5, 1, 2, 6);
const birdGeo = new OctahedronGeometry(1, 0);
const bodyMat = new MeshLambertMaterial();
const cabinMat = new MeshLambertMaterial({ color: "#fffaf0" });
const walkerMat = new MeshLambertMaterial();
const birdMat = new MeshLambertMaterial({ color: "#fdfbff" });

const CAR_COLORS = ["#ff9f43", "#5bc8ff", "#b48cff", "#ffd34d", "#ff6b8b", "#4fd1a5"];
const SHIRTS = ["#ff8fb1", "#5bc8ff", "#ffd34d", "#7ad39a", "#b48cff", "#ff9f43"];
const VAN_COLOR = "#fff3d6";

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const _c = new Color();
const UP = new Vector3(0, 1, 0);
const HIDE = new Matrix4().makeScale(0, 0, 0);

/** A spot on the strip of lawn between the board and the road, in front of a parcel. */
interface LaneSpot {
  /** Fixed coordinate across the lane (x for left/right sides, z for top/bottom). */
  across: number;
  /** Position along the lane. */
  along: number;
  /** True when the lane runs along x (top/bottom rows). */
  alongX: boolean;
  seed: number;
}

function hideAll(mesh: InstancedMesh | null) {
  if (!mesh) return;
  for (let i = 0; i < mesh.instanceMatrix.count; i++) mesh.setMatrixAt(i, HIDE);
  mesh.instanceMatrix.needsUpdate = true;
}

const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function CityTraffic({ tiles, sideLength }: { tiles: TileModel[]; sideLength: number }) {
  const { tier, pace } = useAmbient();
  const half = (sideLength * CELL - CELL * 1.1) / 2;
  // Middle of the lawn strip between the board's inner edge and the road's outer curb.
  const lane = (ROAD_HALF + ROAD_W / 2 + half) / 2;

  const { cars, vans, walkers, birds } = useMemo(() => {
    const vans: LaneSpot[] = [];
    const walkers: (LaneSpot & { color: number })[] = [];
    const birds: { x: number; z: number; seed: number }[] = [];
    let zoned = 0;
    tiles.forEach((t, i) => {
      const zone = t.building?.zone;
      if (!zone) return;
      zoned++;
      const alongX = Math.abs(t.z) >= Math.abs(t.x);
      const spot = { across: alongX ? Math.sign(t.z) * lane : Math.sign(t.x) * lane, along: alongX ? t.x : t.z, alongX, seed: i };
      if (zone === "commercial") vans.push(spot);
      if (zone === "residential" || zone === "commercial") {
        const n = 1 + Math.min(2, t.building!.level >> 1);
        for (let k = 0; k < n; k++) walkers.push({ ...spot, seed: i * 3.1 + k * 1.7, color: (i + k) % SHIRTS.length });
      }
      if (zone === "civic") {
        const lot = lotTransform(t.lot);
        for (let k = 0; k < 3; k++) birds.push({ x: t.x + lot.x, z: t.z + lot.z, seed: i * 2.3 + k * 2.1 });
      }
    });
    const cars = Math.min(MAX_CARS, Math.round(zoned / 3));
    return { cars, vans: vans.slice(0, MAX_VANS), walkers: walkers.slice(0, MAX_WALKERS), birds: birds.slice(0, MAX_BIRDS) };
  }, [tiles, lane]);

  const bodies = useRef<InstancedMesh>(null);
  const cabins = useRef<InstancedMesh>(null);
  const people = useRef<InstancedMesh>(null);
  const flock = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const b = bodies.current;
    if (b) {
      for (let i = 0; i < MAX_VEHICLES; i++) b.setColorAt(i, _c.set(i < cars ? (CAR_COLORS[i % CAR_COLORS.length] ?? "#fff") : VAN_COLOR));
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
    const p = people.current;
    if (p) {
      walkers.forEach((w, i) => p.setColorAt(i, _c.set(SHIRTS[w.color] ?? "#fff")));
      if (p.instanceColor) p.instanceColor.needsUpdate = true;
    }
    hideAll(bodies.current);
    hideAll(cabins.current);
    hideAll(people.current);
    hideAll(flock.current);
  }, [cars, walkers, tier]);

  const time = useRef(0);
  useFrame((_, dt) => {
    time.current += Math.min(dt, 0.05) * pace;
    const t = time.current;
    const b = bodies.current;
    const c = cabins.current;
    if (b && c) {
      // Cars: alternate lanes and directions round the loop.
      for (let i = 0; i < cars; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const off = dir > 0 ? -0.08 : 0.08;
        const u = i / Math.max(1, cars) + rand(i) * 0.1 + t * 0.024 * dir;
        const [x, z] = loopAt(u, ROAD_HALF + off, ROAD_R + off);
        const [nx, nz] = loopAt(u + dir * 0.003, ROAD_HALF + off, ROAD_R + off);
        _q.setFromAxisAngle(UP, Math.atan2(nx - x, nz - z));
        const bob = Math.abs(Math.sin(t * 16 + i * 3)) * 0.006;
        _m.compose(_p.set(x, ROAD_Y + 0.06 + bob, z), _q, _s.set(0.16, 0.07, 0.3));
        b.setMatrixAt(i, _m);
        _m.compose(_p.set(x, ROAD_Y + 0.12 + bob, z), _q, _s.set(0.13, 0.06, 0.15));
        c.setMatrixAt(i, _m);
      }
      // Vans: shuttle back and forth in front of a shop, pausing at each end.
      vans.forEach((v, j) => {
        const slot = MAX_CARS + j;
        const phase = t * 0.5 + rand(v.seed) * 6;
        const k = Math.sin(phase);
        const along = v.along + Math.max(-0.85, Math.min(0.85, k * 1.1)) * CELL * 0.5;
        const heading = Math.cos(phase) >= 0 ? 1 : -1;
        const x = v.alongX ? along : v.across;
        const z = v.alongX ? v.across : along;
        _q.setFromAxisAngle(UP, v.alongX ? (heading > 0 ? Math.PI / 2 : -Math.PI / 2) : heading > 0 ? 0 : Math.PI);
        _m.compose(_p.set(x, ROAD_Y + 0.065, z), _q, _s.set(0.13, 0.11, 0.22));
        b.setMatrixAt(slot, _m);
        // Cab in front.
        _p.set(x + (v.alongX ? heading * 0.09 : 0), ROAD_Y + 0.05, z + (v.alongX ? 0 : heading * 0.09));
        _m.compose(_p, _q, _s.set(0.12, 0.07, 0.06));
        c.setMatrixAt(slot, _m);
      });
      b.count = MAX_CARS + vans.length;
      c.count = MAX_CARS + vans.length;
      b.instanceMatrix.needsUpdate = true;
      c.instanceMatrix.needsUpdate = true;
    }
    const pm = people.current;
    if (pm && tier >= 2) {
      walkers.forEach((w, i) => {
        const phase = t * 0.35 + rand(w.seed) * 9;
        const along = w.along + Math.sin(phase) * CELL * 0.38;
        // Walk a little closer to the board than the vans, on alternating sides of the lane.
        const across = w.across + Math.sign(w.across) * (i % 2 === 0 ? 0.12 : -0.1);
        const step = Math.abs(Math.sin(t * 9 + w.seed)) * 0.012;
        const x = w.alongX ? along : across;
        const z = w.alongX ? across : along;
        _m.compose(_p.set(x, ROAD_Y + 0.04 + step, z), _q.identity(), _s.set(0.045, 0.04, 0.045));
        pm.setMatrixAt(i, _m);
      });
      pm.count = walkers.length;
      pm.instanceMatrix.needsUpdate = true;
    }
    const fm = flock.current;
    if (fm && tier >= 2) {
      birds.forEach((bd, i) => {
        const a = t * 0.9 + bd.seed;
        const r = 0.32 + (i % 3) * 0.08;
        const flap = 0.4 + Math.abs(Math.sin(t * 10 + bd.seed)) * 0.6;
        _q.setFromAxisAngle(UP, -a);
        _m.compose(_p.set(bd.x + Math.cos(a) * r, TILE_TOP + 0.95 + Math.sin(t * 1.3 + bd.seed) * 0.08, bd.z + Math.sin(a) * r), _q, _s.set(0.012, 0.01, 0.06 * flap));
        fm.setMatrixAt(i, _m);
      });
      fm.count = birds.length;
      fm.instanceMatrix.needsUpdate = true;
    }
  });

  if (tier === 0) return null;
  const vehicles = cars + vans.length > 0;
  return (
    <group>
      <instancedMesh ref={bodies} args={[bodyGeo, bodyMat, MAX_VEHICLES]} frustumCulled={false} raycast={() => null} visible={vehicles} castShadow />
      <instancedMesh ref={cabins} args={[bodyGeo, cabinMat, MAX_VEHICLES]} frustumCulled={false} raycast={() => null} visible={vehicles} />
      {tier >= 2 && (
        <>
          <instancedMesh ref={people} args={[capsuleGeo, walkerMat, MAX_WALKERS]} frustumCulled={false} raycast={() => null} visible={walkers.length > 0} />
          <instancedMesh ref={flock} args={[birdGeo, birdMat, MAX_BIRDS]} frustumCulled={false} raycast={() => null} visible={birds.length > 0} />
        </>
      )}
    </group>
  );
}
