import { useEffect, useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import { CELL } from "../game/boardLayout";
import { PALETTE } from "./palette";
import { makeLogoTexture } from "./tileTexture";
import { Toy } from "./Toy";

function Tree({ x, z, s = 1, tone = 0 }: { x: number; z: number; s?: number; tone?: number }) {
  const leaf = ["#6fdc96", "#57cf85", "#8be6a8"][tone % 3] ?? "#6fdc96";
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.065, 0.24, 10]} />
        <Toy color="#c98d5c" />
      </mesh>
      <mesh position={[0, 0.38, 0]} castShadow>
        <sphereGeometry args={[0.22, 18, 14]} />
        <Toy color={leaf} />
      </mesh>
      <mesh position={[0.08, 0.52, 0.04]} castShadow>
        <sphereGeometry args={[0.13, 14, 12]} />
        <Toy color={leaf} />
      </mesh>
    </group>
  );
}

function Cloud({ x, y, z, s }: { x: number; y: number; z: number; s: number }) {
  return (
    <group position={[x, y, z]} scale={s}>
      {[
        [0, 0, 0, 0.5],
        [0.45, -0.08, 0.05, 0.38],
        [-0.45, -0.1, 0, 0.36],
        [0.15, 0.22, -0.05, 0.36],
      ].map(([px, py, pz, r], i) => (
        <mesh key={i} position={[px ?? 0, py ?? 0, pz ?? 0]}>
          <sphereGeometry args={[r ?? 0.4, 18, 14]} />
          <meshStandardMaterial color="#ffffff" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/** Island base under the board, the grassy park in the middle, trees, water and clouds. */
export function Scenery({ sideLength }: { sideLength: number }) {
  const span = sideLength * CELL;
  const inner = span - CELL * 1.1;
  const trees = useMemo(
    () => [
      { x: -inner / 2 + 0.5, z: -inner / 2 + 0.5, s: 1.1, tone: 0 },
      { x: -inner / 2 + 1.1, z: -inner / 2 + 0.35, s: 0.8, tone: 2 },
      { x: inner / 2 - 0.5, z: -inner / 2 + 0.55, s: 1, tone: 1 },
      { x: inner / 2 - 0.45, z: inner / 2 - 0.5, s: 1.15, tone: 0 },
      { x: inner / 2 - 1.05, z: inner / 2 - 0.35, s: 0.75, tone: 2 },
      { x: -inner / 2 + 0.5, z: inner / 2 - 0.55, s: 0.95, tone: 1 },
    ],
    [inner],
  );
  const logo = useMemo(() => makeLogoTexture(), []);
  useEffect(() => () => logo.dispose(), [logo]);
  return (
    <group>
      <mesh position={[0, 0.1, -inner * 0.24]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[inner * 0.62, inner * 0.62 * 0.375]} />
        <meshBasicMaterial map={logo} transparent toneMapped={false} />
      </mesh>
      {/* Sandy island slab */}
      <RoundedBox args={[span + 2.2, 0.5, span + 2.2]} radius={0.22} smoothness={4} position={[0, -0.26, 0]} receiveShadow>
        <Toy color={PALETTE.sand} />
      </RoundedBox>
      <RoundedBox args={[span + 2.6, 0.3, span + 2.6]} radius={0.12} smoothness={4} position={[0, -0.55, 0]} castShadow>
        <Toy color={PALETTE.sandDark} />
      </RoundedBox>
      {/* Grassy park in the middle */}
      <RoundedBox args={[inner, 0.12, inner]} radius={0.06} position={[0, 0.03, 0]} receiveShadow>
        <Toy color={PALETTE.grass} />
      </RoundedBox>
      <mesh position={[0, 0.095, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[inner * 0.3, 48]} />
        <Toy color={PALETTE.grassDark} />
      </mesh>
      {trees.map((t, i) => (
        <Tree key={i} {...t} />
      ))}
      {/* Invisible floor that only catches the island's soft shadow */}
      <mesh position={[0, -0.71, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <shadowMaterial opacity={0.12} />
      </mesh>
      <Cloud x={-7.5} y={2.5} z={-6} s={1.1} />
      <Cloud x={8} y={3.2} z={-5} s={0.9} />
      <Cloud x={-9} y={1.5} z={3} s={0.8} />
    </group>
  );
}
