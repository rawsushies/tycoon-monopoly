import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, Matrix4, MeshBasicMaterial, MeshToonMaterial, Quaternion, SphereGeometry, Vector3, type Group, type InstancedMesh, type Mesh } from "three";
import type { GameState } from "@dd/engine";
import { cityStatsOf, metropolisTarget } from "../game/city";
import type { BoardView } from "../game/view";
import { metroSlots, metroState, TOWER_AT } from "./metroModel";
import { PALETTE } from "./palette";
import { useAmbient } from "./quality";
import { TOON_RAMP } from "./toon";
import { windowMat } from "./ZoneBuildings";

const GROUND = 0.1;
const boxGeo = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const bodyMat = new MeshToonMaterial({ color: "#ffffff", gradientMap: TOON_RAMP });
const roofMat = new MeshToonMaterial({ color: "#ffffff", gradientMap: TOON_RAMP });
const towerMat = new MeshToonMaterial({ color: "#f4f1ff", gradientMap: TOON_RAMP });
const accentMat = new MeshToonMaterial({ color: PALETTE.gold, gradientMap: TOON_RAMP });
const stoneMat = new MeshToonMaterial({ color: "#e8e0f2", gradientMap: TOON_RAMP });
const beaconMat = new MeshBasicMaterial({ color: "#fff3a8", toneMapped: false });
const shaftGeo = new CylinderGeometry(0.17, 0.24, 1, 8).translate(0, 0.5, 0);
const crownGeo = new ConeGeometry(0.2, 0.4, 8).translate(0, 0.2, 0);
const ringGeo = new CylinderGeometry(0.26, 0.26, 0.06, 8);
const plinthGeo = new CylinderGeometry(0.3, 0.34, 0.08, 12).translate(0, 0.04, 0);
const beaconGeo = new SphereGeometry(0.07, 10, 8);

const WALLS = ["#fff4e6", "#f3ecff", "#e9f6ff", "#fff0f4", "#eefbf1"];
const NEUTRAL_ROOF = "#cfc6de";
/** Full-growth tower height above the plinth. */
const TOWER_H = 2.1;

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const _c = new Color();

/**
 * The heart of the board: a mini-skyline that grows with everyone's population, roofs in the
 * colours of the players who house the most people, and a metropolis tower that rises as the
 * leading city approaches the metropolis target. Two instanced draws plus a handful of meshes.
 */
