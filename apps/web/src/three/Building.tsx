import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Outlines, Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { Group, MeshToonMaterial } from "three";
import type { Zone } from "@dd/engine";
import { PALETTE, shade, tint } from "./palette";
import { ZONE_SCALE, ZoneBuilding } from "./ZoneBuildings";
import { RBox } from "./RBox";
import { worldTime } from "./Sea";
import { TOON_RAMP } from "./toon";
import { Toy } from "./Toy";
import { nowS, OUTLINE_PX, useQuality } from "./quality";
import { CONSTRUCT_S, constructionMarks, Scaffold } from "./Scaffold";

interface BuildingProps {
  level: number;
  color: string;
  animate: boolean;
  /** City mode: zoned parcels get zone-specific buildings. */
  zone?: Zone;
  landmark?: boolean;
  /** Board tile, so a "built" beat on it can show construction first. */
  tile?: number;
}

function Outline({ color, on }: { color: string; on: boolean }) {
  return on ? <Outlines thickness={OUTLINE_PX} color={shade(color, 0.45)} /> : null;
}

/** Fluttering pennant on a pole (the "lot claimed" marker). */
function Flag({ color, animate, outline }: { color: string; animate: boolean; outline: boolean }) {
  const cloth = useRef<Group>(null);
  const seed = useRef(Math.random() * 10);
  useFrame(({ clock }) => {
    const c = cloth.current;
    if (!c || !animate) return;
    const t = clock.elapsedTime * 5 + seed.current;
    c.rotation.y = Math.sin(t) * 0.25;
    c.scale.set(1 + Math.sin(t * 1.7) * 0.06, 1, 1);
  });
  return (
    <group position={[0.12, 0, 0]}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.018, 0.022, 0.4, 8]} />
        <Toy color={PALETTE.white} />
      </mesh>
      <mesh position={[0, 0.41, 0]}>
        <sphereGeometry args={[0.035, 12, 12]} />
        <Toy color={PALETTE.gold} />
      </mesh>
      <group ref={cloth} position={[0, 0.32, 0]}>
        <RBox args={[0.2, 0.13, 0.025]} radius={0.012} position={[-0.11, 0, 0]}>
          <Toy color={color} />
          <Outline color={color} on={outline} />
        </RBox>
      </group>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.06, 0.07, 0.04, 16]} />
        <Toy color={tint(color, 0.5)} />
      </mesh>
    </group>
  );
}

/** Window strips that twinkle on and off and glow warmer as the match heads into dusk. */
function Windows({ rows, y0, gap, width, depth, animate }: { rows: number; y0: number; gap: number; width: number; depth: number; animate: boolean }) {
  const mats = useRef<(MeshToonMaterial | null)[]>([]);
  const seed = useRef(Math.random() * 100);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const d = worldTime.dusk;
    mats.current.forEach((m, i) => {
      if (!m) return;
      // Each window flickers on its own slow rhythm; at dusk they're mostly lit and warm.
      const k = animate ? Math.sin(t * (0.5 + i * 0.13) + seed.current + i * 2.1) : 1;
      const on = k > -0.55 + d * 0.5 ? 1 : 0.15;
      m.emissiveIntensity = (0.2 + d * 0.9) * on;
      m.emissive.setRGB(0.56 + d * 0.44, 0.83 - d * 0.05, 1 - d * 0.55);
    });
  });
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <RBox key={i} args={[width, 0.06, 0.02]} radius={0.01} position={[0, y0 + i * gap, depth]}>
          <meshToonMaterial
            ref={(m) => {
              mats.current[i] = m;
            }}
            color={PALETTE.window}
            emissive={PALETTE.window}
            emissiveIntensity={0.25}
            gradientMap={TOON_RAMP}
          />
        </RBox>
      ))}
    </>
  );
}

