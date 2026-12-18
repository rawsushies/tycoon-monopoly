import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Matrix4,
  MeshBasicMaterial,
  MeshToonMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Group,
  type InstancedMesh,
  type Mesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { GameState } from "@dd/engine";
import { cityStatsOf, metropolisTarget } from "../game/city";
import type { BoardView } from "../game/view";
import { metroSlots, metroState, metroStyle, TOWER_AT, type MetroSlot, type MetroStyle } from "./metroModel";
import { PALETTE } from "./palette";
import { useAmbient } from "./quality";
import { TOON_RAMP } from "./toon";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { windowMat } from "./ZoneBuildings";

const GROUND = 0.1;
// ── Unit geometries (bottom at y = 0), scaled per instance ──
const bodyGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.12).translate(0, 0.5, 0);
const capGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.3).translate(0, 0.5, 0);
const boxGeo = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const domeGeo = new SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
const gableGeo = new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
const tankGeo = (() => {
  const legs = new CylinderGeometry(0.42, 0.42, 0.35, 8).translate(0, 0.175, 0);
  const drum = new CylinderGeometry(0.5, 0.5, 0.65, 10).translate(0, 0.35 + 0.325, 0);
  const hat = new ConeGeometry(0.55, 0.3, 10).translate(0, 1.15, 0);
  const g = mergeGeometries([legs.toNonIndexed(), drum.toNonIndexed(), hat.toNonIndexed()]) ?? drum;
  return g;
})();
const antennaGeo = (() => {
  const mast = new CylinderGeometry(0.5, 0.5, 1, 5).translate(0, 0.5, 0);
  const ball = new SphereGeometry(1.6, 8, 6).translate(0, 1, 0);
  return mergeGeometries([mast.toNonIndexed(), ball.toNonIndexed()]) ?? mast;
})();
const gardenGeo = new SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
/** Four window rows round a unit box: scales with the block, one draw for every facade. */
const windowsGeo: BufferGeometry = (() => {
  const parts: BufferGeometry[] = [];
  for (const y of [0.3, 0.5, 0.7]) {
    parts.push(new BoxGeometry(0.7, 0.085, 0.03).translate(0, y, 0.5));
    parts.push(new BoxGeometry(0.7, 0.085, 0.03).translate(0, y, -0.5));
    parts.push(new BoxGeometry(0.03, 0.085, 0.7).translate(0.5, y, 0));
    parts.push(new BoxGeometry(0.03, 0.085, 0.7).translate(-0.5, y, 0));
  }
  const g = mergeGeometries(parts) ?? new BoxGeometry(0, 0, 0);
  parts.forEach((q) => q.dispose());
  return g;
})();

const bodyMat = new MeshToonMaterial({ color: "#ffffff", gradientMap: TOON_RAMP });
const roofMat = new MeshToonMaterial({ color: "#ffffff", gradientMap: TOON_RAMP });
const capMat = new MeshToonMaterial({ color: "#ffffff", gradientMap: TOON_RAMP });
const awningMat = new MeshToonMaterial({ color: "#ffffff", gradientMap: TOON_RAMP });
const tankMat = new MeshToonMaterial({ color: "#c98f62", gradientMap: TOON_RAMP });
const antennaMat = new MeshToonMaterial({ color: "#f3f0fa", emissive: "#ff8fa3", emissiveIntensity: 0.2, gradientMap: TOON_RAMP });
const gardenMat = new MeshToonMaterial({ color: "#7bd88f", gradientMap: TOON_RAMP });
const towerMat = new MeshToonMaterial({ color: "#f4f1ff", gradientMap: TOON_RAMP });
const accentMat = new MeshToonMaterial({ color: PALETTE.gold, gradientMap: TOON_RAMP });
const stoneMat = new MeshToonMaterial({ color: "#e8e0f2", gradientMap: TOON_RAMP });
const beaconMat = new MeshBasicMaterial({ color: "#fff3a8", toneMapped: false });
const shaftGeo = new CylinderGeometry(0.17, 0.24, 1, 8).translate(0, 0.5, 0);
const crownGeo = new ConeGeometry(0.2, 0.4, 8).translate(0, 0.2, 0);
const ringGeo = new CylinderGeometry(0.26, 0.26, 0.06, 8);
const plinthGeo = new CylinderGeometry(0.3, 0.34, 0.08, 12).translate(0, 0.04, 0);
const beaconGeo = new SphereGeometry(0.07, 10, 8);
/** Lit window rings up the tower shaft (unit height, scaled with it). */
const towerWinGeo = (() => {
  const rings = [0.25, 0.45, 0.65, 0.85].map((y) => new CylinderGeometry(0.245 - y * 0.07, 0.245 - y * 0.07, 0.05, 8).translate(0, y, 0).toNonIndexed());
  return mergeGeometries(rings) ?? rings[0]!;
})();