export function Metro({ game, view }: { game: GameState; view: BoardView }) {
  const { tier, motion } = useAmbient();
  const allSlots = useMemo(() => metroSlots(), []);
  // LOW_FX keeps every other lot.
  const slots = useMemo(() => (tier === 0 ? allSlots.filter((_, i) => i % 2 === 0) : allSlots), [allSlots, tier]);
  const state = useMemo(() => {
    const shown: GameState = { ...game, properties: view.properties };
    const players = game.players
      .filter((p) => !(view.bankrupt[p.id] ?? p.bankrupt))
      .map((p) => ({ id: p.id, color: p.color, population: cityStatsOf(shown, p.id)?.population ?? 0 }));
    return metroState(slots, players, metropolisTarget(game));
  }, [game, view.properties, view.bankrupt, slots]);

  const bodies = useRef<InstancedMesh>(null);
  const roofs = useRef<InstancedMesh>(null);
  const bands = useRef<InstancedMesh>(null);
  const tower = useRef<Group>(null);
  const top = useRef<Group>(null);
  const beacon = useRef<Mesh>(null);
  // Animated per-slot height (0 = not built) and the tower height, eased towards the model.
  const cur = useRef<Float32Array>(new Float32Array(0));
  const want = useRef<Float32Array>(new Float32Array(0));
  const towerCur = useRef(0);
  const settled = useRef(false);

  useLayoutEffect(() => {
    const n = slots.length;
    if (cur.current.length !== n) cur.current = new Float32Array(n);
    const w = new Float32Array(n);
    state.blocks.forEach((b) => {
      const i = slots.indexOf(b.slot);
      if (i >= 0) w[i] = b.slot.h * b.grow;
    });
    want.current = w;
    settled.current = false;
    const body = bodies.current;
    const roof = roofs.current;
    if (!body || !roof) return;
    for (let i = 0; i < n; i++) {
      const block = state.blocks.find((b) => b.slot === slots[i]);
      body.setColorAt(i, _c.set(WALLS[i % WALLS.length] ?? "#fff"));
      roof.setColorAt(i, _c.set(block?.accent ?? NEUTRAL_ROOF));
    }
    // The first setColorAt adds the instanceColor attribute: recompile once so it is used.
    if (body.instanceColor) {
      if (body.userData.colored !== true) bodyMat.needsUpdate = true;
      body.instanceColor.needsUpdate = true;
      body.userData.colored = true;
    }
    if (roof.instanceColor) {
      if (roof.userData.colored !== true) roofMat.needsUpdate = true;
      roof.instanceColor.needsUpdate = true;
      roof.userData.colored = true;
    }
    if (!motion) {
      cur.current.set(w);
      towerCur.current = state.tower.progress;
    }
  }, [state, slots, motion]);

  useFrame(({ clock }, dt) => {
    const b = beacon.current;
    if (b && motion) b.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.25);
    if (settled.current) return;
    const body = bodies.current;
    const roof = roofs.current;
    const band = bands.current;
    if (!body || !roof || !band) return;
    const k = motion ? Math.min(1, dt * 2.5) : 1;
    let moving = false;
    const c = cur.current;
    const w = want.current;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (!s) continue;
      const target = w[i] ?? 0;
      let h = c[i] ?? 0;
      h += (target - h) * k;
      if (Math.abs(target - h) < 0.002) h = target;
      else moving = true;
      c[i] = h;
      const vis = h > 0.01 ? 1 : 0;
      _m.compose(_p.set(s.x, GROUND, s.z), _q.identity(), _s.set(s.w * vis, Math.max(0.001, h), s.d * vis));
      body.setMatrixAt(i, _m);
      _m.compose(_p.set(s.x, GROUND + h, s.z), _q.identity(), _s.set(s.w * 0.62 * vis, 0.07 * vis, s.d * 0.62 * vis));
      roof.setMatrixAt(i, _m);
      // A lit window band on taller blocks.
      const bandOn = h > 0.3 ? 1 : 0;
      _m.compose(_p.set(s.x, GROUND + h * 0.45, s.z), _q.identity(), _s.set((s.w + 0.012) * bandOn, h * 0.3 * bandOn + 0.001, (s.d + 0.012) * bandOn));
      band.setMatrixAt(i, _m);
    }
    body.instanceMatrix.needsUpdate = true;
    roof.instanceMatrix.needsUpdate = true;
    band.instanceMatrix.needsUpdate = true;
    const tw = state.tower.progress;
    towerCur.current += (tw - towerCur.current) * k;
    if (Math.abs(tw - towerCur.current) < 0.002) towerCur.current = tw;
    else moving = true;
    const th = towerCur.current;
    const g = tower.current;
    if (g) {
      g.visible = th > 0.08;
      const h = 0.15 + th * TOWER_H;
      g.children[1]?.scale.set(1, h, 1);
      if (top.current) top.current.position.y = 0.08 + h;
    }
    settled.current = !moving;
  });

  const accent = state.tower.color ?? PALETTE.gold;
  useLayoutEffect(() => {
    accentMat.color.set(accent);
  }, [accent]);

  return (
    <group>
      <instancedMesh ref={bodies} args={[boxGeo, bodyMat, slots.length]} castShadow={tier >= 2} raycast={() => null} frustumCulled={false} />
      <instancedMesh ref={roofs} args={[boxGeo, roofMat, slots.length]} raycast={() => null} frustumCulled={false} />
      <instancedMesh ref={bands} args={[boxGeo, windowMat, slots.length]} raycast={() => null} frustumCulled={false} />
      <group ref={tower} position={[TOWER_AT[0], GROUND, TOWER_AT[1]]} visible={false}>
        <mesh geometry={plinthGeo} material={stoneMat} raycast={() => null} />
        <mesh geometry={shaftGeo} material={towerMat} position={[0, 0.08, 0]} castShadow={tier >= 2} raycast={() => null} />
        <group ref={top}>
          <mesh geometry={ringGeo} material={accentMat} raycast={() => null} />
          <mesh geometry={crownGeo} material={accentMat} position={[0, 0.03, 0]} raycast={() => null} />
          <mesh ref={beacon} geometry={beaconGeo} material={beaconMat} position={[0, 0.5, 0]} raycast={() => null} />
        </group>
      </group>
    </group>
  );
}
