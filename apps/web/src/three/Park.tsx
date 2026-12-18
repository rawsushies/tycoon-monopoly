import { useLayoutEffect, useMemo, useRef } from "react";
import { Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Color, Euler, InstancedMesh, Matrix4, Quaternion, Vector3, type Group, type MeshToonMaterial } from "three";
import { frameGeometry } from "./geo";
import { PALETTE } from "./palette";
import { RBox } from "./RBox";
import { worldTime } from "./Sea";
import { TOON_RAMP } from "./toon";
import { Toy } from "./Toy";
import { useAmbient } from "./quality";

const _m = new Matrix4();
const _m2 = new Matrix4();
const _q = new Quaternion();
const _e = new Euler();
const _p = new Vector3();
const _s = new Vector3();
const _c = new Color();
const _l = new Matrix4();
const _l2 = new Matrix4();

/** Deterministic pseudo-random in [0, 1). */
function rand(i: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/* ───────────────────────────── road ───────────────────────────── */

export const ROAD_HALF = 3.28;
export const ROAD_R = 0.8;
export const ROAD_W = 0.36;
export const ROAD_Y = 0.098;

/** Point on a rounded-square loop at fraction u (0..1), anticlockwise seen from above. */
export function loopAt(u: number, half: number, r: number): [number, number] {
  const L = 2 * (half - r);
  const A = (Math.PI * r) / 2;
  const seg = L + A;
  let s = (((u % 1) + 1) % 1) * seg * 4;
  const k = Math.floor(s / seg);
  s -= k * seg;
  let px: number;
  let pz: number;
  if (s < L) {
    px = half;
    pz = -(half - r) + s;
  } else {
    const th = (s - L) / r;
    px = half - r + r * Math.cos(th);
    pz = half - r + r * Math.sin(th);
  }
  for (let i = 0; i < k; i++) {
    const t = px;
    px = -pz;
    pz = t;
  }
  return [px, pz];
}

function RoadDashes() {
  const ref = useRef<InstancedMesh>(null);
  const count = 44;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const [x, z] = loopAt(u, ROAD_HALF, ROAD_R);
      const [nx, nz] = loopAt(u + 0.002, ROAD_HALF, ROAD_R);
      _e.set(0, Math.atan2(nx - x, nz - z), 0);
      _m.compose(_p.set(x, ROAD_Y + 0.004, z), _q.setFromEuler(_e), _s.set(0.035, 0.01, 0.16));
      mesh.setMatrixAt(i, _m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} raycast={() => null}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#fffdf6" />
    </instancedMesh>
  );
}

function Road() {
  const geo = useMemo(
    () => frameGeometry(ROAD_HALF + ROAD_W / 2, ROAD_HALF - ROAD_W / 2, ROAD_R + ROAD_W / 2, ROAD_R - ROAD_W / 2),
    [],
  );
  const curb = useMemo(
    () => frameGeometry(ROAD_HALF + ROAD_W / 2 + 0.04, ROAD_HALF - ROAD_W / 2 - 0.04, ROAD_R + ROAD_W / 2 + 0.04, ROAD_R - ROAD_W / 2 - 0.04),
    [],
  );
  return (
    <group>
      <mesh geometry={curb} position={[0, ROAD_Y - 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <meshToonMaterial color="#fff3df" gradientMap={TOON_RAMP} />
      </mesh>
      <mesh geometry={geo} position={[0, ROAD_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={() => null}>
        <meshToonMaterial color="#cfc8e4" gradientMap={TOON_RAMP} />
      </mesh>
      <RoadDashes />
    </group>
  );
}

interface VehicleProps {
  u0: number;
  speed: number;
  lane: number;
  pace: number;
  motion: boolean;
}

function useDrive({ u0, speed, lane, pace, motion }: VehicleProps) {
  const ref = useRef<Group>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    t.current += Math.min(dt, 0.1) * pace;
    const u = u0 + t.current * speed;
    const half = ROAD_HALF + lane;
    const r = ROAD_R + lane;
    const [x, z] = loopAt(u, half, r);
    const [nx, nz] = loopAt(u + Math.sign(speed) * 0.003, half, r);
    g.position.set(x, ROAD_Y + (motion ? Math.abs(Math.sin(t.current * 18 + u0 * 9)) * 0.008 : 0), z);
    g.rotation.y = Math.atan2(nx - x, nz - z);
  });
  return ref;
}

function Wheels({ z, color = "#5b4f78" }: { z: number[]; color?: string }) {
  return (
    <>
      {z.map((wz) => (
        <mesh key={wz} position={[0, 0.04, wz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.04, 0.04, 0.2, 10]} />
          <Toy color={color} />
        </mesh>
      ))}
    </>
  );
}

function Car({ color, ...drive }: VehicleProps & { color: string }) {
  const ref = useDrive(drive);
  return (
    <group ref={ref}>
      <Wheels z={[-0.1, 0.1]} />
      <RBox args={[0.18, 0.08, 0.34]} radius={0.035} position={[0, 0.08, 0]} castShadow>
        <Toy color={color} />
      </RBox>
      <RBox args={[0.15, 0.08, 0.17]} radius={0.035} position={[0, 0.15, -0.02]}>
        <Toy color="#fffaf0" />
      </RBox>
      <mesh position={[0, 0.155, 0.067]} rotation={[-0.3, 0, 0]}>
        <planeGeometry args={[0.12, 0.05]} />
        <meshBasicMaterial color={PALETTE.window} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.055, 0.09, 0.171]}>
          <circleGeometry args={[0.018, 8]} />
          <meshBasicMaterial color="#fff6b0" />
        </mesh>
      ))}
    </group>
  );
}