const WALLS = ["#fff4e6", "#f3ecff", "#e9f6ff", "#fff0f4", "#eefbf1", "#fffbe0"];
const NEUTRAL_ROOF = "#cfc6de";
const CREAM = "#fff8ec";
/** Full-growth tower height above the plinth. */
const TOWER_H = 2.1;
/** Chibi proportions: lots render a bit wider and squatter than their model footprint. */
const FOOT = 1.15;
const SQUAT = 0.92;
/** Growth spring (per second²) and damping: a gentle overshoot as blocks rise. */
const SPRING = 38;
const DAMP = 8;

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const _c = new Color();
const _a = new Color();
const WHITE = new Color("#ffffff");

/** Per-lot instance indices: every part mesh holds one instance per lot (hidden = zero scale). */
interface Lot {
  slot: MetroSlot;
  style: MetroStyle;
  w: number;
  d: number;
}

const setColor = (mesh: InstancedMesh | null, i: number, c: Color) => mesh?.setColorAt(i, c);
function flushColors(mesh: InstancedMesh | null, mat: MeshToonMaterial) {
  if (!mesh?.instanceColor) return;
  // The first setColorAt adds the instanceColor attribute: recompile once so it is used.
  if (mesh.userData.colored !== true) mat.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.userData.colored = true;
}

/**
 * The heart of the board: a chibi mini-skyline that grows with everyone's population, roofs,
 * awnings and rooftop props in the colours of the players who house the most people, and a
 * metropolis tower that rises as the leading city approaches the metropolis target.
 * Ten instanced draws (one per part) plus a handful of meshes for the tower.
 */
