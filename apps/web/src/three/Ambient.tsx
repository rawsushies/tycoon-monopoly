import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  CanvasTexture,

  Euler,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Group,
  type Mesh,
} from "three";
import { PALETTE } from "./palette";
import { RBox } from "./RBox";
import { castSeaShadow, SEA_LEVEL } from "./Sea";
import { TOON_RAMP } from "./toon";
import { Toy } from "./Toy";
import { useAmbient } from "./quality";

// Light comes from (6, 12, 7): shadows fall towards -x/-z by this much per unit of height.
const SUN_DX = -6 / 12;
const SUN_DZ = -7 / 12;

const _m = new Matrix4();
const _q = new Quaternion();
const _e = new Euler();
const _p = new Vector3();
const _s = new Vector3();
const _base = new Matrix4();
const _hinge = new Matrix4();
const _wing = new Matrix4();
const _l = new Matrix4();

/* ───────────────────────────── clouds ───────────────────────────── */

interface CloudDef {
  r: number;
  a: number;
  y: number;
  s: number;
  speed: number;
}

const PUFFS: [number, number, number, number][] = [
  [0, 0, 0, 0.55],
  [0.5, -0.1, 0.06, 0.4],
  [-0.5, -0.12, 0, 0.38],
  [0.18, 0.26, -0.05, 0.4],
  [-0.2, 0.12, 0.2, 0.3],
];