function Bus(drive: VehicleProps) {
  const ref = useDrive(drive);
  return (
    <group ref={ref}>
      <Wheels z={[-0.17, 0.17]} />
      <RBox args={[0.2, 0.17, 0.56]} radius={0.05} position={[0, 0.13, 0]} castShadow>
        <Toy color="#ffcf4a" />
      </RBox>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.101, 0.16, 0]} rotation={[0, s * Math.PI / 2, 0]}>
          <planeGeometry args={[0.44, 0.06]} />
          <meshBasicMaterial color={PALETTE.window} />
        </mesh>
      ))}
      <RBox args={[0.21, 0.03, 0.57]} radius={0.012} position={[0, 0.085, 0]}>
        <Toy color="#ff7b9c" />
      </RBox>
      <RBox args={[0.12, 0.03, 0.2]} radius={0.012} position={[0, 0.23, 0]}>
        <Toy color="#fff6ea" />
      </RBox>
    </group>
  );
}

/* ───────────────────────────── fountain ───────────────────────────── */

const DROPS = 18;

function Fountain({ x, z, pace, tier }: { x: number; z: number; pace: number; tier: number }) {
  const drops = useRef<InstancedMesh>(null);
  const ripple = useRef<Group>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.1) * pace;
    const mesh = drops.current;
    if (mesh) {
      for (let i = 0; i < DROPS; i++) {
        const a = (i / DROPS) * Math.PI * 2;
        const life = (t.current * 0.8 + rand(i) ) % 1;
        const r = life * 0.34;
        const y = 0.62 + life * 0.35 - life * life * 0.75;
        const s = 0.028 * (1 - life * 0.4);
        _m.compose(_p.set(Math.cos(a) * r, y, Math.sin(a) * r), _q.identity(), _s.set(s, s * 1.3, s));
        mesh.setMatrixAt(i, _m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (ripple.current) {
      const k = (t.current * 0.6) % 1;
      ripple.current.scale.setScalar(0.4 + k * 0.6);
      ripple.current.children.forEach((c) => {
        const mat = (c as unknown as { material: { opacity: number } }).material;
        mat.opacity = 0.7 * (1 - k);
      });
    }
  });
  return (
    <group position={[x, 0.09, z]}>
      <mesh position={[0, 0.07, 0]} receiveShadow>
        <cylinderGeometry args={[0.52, 0.56, 0.14, 28]} />
        <Toy color="#fff3df" />
      </mesh>
      <mesh position={[0, 0.142, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.46, 28]} />
        <meshToonMaterial color="#86e3f2" gradientMap={TOON_RAMP} emissive="#5fd0e8" emissiveIntensity={0.2} />
      </mesh>
      <group ref={ripple} position={[0, 0.146, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.36, 0.42, 28]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.6} depthWrite={false} />
        </mesh>
      </group>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.06, 0.09, 0.34, 12]} />
        <Toy color="#fff3df" />
      </mesh>
      <mesh position={[0, 0.48, 0]}>
        <cylinderGeometry args={[0.2, 0.08, 0.08, 18]} />
        <Toy color="#ffe1ec" />
      </mesh>
      <mesh position={[0, 0.525, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.17, 18]} />
        <meshBasicMaterial color="#a6eef8" />
      </mesh>
      <mesh position={[0, 0.6, 0]}>
        <sphereGeometry args={[0.055, 12, 10]} />
        <meshBasicMaterial color="#d9fbff" />
      </mesh>
      {tier > 0 && (
        <instancedMesh ref={drops} args={[undefined, undefined, DROPS]} frustumCulled={false} raycast={() => null}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshBasicMaterial color="#c9f6ff" />
        </instancedMesh>
      )}
    </group>
  );
}