export function Metro({ game, view }: { game: GameState; view: BoardView }) {
  const { tier, motion } = useAmbient();
  const allSlots = useMemo(() => metroSlots(), []);
  // LOW_FX keeps every other lot.
  const slots = useMemo(() => (tier === 0 ? allSlots.filter((_, i) => i % 2 === 0) : allSlots), [allSlots, tier]);
  const lots = useMemo<Lot[]>(() => slots.map((slot) => ({ slot, style: metroStyle(slot), w: slot.w * FOOT, d: slot.d * FOOT })), [slots]);
  const state = useMemo(() => {
    const shown: GameState = { ...game, properties: view.properties };
    const players = game.players
      .filter((p) => !(view.bankrupt[p.id] ?? p.bankrupt))
      .map((p) => ({ id: p.id, color: p.color, population: cityStatsOf(shown, p.id)?.population ?? 0 }));
    return metroState(slots, players, metropolisTarget(game));
  }, [game, view.properties, view.bankrupt, slots]);

  const n = lots.length;
  const lower = useRef<InstancedMesh>(null);
  const upper = useRef<InstancedMesh>(null);
  const winLo = useRef<InstancedMesh>(null);
  const winHi = useRef<InstancedMesh>(null);
  const awnings = useRef<InstancedMesh>(null);
  const caps = useRef<InstancedMesh>(null);
  const domes = useRef<InstancedMesh>(null);
  const gables = useRef<InstancedMesh>(null);
  const tanks = useRef<InstancedMesh>(null);
  const antennas = useRef<InstancedMesh>(null);
  const gardens = useRef<InstancedMesh>(null);
  const tower = useRef<Group>(null);
  const top = useRef<Group>(null);
  const beacon = useRef<Mesh>(null);
  // Animated per-slot height (0 = not built) + spring velocity, and the tower height.
  const cur = useRef<Float32Array>(new Float32Array(0));
  const vel = useRef<Float32Array>(new Float32Array(0));
  const want = useRef<Float32Array>(new Float32Array(0));
  const towerCur = useRef(0);
  const settled = useRef(false);

  useLayoutEffect(() => {
    if (cur.current.length !== n) {
      cur.current = new Float32Array(n);
      vel.current = new Float32Array(n);
    }
    const w = new Float32Array(n);
    const accents: (string | null)[] = new Array<string | null>(n).fill(null);
    state.blocks.forEach((b) => {
      const i = slots.indexOf(b.slot);
      if (i < 0) return;
      w[i] = b.slot.h * b.grow * SQUAT;
      accents[i] = b.accent;
    });
    want.current = w;
    settled.current = false;
    for (let i = 0; i < n; i++) {
      const lot = lots[i];
      if (!lot) continue;
      const acc = accents[i] ?? NEUTRAL_ROOF;
      _a.set(acc);
      // Walls: pastel, nudged towards the owner's colour so a district of blocks reads as "theirs".
      _c.set(WALLS[i % WALLS.length] ?? "#fff").lerp(_a, accents[i] ? 0.14 : 0);
      setColor(lower.current, i, _c);
      setColor(upper.current, i, _c.lerp(_a, 0.06));
      setColor(awnings.current, i, _a);
      setColor(domes.current, i, _c.copy(_a).lerp(WHITE, 0.3));
      setColor(gables.current, i, _a);
      setColor(caps.current, i, lot.style.roof === "flat" ? _a : _c.set(CREAM));
    }
    flushColors(lower.current, bodyMat);
    flushColors(upper.current, bodyMat);
    flushColors(awnings.current, awningMat);
    flushColors(domes.current, roofMat);
    flushColors(gables.current, roofMat);
    flushColors(caps.current, capMat);
    if (!motion) {
      cur.current.set(w);
      vel.current.fill(0);
      towerCur.current = state.tower.progress;
    }
  }, [state, slots, lots, n, motion]);

  useFrame(({ clock }, rawDt) => {
    const b = beacon.current;
    if (b && motion) b.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.25);
    if (settled.current) return;
    const parts = [lower, upper, winLo, winHi, awnings, caps, domes, gables, tanks, antennas, gardens].map((r) => r.current);
    if (parts.some((m) => !m)) return;
    const [lo, up, wl, wh, aw, cap, dome, gable, tank, ant, gar] = parts as [InstancedMesh, InstancedMesh, InstancedMesh, InstancedMesh, InstancedMesh, InstancedMesh, InstancedMesh, InstancedMesh, InstancedMesh, InstancedMesh, InstancedMesh];
    const dt = Math.min(0.05, rawDt);
    let moving = false;
    const c = cur.current;
    const v = vel.current;
    const w = want.current;
    const put = (mesh: InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      _m.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz));
      mesh.setMatrixAt(i, _m);
    };
    for (let i = 0; i < n; i++) {
      const lot = lots[i];
      if (!lot) continue;
      const target = w[i] ?? 0;
      let h = c[i] ?? 0;
      if (motion) {
        // Damped spring: a gentle pop past the target, then settle.
        let vi = v[i] ?? 0;
        vi += ((target - h) * SPRING - vi * DAMP) * dt;
        h += vi * dt;
        if (target === 0 && h < 0) h = 0;
        if (Math.abs(target - h) < 0.002 && Math.abs(vi) < 0.01) {
          h = target;
          vi = 0;
        } else moving = true;
        v[i] = vi;
      } else h = target;
      c[i] = h;
      const { x, z } = lot.slot;
      const { style } = lot;
      const on = h > 0.01 ? 1 : 0;
      const hh = Math.max(0.001, h);
      const lw = lot.w * on;
      const ld = lot.d * on;
      // Body: a single block, or a wide base and a stepped-back upper tier.
      const baseH = style.setback ? hh * 0.6 : hh;
      put(lo, i, x, GROUND, z, lw, baseH, ld);
      put(wl, i, x, GROUND, z, lw, baseH * (h > 0.2 ? 1 : 0.001), ld);
      const tw = style.setback ? 0.74 : 0;
      put(up, i, x, GROUND + baseH, z, lw * tw, Math.max(0.001, hh - baseH), ld * tw);
      put(wh, i, x, GROUND + baseH, z, lw * tw, Math.max(0.001, hh - baseH), ld * tw);
      // Shop awning over the door, in the owner colour.
      const awOn = h > 0.12 ? 1 : 0;
      put(aw, i, x, GROUND + Math.min(0.13, hh * 0.32), z, lw * 1.08 * awOn, 0.035, ld * 1.08 * awOn);
      // Roof: cornice cap on every block, then a dome / pitched roof / flat roof with a prop.
      const topW = style.setback ? lw * tw : lw;
      const topD = style.setback ? ld * tw : ld;
      const roofY = GROUND + hh;
      put(cap, i, x, roofY - 0.015, z, topW * 1.06, 0.06 * on, topD * 1.06);
      const isDome = style.roof === "dome" ? 1 : 0;
      const isGable = style.roof === "gable" ? 1 : 0;
      const r = Math.min(topW, topD);
      put(dome, i, x, roofY + 0.03, z, topW * 0.36 * isDome, r * 0.5 * isDome, topD * 0.36 * isDome);
      put(gable, i, x, roofY + 0.03, z, topW * 0.72 * isGable, r * 0.75 * isGable, topD * 0.72 * isGable);
      const prop = style.prop;
      const tk = prop === "tank" ? on : 0;
      put(tank, i, x + topW * 0.18, roofY + 0.04, z - topD * 0.12, 0.08 * tk, 0.13 * tk, 0.08 * tk);
      const gd = prop === "garden" ? on : 0;
      put(gar, i, x, roofY + 0.04, z, topW * 0.36 * gd, 0.06 * gd, topD * 0.36 * gd);
      const an = prop === "antenna" ? on : 0;
      const anY = roofY + 0.03 + (isDome ? r * 0.48 : isGable ? r * 0.7 : 0);
      put(ant, i, x, anY, z, 0.014 * an, 0.22 * an, 0.014 * an);
    }
    for (const m of parts) if (m) m.instanceMatrix.needsUpdate = true;
    const tw = state.tower.progress;
    const k = motion ? Math.min(1, dt * 2.5) : 1;
    towerCur.current += (tw - towerCur.current) * k;
    if (Math.abs(tw - towerCur.current) < 0.002) towerCur.current = tw;
    else moving = true;
    const th = towerCur.current;
    const g = tower.current;
    if (g) {
      g.visible = th > 0.08;
      const h = 0.15 + th * TOWER_H;
      g.children[1]?.scale.set(1, h, 1);
      g.children[2]?.scale.set(1, h, 1);
      if (top.current) top.current.position.y = 0.08 + h;
    }
    settled.current = !moving;
  });

  const accent = state.tower.color ?? PALETTE.gold;
  useLayoutEffect(() => {
    accentMat.color.set(accent);
  }, [accent]);

  const shadow = tier >= 2;
  const inst = (ref: RefObject<InstancedMesh | null>, geo: BufferGeometry, mat: MeshToonMaterial, cast = false) => (
    <instancedMesh ref={ref} args={[geo, mat, n]} castShadow={cast && shadow} raycast={() => null} frustumCulled={false} />
  );
  return (
    <group key={n}>
      {inst(lower, bodyGeo, bodyMat, true)}
      {inst(upper, bodyGeo, bodyMat, true)}
      {inst(winLo, windowsGeo, windowMat)}
      {inst(winHi, windowsGeo, windowMat)}
      {inst(awnings, boxGeo, awningMat)}
      {inst(caps, capGeo, capMat)}
      {inst(domes, domeGeo, roofMat)}
      {inst(gables, gableGeo, roofMat)}
      {inst(tanks, tankGeo, tankMat)}
      {inst(antennas, antennaGeo, antennaMat)}
      {inst(gardens, gardenGeo, gardenMat)}
      <group ref={tower} position={[TOWER_AT[0], GROUND, TOWER_AT[1]]} visible={false}>
        <mesh geometry={plinthGeo} material={stoneMat} raycast={() => null} />
        <mesh geometry={shaftGeo} material={towerMat} position={[0, 0.08, 0]} castShadow={shadow} raycast={() => null} />
        <mesh geometry={towerWinGeo} material={windowMat} position={[0, 0.08, 0]} raycast={() => null} />
        <group ref={top}>
          <mesh geometry={ringGeo} material={accentMat} raycast={() => null} />
          <mesh geometry={crownGeo} material={accentMat} position={[0, 0.03, 0]} raycast={() => null} />
          <mesh ref={beacon} geometry={beaconGeo} material={beaconMat} position={[0, 0.5, 0]} raycast={() => null} />
        </group>
      </group>
    </group>
  );
}