/** Fat toy clouds orbiting the island, all puffs in one instanced draw call. */
function Clouds({ pace, motion }: { pace: number; motion: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const clouds = useMemo<CloudDef[]>(
    () => [
      { r: 9.6, a: 0.3, y: 1.9, s: 1.3, speed: 0.012 },
      { r: 10.5, a: 1.3, y: 2.4, s: 1.1, speed: 0.01 },
      { r: 9.2, a: 2.3, y: 1.7, s: 0.95, speed: 0.014 },
      { r: 10.2, a: 3.2, y: 2.2, s: 1.25, speed: 0.011 },
      { r: 9.4, a: 4.2, y: 1.8, s: 1.0, speed: 0.013 },
      { r: 11, a: 5.2, y: 2.6, s: 1.3, speed: 0.009 },
      { r: 9.8, a: 5.9, y: 2.0, s: 0.85, speed: 0.012 },
    ],
    [],
  );
  const t = useRef(0);
  useFrame((_, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    t.current += Math.min(dt, 0.1) * pace * (motion ? 1 : 0.5);
    let i = 0;
    for (const c of clouds) {
      const a = c.a + t.current * c.speed;
      // Slightly elliptical, pushed back on the far side so clouds frame rather than cover the board.
      const cx = Math.cos(a) * c.r * 1.08;
      const cz = Math.sin(a) * c.r * 0.95 - (Math.sin(a) < 0 ? 1.6 : 0);
      const cy = c.y + Math.sin(t.current * 0.4 + c.a) * 0.12;
      for (const [px, py, pz, pr] of PUFFS) {
        const breathe = 1 + Math.sin(t.current * 0.8 + i) * 0.03;
        _p.set(cx + px * c.s, cy + py * c.s, cz + pz * c.s);
        _s.set(pr * c.s * breathe, pr * c.s * 0.82 * breathe, pr * c.s * breathe);
        _m.compose(_p, _q.identity(), _s);
        mesh.setMatrixAt(i++, _m);
      }
      castSeaShadow(cx + (cy - SEA_LEVEL) * SUN_DX, cz + (cy - SEA_LEVEL) * SUN_DZ, 1.25 * c.s, 1);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, clouds.length * PUFFS.length]} frustumCulled={false}>
      <sphereGeometry args={[1, 18, 12]} />
      <meshToonMaterial color="#ffffff" gradientMap={TOON_RAMP} emissive="#dfeeff" emissiveIntensity={0.35} />
    </instancedMesh>
  );
}

/* ───────────────────────────── seagulls ───────────────────────────── */

/** A small flock of gulls lazily circling, flapping and gliding (3 instanced draw calls). */
function Gulls({ pace }: { pace: number }) {
  const bodies = useRef<InstancedMesh>(null);
  const wings = useRef<InstancedMesh>(null);
  const birds = useMemo(
    () => [
      { cx: -3, cz: -9, r: 3.2, y: 4.6, speed: 0.45, phase: 0 },
      { cx: -3, cz: -9, r: 2.6, y: 5.0, speed: 0.45, phase: 1.9 },
      { cx: 8, cz: 4, r: 2.8, y: 4.2, speed: -0.5, phase: 0.7 },
      { cx: 9, cz: -6, r: 2.4, y: 4.8, speed: 0.55, phase: 2.6 },
    ],
    [],
  );
  const t = useRef(0);
  useFrame((_, dt) => {
    const b = bodies.current;
    const w = wings.current;
    if (!b || !w) return;
    t.current += Math.min(dt, 0.1) * pace;
    birds.forEach((bird, i) => {
      const a = bird.phase + t.current * bird.speed;
      const x = bird.cx + Math.cos(a) * bird.r;
      const z = bird.cz + Math.sin(a) * bird.r;
      const y = bird.y + Math.sin(t.current * 0.9 + i) * 0.25;
      const dir = Math.sign(bird.speed);
      const yaw = Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir) + Math.PI / 2;
      _e.set(0, yaw, -0.35 * dir);
      _q.setFromEuler(_e);
      _p.set(x, y, z);
      _s.set(1, 1, 1);
      const base = _base.compose(_p, _q, _s);
      b.setMatrixAt(i, _m.copy(base).multiply(_l.makeScale(0.07, 0.06, 0.18)));
      // Flap in bursts, then glide.
      const cycle = (t.current * 0.35 + i * 0.37) % 1;
      const flap = cycle < 0.45 ? Math.sin(t.current * 14 + i) * 0.55 : 0.12;
      for (const side of [-1, 1]) {
        _e.set(0, 0, side * flap);
        _q.setFromEuler(_e);
        const hinge = _hinge.compose(_p.set(side * 0.04, 0.02, 0), _q, _s.set(1, 1, 1));
        const wing = _wing.compose(_p.set(side * 0.16, 0, 0), _q.identity(), _s.set(0.3, 0.018, 0.1));
        w.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), _m.copy(base).multiply(hinge).multiply(wing));
      }
      if (i === 0) castSeaShadow(x + (y - SEA_LEVEL) * SUN_DX, z + (y - SEA_LEVEL) * SUN_DZ, 0.35, 0.8);
    });
    b.instanceMatrix.needsUpdate = true;
    w.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={bodies} args={[undefined, undefined, birds.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <Toy color="#ffffff" />
      </instancedMesh>
      <instancedMesh ref={wings} args={[undefined, undefined, birds.length * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <Toy color="#eef3fb" />
      </instancedMesh>
    </group>
  );
}

/* ───────────────────────────── boats ───────────────────────────── */

function useSail(path: (t: number) => [number, number], speed: number, pace: number, roll = 0.08) {
  const ref = useRef<Group>(null);
  const t = useRef(Math.random() * 100);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    t.current += Math.min(dt, 0.1) * pace;
    const u = t.current * speed;
    const [x, z] = path(u);
    const [nx, nz] = path(u + 0.01);
    g.position.set(x, SEA_LEVEL + 0.03 + Math.sin(t.current * 2.1) * 0.035, z);
    g.rotation.set(Math.sin(t.current * 1.7) * roll * 0.6, Math.atan2(nx - x, nz - z), Math.sin(t.current * 1.3) * roll);
  });
  return ref;
}

function Wake() {
  return (
    <mesh position={[0, 0.02, -0.45]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.32, 16, Math.PI * 0.15, Math.PI * 0.7]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.55} depthWrite={false} />
    </mesh>
  );
}

