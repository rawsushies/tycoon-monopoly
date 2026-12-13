import { RoundedBox } from "@react-three/drei";
import { PALETTE, shade, tint } from "./palette";
import { Toy } from "./Toy";
import { usePop } from "./usePop";

interface BuildingProps {
  level: number;
  color: string;
  animate: boolean;
}

function Flag({ color }: { color: string }) {
  return (
    <group position={[0.12, 0, 0]}>
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.018, 0.022, 0.4, 8]} />
        <Toy color={PALETTE.white} />
      </mesh>
      <mesh position={[0, 0.41, 0]}>
        <sphereGeometry args={[0.035, 12, 12]} />
        <Toy color={PALETTE.gold} />
      </mesh>
      <RoundedBox args={[0.2, 0.13, 0.025]} radius={0.012} position={[-0.11, 0.32, 0]} castShadow>
        <Toy color={color} />
      </RoundedBox>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.06, 0.07, 0.04, 16]} />
        <Toy color={tint(color, 0.5)} />
      </mesh>
    </group>
  );
}

function Windows({ rows, y0, gap, width, depth }: { rows: number; y0: number; gap: number; width: number; depth: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <RoundedBox key={i} args={[width, 0.06, 0.02]} radius={0.01} position={[0, y0 + i * gap, depth]}>
          <Toy color={PALETTE.window} emissive={PALETTE.window} glow={0.25} />
        </RoundedBox>
      ))}
    </>
  );
}

function Outpost({ color }: { color: string }) {
  return (
    <group>
      <RoundedBox args={[0.32, 0.24, 0.3]} radius={0.05} position={[0, 0.12, 0]} castShadow>
        <Toy color={PALETTE.wall} />
      </RoundedBox>
      <mesh position={[0, 0.33, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.27, 0.2, 4]} />
        <Toy color={color} />
      </mesh>
      <RoundedBox args={[0.09, 0.13, 0.02]} radius={0.02} position={[0, 0.07, 0.155]}>
        <Toy color={shade(color, 0.25)} />
      </RoundedBox>
    </group>
  );
}

function Villa({ color }: { color: string }) {
  return (
    <group>
      <RoundedBox args={[0.46, 0.28, 0.32]} radius={0.06} position={[0, 0.14, 0]} castShadow>
        <Toy color={PALETTE.wall} />
      </RoundedBox>
      <mesh position={[0, 0.36, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 1.25]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 0.52, 3]} />
        <Toy color={color} />
      </mesh>
      <RoundedBox args={[0.06, 0.14, 0.06]} radius={0.02} position={[0.14, 0.46, -0.04]} castShadow>
        <Toy color={shade(color, 0.2)} />
      </RoundedBox>
      <RoundedBox args={[0.1, 0.14, 0.02]} radius={0.02} position={[0, 0.08, 0.165]}>
        <Toy color={shade(color, 0.25)} />
      </RoundedBox>
      <RoundedBox args={[0.08, 0.07, 0.02]} radius={0.015} position={[-0.14, 0.17, 0.165]}>
        <Toy color={PALETTE.window} />
      </RoundedBox>
      <RoundedBox args={[0.08, 0.07, 0.02]} radius={0.015} position={[0.14, 0.17, 0.165]}>
        <Toy color={PALETTE.window} />
      </RoundedBox>
    </group>
  );
}

function Tower({ color }: { color: string }) {
  return (
    <group>
      <RoundedBox args={[0.34, 0.66, 0.34]} radius={0.07} position={[0, 0.33, 0]} castShadow>
        <Toy color={tint(color, 0.55)} />
      </RoundedBox>
      <Windows rows={4} y0={0.16} gap={0.13} width={0.22} depth={0.172} />
      <RoundedBox args={[0.38, 0.08, 0.38]} radius={0.035} position={[0, 0.69, 0]} castShadow>
        <Toy color={color} />
      </RoundedBox>
      <mesh position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.14, 6]} />
        <Toy color={PALETTE.white} />
      </mesh>
      <mesh position={[0, 0.86, 0]}>
        <sphereGeometry args={[0.03, 10, 10]} />
        <Toy color={PALETTE.pink} emissive={PALETTE.pink} glow={0.6} />
      </mesh>
    </group>
  );
}

function Landmark({ color }: { color: string }) {
  return (
    <group>
      <RoundedBox args={[0.5, 0.16, 0.5]} radius={0.06} position={[0, 0.08, 0]} castShadow>
        <Toy color={color} />
      </RoundedBox>
      <RoundedBox args={[0.32, 0.6, 0.32]} radius={0.08} position={[0, 0.46, 0]} castShadow>
        <Toy color={PALETTE.wall} />
      </RoundedBox>
      <Windows rows={3} y0={0.3} gap={0.14} width={0.2} depth={0.162} />
      <mesh position={[0, 0.76, 0]} castShadow>
        <sphereGeometry args={[0.17, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={PALETTE.gold} roughness={0.25} metalness={0.45} />
      </mesh>
      <mesh position={[0, 1.0, 0]} rotation={[0, 0, Math.PI / 4]}>
        <octahedronGeometry args={[0.07]} />
        <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.goldDeep} emissiveIntensity={0.6} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Chunky toy building for a property level, in the owner's colour. Pops when it changes. */
export function Building({ level, color, animate }: BuildingProps) {
  const ref = usePop(`${level}-${color}`, animate);
  return (
    <group ref={ref}>
      {level <= 0 && <Flag color={color} />}
      {level === 1 && <Outpost color={color} />}
      {level === 2 && <Villa color={color} />}
      {level === 3 && <Tower color={color} />}
      {level >= 4 && <Landmark color={color} />}
    </group>
  );
}
