import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { PALETTE } from "./palette";
import { TOON_RAMP } from "./toon";

/**
 * Pooled instanced particles. Each pool is one InstancedMesh (one draw call) with a fixed
 * capacity; spawning recycles the oldest slots. Simulation is plain arrays mutated in
 * useFrame — no React state per particle.
 */
type PoolKind = "confetti" | "coin" | "puff" | "spark";

interface Particle {
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  spin: number;
  size: number;
  gravity: number;
  drag: number;
  /** Ballistic flight towards a fixed target (coins flying to the toll owner). */
  homing: boolean;
}

interface Pool {
  mesh: InstancedMesh;
  parts: Particle[];
  cursor: number;
  alive: number;
}

const pools = new Map<PoolKind, Pool>();
const _m = new Matrix4();
const _q = new Quaternion();
const _e = new Euler();
const _p = new Vector3();
const _s = new Vector3();
const _c = new Color();

const CONFETTI_COLORS = ["#ff5f8f", "#ffcc3d", "#3fa9ff", "#34c98a", "#a76bff", "#ffffff", "#ff9a6b"];

function take(kind: PoolKind): { p: Particle; index: number; pool: Pool } | null {
  const pool = pools.get(kind);
  if (!pool) return null;
  const index = pool.cursor;
  pool.cursor = (pool.cursor + 1) % pool.parts.length;
  const p = pool.parts[index];
  if (!p) return null;
  pool.alive = Math.max(pool.alive, 1);
  return { p, index, pool };
}

function reset(p: Particle, x: number, y: number, z: number, life: number, size: number) {
  p.age = 0;
  p.life = life;
  p.x = x;
  p.y = y;
  p.z = z;
  p.rx = Math.random() * 6;
  p.ry = Math.random() * 6;
  p.spin = (Math.random() - 0.5) * 16;
  p.size = size;
  p.gravity = 4;
  p.drag = 0;
  p.homing = false;
}

function setColor(pool: Pool, index: number, color: string) {
  pool.mesh.setColorAt(index, _c.set(color));
  if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
}

export const burst = {
  /** Paper confetti exploding up and fluttering down. */
  confetti(x: number, y: number, z: number, count: number, colors: string[] = CONFETTI_COLORS, power = 1) {
    for (let i = 0; i < count; i++) {
      const slot = take("confetti");
      if (!slot) return;
      const { p, index, pool } = slot;
      reset(p, x, y, z, 1.6 + Math.random() * 0.9, 0.05 + Math.random() * 0.03);
      const a = Math.random() * Math.PI * 2;
      const sp = (0.6 + Math.random() * 1.6) * power;
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = (2.2 + Math.random() * 2.4) * power;
      p.gravity = 3.2;
      p.drag = 1.6;
      setColor(pool, index, colors[i % colors.length] ?? "#fff");
    }
  },
  /** Coins arcing from one spot to another (toll paid to the owner). */
  coinArc(from: Vector3, to: Vector3, count: number) {
    for (let i = 0; i < count; i++) {
      const slot = take("coin");
      if (!slot) return;
      const { p } = slot;
      const T = 0.75 + Math.random() * 0.25;
      reset(p, from.x + (Math.random() - 0.5) * 0.15, from.y, from.z + (Math.random() - 0.5) * 0.15, T + i * 0.035, 1);
      p.age = -i * 0.035; // stagger the stream
      p.gravity = 7;
      const tx = to.x + (Math.random() - 0.5) * 0.2;
      const tz = to.z + (Math.random() - 0.5) * 0.2;
      p.vx = (tx - p.x) / T;
      p.vz = (tz - p.z) / T;
      p.vy = (to.y - p.y + 0.5 * p.gravity * T * T) / T;
      p.life = T;
      p.homing = true;
    }
  },
  /** Coins bursting up out of a spot. */
  coinFountain(x: number, y: number, z: number, count: number) {
    for (let i = 0; i < count; i++) {
      const slot = take("coin");
      if (!slot) return;
      const { p } = slot;
      reset(p, x, y, z, 1 + Math.random() * 0.3, 1);
      const a = Math.random() * Math.PI * 2;
      p.vx = Math.cos(a) * 0.9;
      p.vz = Math.sin(a) * 0.9;
      p.vy = 2.8 + Math.random() * 1.2;
      p.gravity = 7;
    }
  },
  /** Soft smoke puffs (bankruptcy, demolition). */
  smoke(x: number, y: number, z: number, count = 14, color = "#efe9f7") {
    for (let i = 0; i < count; i++) {
      const slot = take("puff");
      if (!slot) return;
      const { p, index, pool } = slot;
      reset(p, x, y, z, 0.9 + Math.random() * 0.6, 0.14 + Math.random() * 0.1);
      const a = (i / count) * Math.PI * 2;
      p.vx = Math.cos(a) * (0.6 + Math.random() * 0.4);
      p.vz = Math.sin(a) * (0.6 + Math.random() * 0.4);
      p.vy = 0.5 + Math.random() * 0.8;
      p.gravity = -0.3;
      p.drag = 2.2;
      setColor(pool, index, i % 3 === 0 ? "#d9cfe8" : color);
    }
  },
  /** Firework: a ring of glowing sparks that droop and fade. */
  firework(x: number, y: number, z: number, color: string, count = 36) {
    for (let i = 0; i < count; i++) {
      const slot = take("spark");
      if (!slot) return;
      const { p, index, pool } = slot;
      reset(p, x, y, z, 1.1 + Math.random() * 0.4, 0.05);
      // Even-ish spherical spread.
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const sp = 2.2 + Math.random() * 0.4;
      p.vx = r * Math.cos(a) * sp;
      p.vy = u * sp + 0.4;
      p.vz = r * Math.sin(a) * sp;
      p.gravity = 1.6;
      p.drag = 1.4;
      setColor(pool, index, i % 4 === 0 ? "#ffffff" : color);
    }
  },
  /** Little twinkles rising from a spot. */
  sparkle(x: number, y: number, z: number, count = 16, color: string = PALETTE.gold) {
    for (let i = 0; i < count; i++) {
      const slot = take("spark");
      if (!slot) return;
      const { p, index, pool } = slot;
      reset(p, x + (Math.random() - 0.5) * 0.7, y + Math.random() * 0.2, z + (Math.random() - 0.5) * 0.7, 0.8 + Math.random() * 0.6, 0.045);
      p.vx = (Math.random() - 0.5) * 0.3;
      p.vz = (Math.random() - 0.5) * 0.3;
      p.vy = 0.8 + Math.random() * 1.2;
      p.gravity = 0;
      p.drag = 1;
      setColor(pool, index, i % 3 === 0 ? "#ffffff" : color);
    }
  },
};

