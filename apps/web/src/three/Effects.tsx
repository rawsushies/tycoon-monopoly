import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Sprite, SpriteMaterial } from "three";
import { ZONE_INFO } from "../game/city";
import { useGameStore } from "../game/store";
import type { Fx } from "../game/fx";
import { PALETTE } from "./palette";
import { makeLabelTexture, makeStampTexture, zoneBadgeTexture } from "./tileTexture";
import { TILE_TOP } from "./Tile";

const LIFE_MS: Record<Fx["kind"], number> = { coins: 1200, stamp: 1300, pop: 700, sparkle: 1400, poof: 900, income: 1500, zone: 900 };

function useAge(fx: Fx, onFrame: (t: number) => void) {
  useFrame(() => {
    const t = (performance.now() - fx.born - (fx.delay ?? 0)) / LIFE_MS[fx.kind];
    onFrame(Math.min(1, Math.max(0, t)));
  });
}

/** "+12K" floating up from an earning parcel (city income). */
function IncomeLabel({ fx }: { fx: Fx }) {
  const sprite = useRef<Sprite>(null);
  const still = useGameStore((s) => s.reducedMotion);
  const texture = useMemo(() => makeLabelTexture(fx.label ?? "", "#1fa56c"), [fx.label]);
  useEffect(() => () => texture.dispose(), [texture]);
  useAge(fx, (t) => {
    const s = sprite.current;
    if (!s) return;
    s.visible = t > 0 && t < 1;
    const pop = Math.min(1, t / 0.15);
    s.position.y = TILE_TOP + 0.75 + (still ? 0.3 : t * 0.7);
    const k = still ? 1 : pop;
    s.scale.set(0.9 * k, 0.3 * k, 1);
    (s.material as SpriteMaterial).opacity = t > 0.7 ? (1 - t) / 0.3 : 1;
  });
  return (
    <sprite ref={sprite} renderOrder={5} visible={false}>
      <spriteMaterial map={texture} transparent depthTest={false} toneMapped={false} />
    </sprite>
  );
}

/** Freshly zoned parcel: a zone-coloured ring and a bouncing zone badge. */
function ZonePop({ fx }: { fx: Fx }) {
  const sprite = useRef<Sprite>(null);
  const zone = fx.zone ?? "residential";
  const still = useGameStore((s) => s.reducedMotion);
  const texture = useMemo(() => zoneBadgeTexture(zone), [zone]);
  useAge(fx, (t) => {
    const s = sprite.current;
    if (!s) return;
    s.visible = t < 1;
    const bounce = still ? 0.3 : Math.abs(Math.sin(t * Math.PI * 2.2)) * (1 - t);
    s.position.y = TILE_TOP + 0.9 + bounce * 0.4;
    const k = Math.min(1, t / 0.12) * (t > 0.8 ? (1 - t) * 5 : 1);
    s.scale.set(0.42 * k, 0.42 * k, 1);
  });
  return (
    <>
      <Ring fx={fx} color={ZONE_INFO[zone].color} rise />
      <sprite ref={sprite} renderOrder={5}>
        <spriteMaterial map={texture} transparent depthTest={false} toneMapped={false} />
      </sprite>
    </>
  );
}

function Coins({ fx }: { fx: Fx }) {
  const group = useRef<Group>(null);
  const coins = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2 + i;
        return { vx: Math.cos(a) * 0.6, vz: Math.sin(a) * 0.6, vy: 2.4 + (i % 3) * 0.4, spin: 6 + i };
      }),
    [],
  );
  useAge(fx, (t) => {
    const g = group.current;
    if (!g) return;
    g.visible = t < 1;
    const s = t * 1.1;
    g.children.forEach((child, i) => {
      const c = coins[i];
      if (!c) return;
      child.position.set(c.vx * s, TILE_TOP + 0.2 + c.vy * s - 4.2 * s * s, c.vz * s);
      child.rotation.set(c.spin * s, c.spin * s * 0.5, 0);
      child.scale.setScalar(t > 0.8 ? (1 - t) * 5 : 1);
    });
  });
  return (
    <group ref={group}>
      {coins.map((_, i) => (
        <mesh key={i} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.025, 16]} />
          <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.goldDeep} emissiveIntensity={0.35} metalness={0.3} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function Stamp({ fx }: { fx: Fx }) {
  const mesh = useRef<Mesh>(null);
  const texture = useMemo(() => makeStampTexture("MINE!", "#ff4f7b"), []);
  useEffect(() => () => texture.dispose(), [texture]);
  useAge(fx, (t) => {
    const m = mesh.current;
    if (!m) return;
    m.visible = t < 1;
    const drop = Math.min(1, t / 0.25);
    const scale = 2.6 - 1.4 * (1 - Math.pow(1 - drop, 3));
    m.scale.set(scale, scale, 1);
    m.position.y = TILE_TOP + 0.9 + (1 - drop) * 1.2;
    (m.material as MeshBasicMaterial).opacity = t > 0.75 ? (1 - t) * 4 : 1;
  });
  return (
    <mesh ref={mesh} rotation={[-0.6, 0, 0]}>
      <planeGeometry args={[1, 0.5]} />
      <meshBasicMaterial map={texture} transparent depthTest={false} />
    </mesh>
  );
}

function Ring({ fx, color, rise = false }: { fx: Fx; color: string; rise?: boolean }) {
  const mesh = useRef<Mesh>(null);
  useAge(fx, (t) => {
    const m = mesh.current;
    if (!m) return;
    m.visible = t < 1;
    m.scale.setScalar(0.4 + t * 1.4);
    m.position.y = TILE_TOP + 0.05 + (rise ? t * 0.8 : 0);
    (m.material as MeshBasicMaterial).opacity = 1 - t;
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.36, 0.48, 40]} />
      <meshBasicMaterial color={color} transparent />
    </mesh>
  );
}

function Poof({ fx }: { fx: Fx }) {
  const group = useRef<Group>(null);
  useAge(fx, (t) => {
    const g = group.current;
    if (!g) return;
    g.visible = t < 1;
    g.children.forEach((child, i) => {
      const a = (i / 6) * Math.PI * 2;
      child.position.set(Math.cos(a) * t * 0.5, TILE_TOP + 0.15 + t * 0.4, Math.sin(a) * t * 0.5);
      child.scale.setScalar(0.5 + t);
      ((child as Mesh).material as MeshStandardMaterial).opacity = 1 - t;
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.12, 12, 10]} />
          <meshStandardMaterial color="#f1ecf7" transparent />
        </mesh>
      ))}
    </group>
  );
}

interface EffectsProps {
  fx: Fx[];
  positionOf: (tile: number) => [number, number];
}

/** One-shot board effects: coin bursts, takeover stamp, build pop rings, sell poofs. */
export function Effects({ fx, positionOf }: EffectsProps) {
  return (
    <>
      {fx.map((f) => {
        const [x, z] = positionOf(f.tile);
        return (
          <group key={f.id} position={[x, 0, z]}>
            {f.kind === "coins" && <Coins fx={f} />}
            {f.kind === "stamp" && <Stamp fx={f} />}
            {f.kind === "pop" && <Ring fx={f} color={f.color ?? PALETTE.gold} />}
            {f.kind === "sparkle" && <Ring fx={f} color={PALETTE.gold} rise />}
            {f.kind === "poof" && <Poof fx={f} />}
            {f.kind === "income" && <IncomeLabel fx={f} />}
            {f.kind === "zone" && <ZonePop fx={f} />}
          </group>
        );
      })}
    </>
  );
}