/* ───────────────────────────── trees, palms, flowers ───────────────────────────── */

interface TreeDef {
  x: number;
  z: number;
  s: number;
  tone: number;
}

const LEAF_TONES = ["#6fdc96", "#57cf85", "#8be6a8", "#9ee07a"];

/** Round lollipop trees, swaying in the breeze (3 instanced draw calls for all of them). */
function Trees({ trees, pace, motion }: { trees: TreeDef[]; pace: number; motion: boolean }) {
  const trunks = useRef<InstancedMesh>(null);
  const crowns = useRef<InstancedMesh>(null);
  const tops = useRef<InstancedMesh>(null);
  const t = useRef(0);
  useLayoutEffect(() => {
    trees.forEach((tr, i) => {
      _c.set(LEAF_TONES[tr.tone % LEAF_TONES.length] ?? "#6fdc96");
      crowns.current?.setColorAt(i, _c);
      tops.current?.setColorAt(i, _c.offsetHSL(0, 0, 0.05));
    });
    if (crowns.current?.instanceColor) crowns.current.instanceColor.needsUpdate = true;
    if (tops.current?.instanceColor) tops.current.instanceColor.needsUpdate = true;
  }, [trees]);
  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.1) * pace;
    trees.forEach((tr, i) => {
      const sway = motion || pace > 0 ? Math.sin(t.current * 1.3 + tr.x * 0.7 + tr.z) * 0.05 : 0;
      _e.set(sway * 0.5, 0, sway);
      const base = _m2.compose(_p.set(tr.x, 0.09, tr.z), _q.setFromEuler(_e), _s.set(tr.s, tr.s, tr.s));
      trunks.current?.setMatrixAt(i, _m.copy(base).multiply(_l.compose(_p.set(0, 0.12, 0), _q.identity(), _s.set(0.06, 0.24, 0.06))));
      const puff = 1 + Math.sin(t.current * 2 + i) * 0.02;
      crowns.current?.setMatrixAt(i, _m.copy(base).multiply(_l.compose(_p.set(0, 0.4, 0), _q.identity(), _s.set(0.25 * puff, 0.24, 0.25 * puff))));
      tops.current?.setMatrixAt(i, _m.copy(base).multiply(_l.compose(_p.set(0.07, 0.56, 0.05), _q.identity(), _s.set(0.15, 0.15, 0.15))));
    });
    for (const r of [trunks, crowns, tops]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.8, 1, 1, 8]} />
        <Toy color="#c98d5c" />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, trees.length]} castShadow frustumCulled={false}>
        <sphereGeometry args={[1, 18, 14]} />
        <meshToonMaterial gradientMap={TOON_RAMP} />
      </instancedMesh>
      <instancedMesh ref={tops} args={[undefined, undefined, trees.length]} castShadow frustumCulled={false}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshToonMaterial gradientMap={TOON_RAMP} />
      </instancedMesh>
    </group>
  );
}

/** Beach palms on the island's sandy rim (2 instanced draw calls). */
function Palms({ spots, pace }: { spots: [number, number, number][]; pace: number }) {
  const trunks = useRef<InstancedMesh>(null);
  const leaves = useRef<InstancedMesh>(null);
  const t = useRef(0);
  const LEAVES = 6;
  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.1) * pace;
    spots.forEach(([x, z, lean], i) => {
      const sway = Math.sin(t.current * 1.1 + i * 2) * 0.05;
      _e.set(0, lean, 0.22 + sway);
      const base = _m2.compose(_p.set(x, 0, z), _q.setFromEuler(_e), _s.set(1, 1, 1));
      trunks.current?.setMatrixAt(i, _m.copy(base).multiply(_l.compose(_p.set(0, 0.32, 0), _q.identity(), _s.set(0.05, 0.64, 0.05))));
      for (let k = 0; k < LEAVES; k++) {
        const flutter = Math.sin(t.current * 2.4 + k + i) * 0.08;
        _e.set(0.6 + flutter, (k / LEAVES) * Math.PI * 2, 0);
        const leaf = _l2.compose(_p.set(0, 0.64, 0), _q.setFromEuler(_e), _s.set(1, 1, 1));
        leaf.multiply(_l.compose(_p.set(0, 0, 0.17), _q.identity(), _s.set(0.09, 0.025, 0.2)));
        leaves.current?.setMatrixAt(i * LEAVES + k, _m.copy(base).multiply(leaf));
      }
    });
    for (const r of [trunks, leaves]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, spots.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.8, 1, 1, 8]} />
        <Toy color="#c48a57" />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[undefined, undefined, spots.length * LEAVES]} castShadow frustumCulled={false}>
        <sphereGeometry args={[1, 10, 6]} />
        <Toy color="#4fcf86" />
      </instancedMesh>
    </group>
  );
}