function Sailboat({ pace }: { pace: number }) {
  const ref = useSail((u) => [Math.cos(u) * 9.2, Math.sin(u) * 7.4 + 0.6], 0.05, pace);
  return (
    <group ref={ref} scale={1.25}>
      <RBox args={[0.34, 0.14, 0.7]} radius={0.06} position={[0, 0.05, 0]}>
        <Toy color="#ff8f6b" />
      </RBox>
      <RBox args={[0.3, 0.04, 0.62]} radius={0.02} position={[0, 0.13, 0]}>
        <Toy color="#fff6ea" />
      </RBox>
      <mesh position={[0, 0.42, 0.02]}>
        <cylinderGeometry args={[0.015, 0.015, 0.6, 6]} />
        <Toy color="#c98d5c" />
      </mesh>
      <mesh position={[0.005, 0.42, -0.08]} rotation={[0, Math.PI / 2, 0]} scale={[1, 1, 0.08]}>
        <coneGeometry args={[0.2, 0.5, 3]} />
        <Toy color="#ffffff" />
      </mesh>
      <mesh position={[0, 0.74, 0.02]}>
        <boxGeometry args={[0.005, 0.06, 0.1]} />
        <Toy color={PALETTE.pink} />
      </mesh>
      <Wake />
    </group>
  );
}

function Ferry({ pace }: { pace: number }) {
  const ref = useSail((u) => [-Math.cos(u) * 10.5 - 0.5, Math.sin(u) * 8.6 + 1.2], 0.035, pace, 0.05);
  return (
    <group ref={ref} scale={1.3}>
      <RBox args={[0.42, 0.16, 0.9]} radius={0.07} position={[0, 0.05, 0]}>
        <Toy color="#5cc2ff" />
      </RBox>
      <RBox args={[0.34, 0.16, 0.46]} radius={0.05} position={[0, 0.2, -0.05]}>
        <Toy color="#ffffff" />
      </RBox>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.172, 0.22, -0.05]} rotation={[0, s * Math.PI / 2, 0]}>
          <planeGeometry args={[0.36, 0.05]} />
          <meshBasicMaterial color={PALETTE.window} />
        </mesh>
      ))}
      <mesh position={[0, 0.38, -0.15]}>
        <cylinderGeometry args={[0.05, 0.06, 0.16, 10]} />
        <Toy color="#ffcc3d" />
      </mesh>
      <Wake />
    </group>
  );
}

/** The cutest thing in any bathtub sea. */
function RubberDuck({ pace }: { pace: number }) {
  const ref = useSail((u) => [7.6 + Math.cos(u) * 1.1, 6.6 + Math.sin(u * 2) * 0.6], 0.18, pace, 0.14);
  return (
    <group ref={ref} scale={1.5}>
      <mesh position={[0, 0.08, 0]} scale={[1, 0.75, 1.25]}>
        <sphereGeometry args={[0.16, 18, 14]} />
        <Toy color="#ffd84a" />
      </mesh>
      <mesh position={[0, 0.25, 0.1]}>
        <sphereGeometry args={[0.1, 16, 12]} />
        <Toy color="#ffd84a" />
      </mesh>
      <mesh position={[0, 0.235, 0.2]} scale={[1.2, 0.45, 1]}>
        <sphereGeometry args={[0.045, 10, 8]} />
        <Toy color="#ff9a3d" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.05, 0.28, 0.18]}>
          <sphereGeometry args={[0.016, 8, 6]} />
          <meshBasicMaterial color={PALETTE.ink} />
        </mesh>
      ))}
      <mesh position={[0, 0.12, -0.17]} rotation={[0.8, 0, 0]} scale={[0.8, 0.5, 1]}>
        <coneGeometry args={[0.07, 0.12, 8]} />
        <Toy color="#ffd84a" />
      </mesh>
    </group>
  );
}

/* ───────────────────────────── balloon ───────────────────────────── */

function stripeTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 8;
  const ctx = c.getContext("2d");
  const colors = ["#ff8fb1", "#fff6ea", "#ffcc3d", "#fff6ea", "#8fd3ff", "#fff6ea", "#a98bff", "#fff6ea"];
  if (ctx) colors.forEach((col, i) => ((ctx.fillStyle = col), ctx.fillRect(i * 16, 0, 16, 8)));
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** A striped hot-air balloon drifting slowly around the island. */
function Balloon({ pace }: { pace: number }) {
  const ref = useRef<Group>(null);
  const tex = useMemo(() => stripeTexture(), []);
  const t = useRef(20);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    t.current += Math.min(dt, 0.1) * pace;
    const a = t.current * 0.03 + 2.2;
    const x = Math.cos(a) * 9.5;
    const z = Math.sin(a) * 7.5 - 2.5;
    const y = 5.2 + Math.sin(t.current * 0.5) * 0.3;
    g.position.set(x, y, z);
    g.rotation.set(Math.sin(t.current * 0.7) * 0.04, t.current * 0.1, Math.sin(t.current * 0.6) * 0.05);
    castSeaShadow(x + (y - SEA_LEVEL) * SUN_DX, z + (y - SEA_LEVEL) * SUN_DZ, 0.9, 1);
  });
  return (
    <group ref={ref}>
      <mesh position={[0, 0.85, 0]} scale={[1, 1.12, 1]}>
        <sphereGeometry args={[0.62, 24, 18]} />
        <meshToonMaterial map={tex} gradientMap={TOON_RAMP} />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <cylinderGeometry args={[0.2, 0.12, 0.2, 16, 1, true]} />
        <meshToonMaterial map={tex} gradientMap={TOON_RAMP} side={2} />
      </mesh>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * 0.09, 0.0, sz * 0.09]}>
            <cylinderGeometry args={[0.006, 0.006, 0.3, 4]} />
            <Toy color="#a46b3d" />
          </mesh>
        )),
      )}
      <RBox args={[0.24, 0.16, 0.24]} radius={0.04} position={[0, -0.2, 0]}>
        <Toy color="#c98d5c" />
      </RBox>
    </group>
  );
}

/* ───────────────────────────── board-crossing cloud shadow ───────────────────────────── */

function softBlobTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(40,40,90,1)");
    g.addColorStop(0.55, "rgba(40,40,90,0.6)");
    g.addColorStop(1, "rgba(40,40,90,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(c);
}

/** Very high (unseen) clouds whose soft shadows slide across the board now and then. */
function BoardCloudShadows({ pace }: { pace: number }) {
  const tex = useMemo(() => softBlobTexture(), []);
  const refs = [useRef<Mesh>(null), useRef<Mesh>(null)];
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.1) * pace;
    refs.forEach((r, i) => {
      const m = r.current;
      if (!m) return;
      const u = ((t.current * 0.18 + i * 17) % 34) - 17;
      m.position.set(u, 0.235, -4 + i * 6.5 + Math.sin(t.current * 0.05 + i) * 1.5);
    });
  });
  return (
    <>
      {refs.map((r, i) => (
        <mesh key={i} ref={r} rotation={[-Math.PI / 2, 0, 0.4]} scale={[4.2 + i, 3 + i * 0.6, 1]} raycast={() => null} renderOrder={2}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex} transparent opacity={0.11} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

/** Everything that moves around the island: clouds, gulls, boats, a duck and a balloon. */
export function Ambient() {
  const { tier, motion, pace } = useAmbient();
  if (tier === 0) return null;
  return (
    <group>
      <Clouds pace={pace} motion={motion} />
      <Sailboat pace={pace} />
      <Ferry pace={pace} />
      <RubberDuck pace={pace} />
      <Balloon pace={pace} />
      {tier >= 2 && <Gulls pace={pace} />}
      {tier >= 2 && <BoardCloudShadows pace={pace} />}
    </group>
  );
}