function PoolMesh({ kind, capacity, children }: { kind: PoolKind; capacity: number; children: React.ReactNode }) {
  const ref = useRef<InstancedMesh>(null);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const parts: Particle[] = Array.from({ length: capacity }, () => ({
      age: 1,
      life: 0,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      spin: 0,
      size: 0,
      gravity: 0,
      drag: 0,
      homing: false,
    }));
    // Initialise instance colours so setColorAt has a buffer to write into.
    for (let i = 0; i < capacity; i++) {
      mesh.setColorAt(i, _c.set("#ffffff"));
      mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    }
    mesh.instanceMatrix.needsUpdate = true;
    pools.set(kind, { mesh, parts, cursor: 0, alive: 0 });
    return () => {
      if (pools.get(kind)?.mesh === mesh) pools.delete(kind);
    };
  }, [kind, capacity]);

  useFrame((_, rawDt) => {
    const pool = pools.get(kind);
    if (!pool || pool.alive === 0) return;
    const dt = Math.min(rawDt, 0.05);
    let alive = 0;
    pool.parts.forEach((p, i) => {
      if (p.life <= 0 || p.age >= p.life) {
        if (p.life > 0) {
          p.life = 0;
          pool.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        }
        return;
      }
      p.age += dt;
      if (p.age < 0) {
        pool.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        alive++;
        return;
      }
      alive++;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * (p.drag > 0 ? k : 1) - p.gravity * dt;
      if (kind === "confetti" && p.vy < -0.9) p.vy = -0.9; // flutter: terminal velocity
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.spin * dt;
      p.ry += p.spin * 0.6 * dt;
      const t = p.age / p.life;
      let scale = p.size;
      if (kind === "puff") scale = p.size * (0.6 + t * 1.4) * (1 - t * t);
      else if (kind === "spark") scale = p.size * (1 - t);
      else if (kind === "coin") scale = p.homing ? (t > 0.9 ? (1 - t) * 10 : 1) : t > 0.8 ? (1 - t) * 5 : 1;
      else if (t > 0.8) scale = p.size * (1 - t) * 5;
      if (kind === "confetti") {
        _e.set(p.rx, p.ry, Math.sin(p.age * 9) * 0.8);
        _s.set(scale, scale * 0.6, scale);
      } else if (kind === "coin") {
        _e.set(Math.PI / 2 + Math.sin(p.rx) * 0.4, p.ry * 2, 0);
        _s.setScalar(scale);
      } else {
        _e.set(0, 0, 0);
        _s.setScalar(scale);
      }
      _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e), _s);
      pool.mesh.setMatrixAt(i, _m);
    });
    pool.mesh.instanceMatrix.needsUpdate = true;
    pool.alive = alive;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, capacity]} frustumCulled={false} raycast={() => null} renderOrder={3}>
      {children}
    </instancedMesh>
  );
}

/** Mount once inside the Canvas; then call `burst.*` from anywhere. */
export function Particles() {
  return (
    <group>
      <PoolMesh kind="confetti" capacity={260}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial side={2} />
      </PoolMesh>
      <PoolMesh kind="coin" capacity={70}>
        <cylinderGeometry args={[0.075, 0.075, 0.022, 14]} />
        <meshToonMaterial color={PALETTE.gold} emissive={PALETTE.goldDeep} emissiveIntensity={0.3} gradientMap={TOON_RAMP} />
      </PoolMesh>
      <PoolMesh kind="puff" capacity={60}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshToonMaterial gradientMap={TOON_RAMP} />
      </PoolMesh>
      <PoolMesh kind="spark" capacity={320}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial toneMapped={false} />
      </PoolMesh>
    </group>
  );
}
