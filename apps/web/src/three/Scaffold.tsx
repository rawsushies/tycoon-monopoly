import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, MeshToonMaterial, SphereGeometry, type Group } from "three";
import { PALETTE } from "./palette";
import { TOON_RAMP } from "./toon";

/** How long the lot shows scaffolding before the new building pops (seconds). */
export const CONSTRUCT_S = 0.6;

/** Tile → time (performance clock, s) of its latest "built" beat; read by Building. */
export const constructionMarks = new Map<number, number>();

const box = new BoxGeometry(1, 1, 1);
const puff = new SphereGeometry(1, 7, 5);
const poleMat = new MeshToonMaterial({ color: PALETTE.gold, gradientMap: TOON_RAMP });
const plankMat = new MeshToonMaterial({ color: "#c99a6b", gradientMap: TOON_RAMP });
const craneMat = new MeshToonMaterial({ color: "#ff9a3d", gradientMap: TOON_RAMP });
const cableMat = new MeshToonMaterial({ color: "#5b4f78", gradientMap: TOON_RAMP });
const dustMat = new MeshToonMaterial({ color: "#efe3d0", gradientMap: TOON_RAMP, transparent: true, opacity: 0.85 });

const POLES: [number, number][] = [
  [-0.22, -0.2],
  [0.22, -0.2],
  [-0.22, 0.2],
  [0.22, 0.2],
];
const DUST: [number, number, number][] = [
  [-0.26, 0.24, 0],
  [0.27, 0.2, 1.3],
  [0, -0.28, 2.6],
  [-0.2, -0.22, 3.9],
  [0.25, -0.18, 5.2],
];

/**
 * A short construction beat: scaffolding snaps up, a toy crane swings its jib and dust puffs
 * rise, then everything shrinks away as the new building pops. Shared geometry/materials.
 */
export function Scaffold({ height = 0.55 }: { height?: number }) {
  const root = useRef<Group>(null);
  const jib = useRef<Group>(null);
  const dust = useRef<Group>(null);
  const born = useRef(-1);
  useFrame(({ clock }) => {
    if (born.current < 0) born.current = clock.elapsedTime;
    const t = (clock.elapsedTime - born.current) / CONSTRUCT_S;
    const g = root.current;
    if (!g) return;
    // Rise in, hold, then shrink away as the building appears.
    const k = t < 0.2 ? t / 0.2 : t > 0.85 ? Math.max(0, 1 - (t - 0.85) / 0.25) : 1;
    g.scale.set(1, Math.max(0.001, k), 1);
    if (jib.current) jib.current.rotation.y = -0.6 + Math.min(1, t) * 1.4;
    const d = dust.current;
    if (d) {
      d.children.forEach((c, i) => {
        const p = DUST[i];
        if (!p) return;
        const a = Math.min(1, Math.max(0, t * 1.4 - i * 0.08));
        c.position.set(p[0] * (1 + a * 0.6), 0.04 + a * 0.35, p[1] * (1 + a * 0.6));
        c.scale.setScalar(Math.max(0.001, 0.07 + a * 0.08) * (1 - a * 0.7));
      });
    }
  });
  const h = height;
  return (
    <group>
      <group ref={root}>
        {POLES.map(([x, z], i) => (
          <mesh key={i} geometry={box} material={poleMat} position={[x, h / 2, z]} scale={[0.03, h, 0.03]} raycast={() => null} />
        ))}
        {[0.35, 0.75].map((f) => (
          <group key={f} position={[0, h * f, 0]}>
            <mesh geometry={box} material={plankMat} position={[0, 0, 0.2]} scale={[0.48, 0.025, 0.05]} raycast={() => null} />
            <mesh geometry={box} material={plankMat} position={[0, 0, -0.2]} scale={[0.48, 0.025, 0.05]} raycast={() => null} />
          </group>
        ))}
        {/* Crane: mast plus a swinging jib with a hanging hook. */}
        <mesh geometry={box} material={craneMat} position={[0.3, h * 0.9, -0.26]} scale={[0.04, h * 1.8, 0.04]} raycast={() => null} />
        <group ref={jib} position={[0.3, h * 1.8, -0.26]}>
          <mesh geometry={box} material={craneMat} position={[-0.22, 0, 0]} scale={[0.6, 0.035, 0.035]} raycast={() => null} />
          <mesh geometry={box} material={cableMat} position={[-0.42, -0.18, 0]} scale={[0.008, 0.36, 0.008]} raycast={() => null} />
          <mesh geometry={box} material={poleMat} position={[-0.42, -0.38, 0]} scale={[0.07, 0.05, 0.07]} raycast={() => null} />
        </group>
      </group>
      <group ref={dust}>
        {DUST.map((_, i) => (
          <mesh key={i} geometry={puff} material={dustMat} scale={0.001} raycast={() => null} />
        ))}
      </group>
    </group>
  );
}
