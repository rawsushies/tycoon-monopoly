import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Group } from "three";
import { PALETTE, shade, tint } from "./palette";
import { Toy } from "./Toy";

interface TokenProps {
  color: string;
  x: number;
  z: number;
  baseY: number;
  /** How long to travel to a new spot, in ms (0 = snap). */
  travelMs: number;
  teleport: boolean;
  active: boolean;
  bankrupt: boolean;
  napping: boolean;
  motion: boolean;
}

function Eye({ x }: { x: number }) {
  return (
    <group position={[x, 0.02, 0.2]}>
      <mesh scale={[0.8, 1, 0.5]}>
        <sphereGeometry args={[0.045, 14, 12]} />
        <meshStandardMaterial color={PALETTE.ink} roughness={0.2} />
      </mesh>
      <mesh position={[0.012, 0.016, 0.02]}>
        <sphereGeometry args={[0.013, 8, 8]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

/** Chibi tycoon: round body, big head, sparkly eyes, a cap in the player's colour. */
function Chibi({ color, napping }: { color: string; napping: boolean }) {
  return (
    <group>
      {/* feet */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.07, 0.035, 0.03]} scale={[1, 0.6, 1.3]} castShadow>
          <sphereGeometry args={[0.05, 12, 10]} />
          <Toy color={shade(color, 0.3)} />
        </mesh>
      ))}
      {/* body */}
      <mesh position={[0, 0.16, 0]} scale={[1, 1.05, 0.95]} castShadow>
        <sphereGeometry args={[0.13, 20, 16]} />
        <Toy color={color} />
      </mesh>
      <mesh position={[0, 0.17, 0.115]} scale={[1, 1, 0.4]}>
        <sphereGeometry args={[0.06, 12, 10]} />
        <Toy color={tint(color, 0.6)} />
      </mesh>
      {/* arms */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.135, 0.17, 0.02]} rotation={[0, 0, s * 0.5]} castShadow>
          <capsuleGeometry args={[0.035, 0.06, 6, 10]} />
          <Toy color={color} />
        </mesh>
      ))}
      {/* head */}
      <group position={[0, 0.42, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.2, 28, 22]} />
          <Toy color={PALETTE.skin} />
        </mesh>
        {napping ? (
          [-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.075, 0.02, 0.195]} rotation={[0, 0, Math.PI / 2]}>
              <capsuleGeometry args={[0.008, 0.05, 4, 8]} />
              <meshStandardMaterial color={PALETTE.ink} />
            </mesh>
          ))
        ) : (
          <>
            <Eye x={-0.075} />
            <Eye x={0.075} />
          </>
        )}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.125, -0.05, 0.155]} scale={[1, 0.6, 0.4]}>
            <sphereGeometry args={[0.035, 10, 8]} />
            <meshBasicMaterial color={PALETTE.cheek} transparent opacity={0.8} />
          </mesh>
        ))}
        <mesh position={[0, -0.06, 0.19]} rotation={[Math.PI, 0, 0]}>
          <torusGeometry args={[0.022, 0.007, 6, 12, Math.PI]} />
          <meshStandardMaterial color={PALETTE.ink} />
        </mesh>
        {/* cap */}
        <mesh position={[0, 0.04, -0.01]} rotation={[-0.25, 0, 0]} castShadow>
          <sphereGeometry args={[0.205, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2.3]} />
          <Toy color={color} />
        </mesh>
        <mesh position={[0, 0.12, 0.13]} rotation={[0.35, 0, 0]} scale={[1.3, 0.25, 1]}>
          <sphereGeometry args={[0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <Toy color={shade(color, 0.12)} />
        </mesh>
        <mesh position={[0, 0.23, -0.02]}>
          <sphereGeometry args={[0.045, 12, 10]} />
          <Toy color={PALETTE.white} />
        </mesh>
      </group>
    </group>
  );
}

export function Token({ color, x, z, baseY, travelMs, teleport, active, bankrupt, napping, motion }: TokenProps) {
  const group = useRef<Group>(null);
  const body = useRef<Group>(null);
  const marker = useRef<Group>(null);
  const anim = useRef({ from: new Vector3(x, baseY, z), to: new Vector3(x, baseY, z), start: -1, dur: 0, arc: 0.4 });

  useLayoutEffect(() => {
    const g = group.current;
    const a = anim.current;
    a.to.set(x, baseY, z);
    if (!g) return;
    if (travelMs <= 0 || !motion) {
      g.position.copy(a.to);
      a.start = -1;
      return;
    }
    a.from.copy(g.position);
    a.start = -2; // resolved to clock time on the next frame
    a.dur = travelMs / 1000;
    a.arc = teleport ? 2.2 : 0.42;
  }, [x, z, baseY, travelMs, teleport, motion]);

  useFrame(({ clock }) => {
    const g = group.current;
    const b = body.current;
    const a = anim.current;
    if (!g || !b) return;
    const now = clock.elapsedTime;
    if (a.start === -2) a.start = now;
    if (a.start >= 0) {
      const t = Math.min(1, (now - a.start) / a.dur);
      g.position.lerpVectors(a.from, a.to, t);
      g.position.y += Math.sin(Math.PI * t) * a.arc;
      const dx = a.to.x - a.from.x;
      const dz = a.to.z - a.from.z;
      if (Math.abs(dx) + Math.abs(dz) > 0.01) g.rotation.y = Math.atan2(dx, dz);
      // squash on take-off and landing, stretch mid-air
      const s = t < 0.15 || t > 0.85 ? 0.85 : 1.08;
      b.scale.set(2 - s, s, 2 - s);
      if (t >= 1) {
        a.start = -1;
        g.rotation.y = 0;
      }
    } else {
      const breathe = motion ? Math.sin(now * (active ? 6 : 2.2)) : 0;
      b.scale.set(1 - breathe * 0.02, 1 + breathe * (active ? 0.05 : 0.025), 1 - breathe * 0.02);
      g.rotation.y += (0 - g.rotation.y) * 0.15;
    }
    if (marker.current) {
      marker.current.visible = active && a.start < 0;
      marker.current.position.y = 0.95 + (motion ? Math.sin(now * 4) * 0.06 : 0);
      marker.current.rotation.y = motion ? now * 2 : 0;
    }
  });

  if (bankrupt) return null;
  return (
    <group ref={group} position={[x, baseY, z]}>
      <group ref={body}>
        <Chibi color={color} napping={napping} />
      </group>
      <group ref={marker} position={[0, 0.95, 0]}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.08, 0.14, 4]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} />
        </mesh>
      </group>
    </group>
  );
}