const FLOWER_COLORS = ["#ff8fb1", "#ffd84a", "#ffffff", "#b78cff", "#ff9a6b", "#8fd3ff"];

function Flowers({ spots, pace }: { spots: [number, number][]; pace: number }) {
  const heads = useRef<InstancedMesh>(null);
  const t = useRef(0);
  useLayoutEffect(() => {
    spots.forEach((_, i) => heads.current?.setColorAt(i, _c.set(FLOWER_COLORS[i % FLOWER_COLORS.length] ?? "#ffffff")));
    if (heads.current?.instanceColor) heads.current.instanceColor.needsUpdate = true;
  }, [spots]);
  useFrame((_, dt) => {
    const mesh = heads.current;
    if (!mesh) return;
    t.current += Math.min(dt, 0.1) * pace;
    spots.forEach(([x, z], i) => {
      const sway = Math.sin(t.current * 2 + x * 2 + z) * 0.012;
      _m.compose(_p.set(x + sway, 0.13, z + sway * 0.5), _q.identity(), _s.set(0.045, 0.03, 0.045));
      mesh.setMatrixAt(i, _m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={heads} args={[undefined, undefined, spots.length]} frustumCulled={false} raycast={() => null}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshToonMaterial gradientMap={TOON_RAMP} emissive="#ffffff" emissiveIntensity={0.12} />
    </instancedMesh>
  );
}

/* ───────────────────────────── butterflies ───────────────────────────── */

const BUTTERFLY_COLORS = ["#ff8fb1", "#ffd84a", "#a98bff", "#8fd3ff", "#ffffff"];

function Butterflies({ pace }: { pace: number }) {
  const wings = useRef<InstancedMesh>(null);
  const n = 5;
  const t = useRef(0);
  useLayoutEffect(() => {
    for (let i = 0; i < n * 2; i++) wings.current?.setColorAt(i, _c.set(BUTTERFLY_COLORS[Math.floor(i / 2) % BUTTERFLY_COLORS.length] ?? "#fff"));
    if (wings.current?.instanceColor) wings.current.instanceColor.needsUpdate = true;
  }, []);
  useFrame((_, dt) => {
    const mesh = wings.current;
    if (!mesh) return;
    t.current += Math.min(dt, 0.1) * pace;
    for (let i = 0; i < n; i++) {
      const k = t.current * 0.35 + i * 7.1;
      const x = Math.sin(k * 0.9 + i) * 2.4 + Math.sin(k * 2.3) * 0.3;
      const z = Math.cos(k * 0.7 + i * 2) * 2.4 + Math.cos(k * 1.9) * 0.3;
      const y = 0.45 + Math.abs(Math.sin(k * 3.1)) * 0.25;
      const dx = Math.cos(k * 0.9 + i) * 0.9;
      const dz = -Math.sin(k * 0.7 + i * 2) * 0.7;
      const yaw = Math.atan2(dx, dz);
      const flap = Math.sin(t.current * 22 + i * 3) * 0.9;
      for (const side of [-1, 1]) {
        _e.set(0, yaw, side * (0.25 + flap * 0.6));
        _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(1, 1, 1));
        _m.multiply(_m2.compose(_p.set(side * 0.04, 0, 0), _q.identity(), _s.set(0.08, 0.006, 0.07)));
        mesh.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), _m);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={wings} args={[undefined, undefined, n * 2]} frustumCulled={false} raycast={() => null}>
      <sphereGeometry args={[1, 8, 4]} />
      <meshBasicMaterial />
    </instancedMesh>
  );
}

/* ───────────────────────────── lamps ───────────────────────────── */

function Lamps({ spots }: { spots: [number, number][] }) {
  const glow = useRef<MeshToonMaterial>(null);
  useFrame(() => {
    if (glow.current) glow.current.emissiveIntensity = 0.15 + worldTime.dusk * 1.1;
  });
  return (
    <group>
      {spots.map(([x, z]) => (
        <group key={`${x}:${z}`} position={[x, 0.09, z]}>
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.015, 0.02, 0.4, 6]} />
            <Toy color="#6f5f97" />
          </mesh>
          <mesh position={[0, 0.42, 0]}>
            <sphereGeometry args={[0.05, 12, 10]} />
            <meshToonMaterial ref={glow} color="#fff3b0" emissive="#ffd86b" emissiveIntensity={0.2} gradientMap={TOON_RAMP} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** The central park: a road with toy traffic, a fountain, trees, flowers, butterflies and lamps. */
export function Park({ inner, dusk }: { inner: number; dusk: number }) {
  const { tier, motion, pace } = useAmbient();
  const half = inner / 2;
  const trees = useMemo<TreeDef[]>(
    () => [
      { x: -2.75, z: -2.72, s: 1.05, tone: 0 },
      { x: -2.25, z: -2.92, s: 0.7, tone: 2 },
      { x: 2.75, z: -2.7, s: 1, tone: 1 },
      { x: 2.3, z: -2.95, s: 0.65, tone: 3 },
      { x: -2.7, z: 2.62, s: 1.1, tone: 1 },
      { x: -2.2, z: 2.85, s: 0.72, tone: 3 },
      { x: 2.72, z: 2.6, s: 0.95, tone: 0 },
      { x: 2.75, z: 2.0, s: 0.65, tone: 2 },
      { x: -2.85, z: 0.2, s: 0.75, tone: 2 },
      { x: 2.85, z: -0.3, s: 0.8, tone: 1 },
    ],
    [],
  );
  const flowers = useMemo<[number, number][]>(() => {
    const out: [number, number][] = [];
    // Flower borders between the road and the board.
    const edge = (ROAD_HALF + ROAD_W / 2 + half) / 2 + 0.02;
    for (let i = 0; i < 44; i++) {
      const side = i % 4;
      const along = -half + 0.5 + rand(i) * (inner - 1);
      const off = (rand(i + 100) - 0.5) * 0.12;
      const p: [number, number] =
        side === 0 ? [along, edge + off] : side === 1 ? [along, -edge + off] : side === 2 ? [edge + off, along] : [-edge + off, along];
      out.push(p);
    }
    // A ring of flowers around the fountain and little clumps under the trees.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      out.push([Math.cos(a) * 0.68, 2.35 + Math.sin(a) * 0.62]);
    }
    for (let i = 0; i < 12; i++) {
      const tr = trees[i % trees.length];
      if (tr) out.push([tr.x + (rand(i + 50) - 0.5) * 0.6, tr.z + (rand(i + 70) - 0.5) * 0.6]);
    }
    return tier === 0 ? out.filter((_, i) => i % 2 === 0) : out;
  }, [half, inner, trees, tier]);
  const palms = useMemo<[number, number, number][]>(
    () => [
      [-half - 1.45, -half - 1.4, 0.6],
      [half + 1.4, -half - 1.45, 2.2],
      [-half - 1.4, half + 1.35, -0.9],
      [half + 1.45, half + 1.4, -2.4],
    ],
    [half],
  );
  const lamps = useMemo<[number, number][]>(() => {
    const o = ROAD_HALF - ROAD_W / 2 - 0.12;
    return [
      [o, 0.9],
      [-o, -0.9],
      [1.2, o],
      [-1.2, -o],
    ];
  }, []);
  return (
    <group>
      <Road />
      <Car u0={0.05} speed={0.028} lane={-0.08} color="#ff8fb1" pace={pace} motion={motion} />
      <Car u0={0.55} speed={0.028} lane={-0.08} color="#6fe0b0" pace={pace} motion={motion} />
      <Bus u0={0.3} speed={-0.02} lane={0.08} pace={pace} motion={motion} />
      <Fountain x={0} z={2.35} pace={pace} tier={tier} />
      <Trees trees={trees} pace={pace} motion={motion} />
      <Palms spots={palms} pace={pace} />
      <Flowers spots={flowers} pace={pace} />
      <Lamps spots={lamps} />
      {tier >= 2 && <Butterflies pace={pace} />}
      {tier >= 1 && dusk > 0.4 && (
        <Sparkles count={40} scale={[inner * 0.9, 1.2, inner * 0.9]} position={[0, 0.8, 0]} size={4} speed={0.3 * pace} color="#fff1a0" opacity={Math.min(1, dusk * 1.3)} />
      )}
    </group>
  );
}