function Outpost({ color, outline }: { color: string; outline: boolean }) {
  return (
    <group>
      <RBox args={[0.32, 0.24, 0.3]} radius={0.05} position={[0, 0.12, 0]} castShadow>
        <Toy color={PALETTE.wall} />
        <Outline color="#c9a98a" on={outline} />
      </RBox>
      <mesh position={[0, 0.33, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.27, 0.2, 4]} />
        <Toy color={color} />
        <Outline color={color} on={outline} />
      </mesh>
      <RBox args={[0.09, 0.13, 0.02]} radius={0.02} position={[0, 0.07, 0.155]}>
        <Toy color={shade(color, 0.25)} />
      </RBox>
    </group>
  );
}

function Villa({ color, outline, animate }: { color: string; outline: boolean; animate: boolean }) {
  const smoke = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = smoke.current;
    if (!g) return;
    g.visible = animate;
    g.children.forEach((c, i) => {
      const k = (clock.elapsedTime * 0.5 + i / 3) % 1;
      c.position.set(0.14 + k * 0.08, 0.56 + k * 0.35, -0.04);
      c.scale.setScalar(0.03 + k * 0.05 * (1 - k) * 4);
    });
  });
  return (
    <group>
      <RBox args={[0.46, 0.28, 0.32]} radius={0.06} position={[0, 0.14, 0]} castShadow>
        <Toy color={PALETTE.wall} />
        <Outline color="#c9a98a" on={outline} />
      </RBox>
      <mesh position={[0, 0.36, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 1.25]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 0.52, 3]} />
        <Toy color={color} />
        <Outline color={color} on={outline} />
      </mesh>
      <RBox args={[0.06, 0.14, 0.06]} radius={0.02} position={[0.14, 0.46, -0.04]}>
        <Toy color={shade(color, 0.2)} />
      </RBox>
      <group ref={smoke}>
        {[0, 1, 2].map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.75} />
          </mesh>
        ))}
      </group>
      <RBox args={[0.1, 0.14, 0.02]} radius={0.02} position={[0, 0.08, 0.165]}>
        <Toy color={shade(color, 0.25)} />
      </RBox>
      <group position={[0.14, 0, 0]}>
        <Windows rows={1} y0={0.17} gap={0} width={0.08} depth={0.165} animate={animate} />
      </group>
      <group position={[-0.14, 0, 0]}>
        <Windows rows={1} y0={0.17} gap={0} width={0.08} depth={0.165} animate={animate} />
      </group>
    </group>
  );
}

function Tower({ color, outline, animate }: { color: string; outline: boolean; animate: boolean }) {
  const beacon = useRef<MeshToonMaterial>(null);
  useFrame(({ clock }) => {
    if (beacon.current) beacon.current.emissiveIntensity = animate ? 0.4 + Math.max(0, Math.sin(clock.elapsedTime * 3)) * 0.9 : 0.6;
  });
  return (
    <group>
      <RBox args={[0.34, 0.66, 0.34]} radius={0.07} position={[0, 0.33, 0]} castShadow>
        <Toy color={tint(color, 0.55)} />
        <Outline color={color} on={outline} />
      </RBox>
      <Windows rows={4} y0={0.16} gap={0.13} width={0.22} depth={0.172} animate={animate} />
      <RBox args={[0.38, 0.08, 0.38]} radius={0.035} position={[0, 0.69, 0]}>
        <Toy color={color} />
      </RBox>
      <mesh position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.14, 6]} />
        <Toy color={PALETTE.white} />
      </mesh>
      <mesh position={[0, 0.86, 0]}>
        <sphereGeometry args={[0.03, 10, 10]} />
        <meshToonMaterial ref={beacon} color={PALETTE.pink} emissive={PALETTE.pink} emissiveIntensity={0.6} gradientMap={TOON_RAMP} />
      </mesh>
    </group>
  );
}

