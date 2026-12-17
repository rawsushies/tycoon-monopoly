import { useRef } from "react";
import { Sparkles } from "@react-three/drei";
import { RBox } from "./RBox";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { TileKind } from "@dd/engine";
import { PALETTE } from "./palette";
import { Toy } from "./Toy";

/** Gentle idle spin/bob for props (disabled under reduced motion). */
function useIdle(spin: number, bob: number, motion: boolean) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current || !motion) return;
    ref.current.rotation.y = clock.elapsedTime * spin;
    ref.current.position.y = Math.sin(clock.elapsedTime * 2) * bob;
  });
  return ref;
}

function PaydayCoins({ motion }: { motion: boolean }) {
  const ref = useIdle(1.2, 0.03, motion);
  return (
    <group>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[-0.17, 0.03 + i * 0.05, 0.02]}>
          <cylinderGeometry args={[0.1, 0.1, 0.045, 20]} />
          <Toy color={i % 2 ? PALETTE.goldDeep : PALETTE.gold} />
        </mesh>
      ))}
      <group ref={ref}>
        <mesh position={[0.08, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.2, 0.06, 28]} />
          <meshStandardMaterial color={PALETTE.gold} roughness={0.25} metalness={0.4} />
        </mesh>
        <mesh position={[0.08, 0.3, 0.032]}>
          <ringGeometry args={[0.11, 0.15, 28]} />
          <meshStandardMaterial color={PALETTE.goldDeep} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

function GiftBox({ motion }: { motion: boolean }) {
  const ref = useIdle(0.6, 0.04, motion);
  const lid = useRef<Group>(null);
  useFrame(({ clock }) => {
    const l = lid.current;
    if (!l || !motion) return;
    // Every few seconds the lid peeks open with a wobble.
    const k = (clock.elapsedTime % 4.5) / 0.6;
    const up = k < 1 ? Math.sin(k * Math.PI) : 0;
    l.position.y = up * 0.12;
    l.rotation.z = up * 0.25 * Math.sin(k * 20);
  });
  return (
    <group ref={ref}>
      <RBox args={[0.32, 0.26, 0.32]} radius={0.05} position={[0, 0.15, 0]} castShadow>
        <Toy color="#b78cff" />
      </RBox>
      <group ref={lid}>
      <RBox args={[0.34, 0.07, 0.34]} radius={0.03} position={[0, 0.3, 0]}>
        <Toy color="#9b6bff" />
      </RBox>
      <mesh position={[0, 0.17, 0]}>
        <boxGeometry args={[0.06, 0.3, 0.335]} />
        <Toy color={PALETTE.gold} />
      </mesh>
      <mesh position={[0, 0.17, 0]}>
        <boxGeometry args={[0.335, 0.3, 0.06]} />
        <Toy color={PALETTE.gold} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.06, 0.37, 0]} rotation={[0, 0, s * 0.6]} scale={[1, 0.6, 0.6]}>
          <sphereGeometry args={[0.07, 14, 12]} />
          <Toy color={PALETTE.gold} />
        </mesh>
      ))}
      </group>
    </group>
  );
}

function Piggy({ motion }: { motion: boolean }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g || !motion) return;
    const t = clock.elapsedTime;
    // Waddle side to side, with a happy little hop now and then.
    g.rotation.z = Math.sin(t * 5) * 0.08;
    g.rotation.y = Math.sin(t * 0.8) * 0.35;
    const k = (t % 3.2) / 0.35;
    g.position.y = 0.02 + (k < 1 ? Math.sin(k * Math.PI) * 0.07 : 0);
  });
  return (
    <group ref={ref} position={[0, 0.02, 0]}>
      <mesh position={[0, 0.2, 0]} scale={[1.15, 0.95, 0.9]} castShadow>
        <sphereGeometry args={[0.17, 24, 18]} />
        <Toy color="#ffa8c5" />
      </mesh>
      <mesh position={[0, 0.2, 0.17]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.06, 0.065, 0.06, 18]} />
        <Toy color="#ff8fb1" />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.1, 0.35, 0.05]} rotation={[0.3, 0, s * -0.4]}>
            <coneGeometry args={[0.05, 0.08, 10]} />
            <Toy color="#ff8fb1" />
          </mesh>
          <mesh position={[s * 0.07, 0.27, 0.15]}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <Toy color={PALETTE.ink} />
          </mesh>
          {[-1, 1].map((t) => (
            <mesh key={t} position={[s * 0.1, 0.05, t * 0.08]}>
              <cylinderGeometry args={[0.035, 0.04, 0.1, 10]} />
              <Toy color="#ff8fb1" />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 0.37, -0.02]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[0.1, 0.012, 0.025]} />
        <Toy color={PALETTE.ink} />
      </mesh>
    </group>
  );
}

function PalmIsland({ motion }: { motion: boolean }) {
  const leaves = useIdle(0, 0, false);
  useFrame(({ clock }) => {
    if (leaves.current && motion) leaves.current.rotation.z = Math.sin(clock.elapsedTime * 1.3) * 0.06;
  });
  return (
    <group>
      <mesh position={[0, 0, 0]} scale={[1, 0.35, 1]}>
        <sphereGeometry args={[0.32, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Toy color={PALETTE.sand} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0.02 * i, 0.12 + i * 0.1, 0]} rotation={[0, 0, -0.12 * i]}>
          <cylinderGeometry args={[0.035, 0.045, 0.11, 10]} />
          <Toy color={i % 2 ? "#c98d5c" : "#b97a4b"} />
        </mesh>
      ))}
      <group ref={leaves} position={[0.07, 0.52, 0]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} rotation={[0.5, (i / 5) * Math.PI * 2, 0]} position={[0, 0, 0]}>
            <sphereGeometry args={[0.16, 14, 8]} />
            <meshStandardMaterial color={i % 2 ? "#5bd18b" : "#43c27a"} roughness={0.6} />
          </mesh>
        ))}
      </group>
      <mesh position={[-0.17, 0.12, 0.08]}>
        <sphereGeometry args={[0.05, 12, 10]} />
        <Toy color="#a46b3d" />
      </mesh>
    </group>
  );
}

function Plane({ motion }: { motion: boolean }) {
  const ref = useRef<Group>(null);
  const prop = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!motion) return;
    const t = clock.elapsedTime;
    const g = ref.current;
    if (g) {
      // Taxi back and forth across the apron, banking into the turns, with a short hop.
      const u = t * 0.55;
      const vx = Math.cos(u);
      g.position.x = Math.sin(u) * 0.16;
      g.position.y = 0.3 + Math.max(0, Math.sin(u * 2)) * 0.12 + Math.sin(t * 1.8) * 0.02;
      g.rotation.y = Math.atan2(vx, 0.45);
      g.rotation.z = -vx * 0.12 * Math.sign(Math.sin(u));
    }
    if (prop.current) prop.current.rotation.z = t * 18;
  });
  return (
    <group ref={ref} position={[0, 0.34, 0]} rotation={[0, -0.5, 0.08]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <capsuleGeometry args={[0.09, 0.26, 8, 16]} />
        <Toy color={PALETTE.white} />
      </mesh>
      <RBox args={[0.56, 0.035, 0.13]} radius={0.015} position={[0, -0.01, 0]}>
        <Toy color="#5cc2ff" />
      </RBox>
      <RBox args={[0.2, 0.03, 0.07]} radius={0.012} position={[0, 0.02, -0.2]}>
        <Toy color="#5cc2ff" />
      </RBox>
      <RBox args={[0.03, 0.12, 0.08]} radius={0.012} position={[0, 0.08, -0.2]}>
        <Toy color="#ff7b9c" />
      </RBox>
      <mesh position={[0, 0.03, 0.15]}>
        <sphereGeometry args={[0.05, 12, 10]} />
        <Toy color={PALETTE.window} />
      </mesh>
      <group ref={prop} position={[0, 0, 0.23]}>
        <RBox args={[0.2, 0.03, 0.015]} radius={0.007}>
          <Toy color={PALETTE.ink} />
        </RBox>
      </group>
    </group>
  );
}

function DiscoBall({ motion }: { motion: boolean }) {
  const ref = useIdle(0.9, 0, motion);
  return (
    <group>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.13, 0.16, 0.08, 20]} />
        <Toy color="#ff7b9c" />
      </mesh>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.14, 8]} />
        <Toy color={PALETTE.white} />
      </mesh>
      <group ref={ref} position={[0, 0.36, 0]}>
        <mesh castShadow>
          <icosahedronGeometry args={[0.16, 1]} />
          <meshStandardMaterial color="#f2e9ff" roughness={0.15} metalness={0.7} flatShading />
        </mesh>
      </group>
      <Sparkles count={14} scale={[0.8, 0.7, 0.8]} position={[0, 0.4, 0]} size={4} speed={motion ? 0.6 : 0} color={PALETTE.gold} />
    </group>
  );
}

function BeachUmbrella() {
  return (
    <group position={[0.05, 0, 0]}>
      <RBox args={[0.3, 0.05, 0.2]} radius={0.02} position={[-0.08, 0.025, 0.04]}>
        <Toy color="#7fdcf0" emissive="#7fdcf0" glow={0.15} />
      </RBox>
      <mesh position={[0.07, 0.2, -0.04]}>
        <cylinderGeometry args={[0.014, 0.014, 0.4, 8]} />
        <Toy color={PALETTE.white} />
      </mesh>
      <mesh position={[0.07, 0.4, -0.04]} castShadow>
        <coneGeometry args={[0.24, 0.12, 8]} />
        <Toy color="#ff8f6b" />
      </mesh>
      <mesh position={[0.07, 0.405, -0.04]}>
        <coneGeometry args={[0.1, 0.07, 8]} />
        <Toy color={PALETTE.white} />
      </mesh>
    </group>
  );
}

/** Distinctive mini-prop for each non-city tile kind. */
export function TileProp({ kind, motion }: { kind: TileKind; motion: boolean }) {
  switch (kind) {
    case "start":
      return <PaydayCoins motion={motion} />;
    case "fortune":
      return <GiftBox motion={motion} />;
    case "tax":
      return <Piggy motion={motion} />;
    case "island":
      return <PalmIsland motion={motion} />;
    case "jetport":
      return <Plane motion={motion} />;
    case "gala":
      return <DiscoBall motion={motion} />;
    case "resort":
      return <BeachUmbrella />;
    case "city":
      return null;
  }
}