/** The top level: gold dome, a spinning crown jewel and a halo of sparkles. */
function Landmark({ color, outline, animate, sparkles }: { color: string; outline: boolean; animate: boolean; sparkles: boolean }) {
  const crown = useRef<Group>(null);
  useFrame(({ clock }) => {
    const c = crown.current;
    if (!c) return;
    const t = clock.elapsedTime;
    c.rotation.y = animate ? t * 1.4 : 0.4;
    c.position.y = 1.0 + (animate ? Math.sin(t * 2.2) * 0.04 : 0);
  });
  return (
    <group>
      <RBox args={[0.5, 0.16, 0.5]} radius={0.06} position={[0, 0.08, 0]} castShadow>
        <Toy color={color} />
        <Outline color={color} on={outline} />
      </RBox>
      <RBox args={[0.32, 0.6, 0.32]} radius={0.08} position={[0, 0.46, 0]} castShadow>
        <Toy color={PALETTE.wall} />
        <Outline color="#c9a98a" on={outline} />
      </RBox>
      <Windows rows={3} y0={0.3} gap={0.14} width={0.2} depth={0.162} animate={animate} />
      <mesh position={[0, 0.76, 0]} castShadow>
        <sphereGeometry args={[0.17, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={PALETTE.gold} roughness={0.25} metalness={0.45} />
      </mesh>
      <group ref={crown} position={[0, 1.0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.09, 0.07, 0.07, 10, 1, true]} />
          <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.goldDeep} emissiveIntensity={0.4} roughness={0.3} metalness={0.4} side={2} />
        </mesh>
        {Array.from({ length: 5 }, (_, i) => {
          const a = (i / 5) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.085, 0.06, Math.sin(a) * 0.085]}>
              <coneGeometry args={[0.025, 0.06, 6]} />
              <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.goldDeep} emissiveIntensity={0.4} roughness={0.3} />
            </mesh>
          );
        })}
        <mesh position={[0, 0.1, 0]} rotation={[0, 0, Math.PI / 4]}>
          <octahedronGeometry args={[0.045]} />
          <meshStandardMaterial color="#ff8fb1" emissive="#ff5f8f" emissiveIntensity={0.7} roughness={0.2} />
        </mesh>
      </group>
      {sparkles && <Sparkles count={10} scale={[0.7, 0.9, 0.7]} position={[0, 0.95, 0]} size={3.5} speed={animate ? 0.5 : 0} color="#fff1a8" />}
    </group>
  );
}

/**
 * Chunky toy building for a property level, in the owner's colour. Pops when the level
 * changes; flips round with a squash when the owner changes (takeover).
 */
const SINK_S = 0.45;
/** The new building starts rising while the old one is half sunk. */
const RISE_DELAY_S = 0.3;

export function Building({ level, color, animate, zone, landmark = level >= 4, tile }: BuildingProps) {
  const tier = useQuality((s) => s.tier);
  const ref = useRef<Group>(null);
  const sinkRef = useRef<Group>(null);
  const state = useRef({ level, color, zone, start: -1, flip: false, delay: 0 });
  // Rezoning: the old zone's building stays mounted just long enough to sink into the lot.
  const [old, setOld] = useState<{ zone: Zone; level: number } | null>(null);
  const sinkStart = useRef(-1);
  const lastZone = useRef(zone);
  // Construction: a fresh "built" beat on this lot (marked by Celebrations) shows scaffolding
  // first; the new building pops when it comes down.
  const [constructing, setConstructing] = useState(0);
  const constructUntil = useRef(0);
  const pendingPop = useRef(false);
  useLayoutEffect(() => {
    const mark = tile === undefined ? undefined : constructionMarks.get(tile);
    if (!animate || mark === undefined || nowS() - mark > 0.4) return;
    constructUntil.current = mark + CONSTRUCT_S;
    pendingPop.current = true;
    setConstructing((n) => n + 1);
    const t = setTimeout(() => setConstructing(0), CONSTRUCT_S * 1000 + 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a level change starts construction
  }, [level]);
  useEffect(() => {
    const from = lastZone.current;
    lastZone.current = zone;
    if (!animate || !from || !zone || from === zone) return;
    sinkStart.current = -1;
    setOld({ zone: from, level });
    const t = setTimeout(() => setOld(null), (SINK_S + 0.15) * 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a zone change starts the swap
  }, [zone]);
  useFrame(({ clock }) => {
    const sink = sinkRef.current;
    if (sink && old) {
      if (sinkStart.current < 0) sinkStart.current = clock.elapsedTime;
      const k = Math.min(1, (clock.elapsedTime - sinkStart.current) / SINK_S);
      const e = k * k;
      sink.scale.set(1 - e * 0.25, Math.max(0.001, 1 - e), 1 - e * 0.25);
      sink.position.y = -e * 0.05;
      sink.rotation.z = Math.sin(clock.elapsedTime * 40) * 0.03 * (1 - k);
    }
    const g = ref.current;
    if (!g) return;
    const st = state.current;
    if (st.level !== level || st.color !== color || st.zone !== zone) {
      st.delay = st.zone && zone && st.zone !== zone ? RISE_DELAY_S : 0;
      st.flip = st.color !== color && st.level === level && st.zone === zone;
      st.level = level;
      st.color = color;
      st.zone = zone;
      st.start = animate ? clock.elapsedTime : -1;
    }
    if (pendingPop.current) {
      pendingPop.current = false;
      st.flip = false;
      st.start = clock.elapsedTime;
      st.delay = Math.max(0, constructUntil.current - nowS());
    }
    if (st.start < 0) {
      g.scale.setScalar(1);
      g.rotation.y = 0;
      return;
    }
    const dur = st.flip ? 0.8 : 0.6;
    const t = (clock.elapsedTime - st.start - st.delay) / dur;
    if (t < 0) {
      g.scale.setScalar(0.001);
      return;
    }
    if (t >= 1) {
      st.start = -1;
      g.scale.setScalar(1);
      g.rotation.y = 0;
      return;
    }
    // Overshooting elastic ease-out (plus a full spin on takeover).
    const s = 1 - Math.cos(t * Math.PI * 3.5) * Math.exp(-t * 5.5);
    g.scale.set(1 + (s - 1) * 0.6, s, 1 + (s - 1) * 0.6);
    g.rotation.y = st.flip ? (1 - Math.pow(1 - Math.min(1, t * 1.6), 3)) * Math.PI * 2 : 0;
  });
  const outline = tier >= 2;
  if (zone) {
    return (
      <group>
        {old && (
          <group ref={sinkRef}>
            <group scale={ZONE_SCALE}>
              <ZoneBuilding zone={old.zone} level={old.level} color={color} landmark={landmark} animate={false} />
            </group>
          </group>
        )}
        <group ref={ref}>
          <group scale={ZONE_SCALE}>
            <ZoneBuilding zone={zone} level={level} color={color} landmark={landmark} animate={animate} />
          </group>
        </group>
        {constructing > 0 && <Scaffold key={constructing} height={0.35 + level * 0.12} />}
        {landmark && tier > 0 && <Sparkles count={8} scale={[0.9, 1.6, 0.9]} position={[0, 1.4, 0]} size={3.5} speed={animate ? 0.5 : 0} color="#fff1a8" />}
      </group>
    );
  }
  return (
    <group>
      {constructing > 0 && <Scaffold key={constructing} height={0.35 + level * 0.1} />}
      <group ref={ref}>
      {level <= 0 && <Flag color={color} animate={animate} outline={outline} />}
      {level === 1 && <Outpost color={color} outline={outline} />}
      {level === 2 && <Villa color={color} outline={outline} animate={animate && tier > 0} />}
      {level === 3 && <Tower color={color} outline={outline} animate={animate} />}
      {level >= 4 && <Landmark color={color} outline={outline} animate={animate} sparkles={tier > 0} />}
      </group>
    </group>
  );
}
