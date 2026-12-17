import { useLayoutEffect, useMemo, useRef } from "react";
import { RBox } from "./RBox";
import { useFrame } from "@react-three/fiber";
import { Euler, InstancedMesh, Matrix4, type Group } from "three";
import { PALETTE } from "./palette";

const SIZE = 0.62;
const H = SIZE / 2 + 0.002;
const P = 0.15;

/** Pip layout per value in face-local 2D coords. */
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-P, -P], [P, P]],
  3: [[-P, -P], [0, 0], [P, P]],
  4: [[-P, -P], [P, -P], [-P, P], [P, P]],
  5: [[-P, -P], [P, -P], [0, 0], [-P, P], [P, P]],
  6: [[-P, -P], [P, -P], [-P, 0], [P, 0], [-P, P], [P, P]],
};

/** Face value -> [position of face centre, rotation that makes a circle face outwards]. */
const FACES: { value: number; pos: [number, number, number]; rot: [number, number, number] }[] = [
  { value: 1, pos: [0, H, 0], rot: [-Math.PI / 2, 0, 0] },
  { value: 6, pos: [0, -H, 0], rot: [Math.PI / 2, 0, 0] },
  { value: 2, pos: [H, 0, 0], rot: [0, Math.PI / 2, 0] },
  { value: 5, pos: [-H, 0, 0], rot: [0, -Math.PI / 2, 0] },
  { value: 3, pos: [0, 0, H], rot: [0, 0, 0] },
  { value: 4, pos: [0, 0, -H], rot: [0, Math.PI, 0] },
];

/** Euler that turns face `value` to point up (+y). */
function upRotation(value: number): [number, number, number] {
  switch (value) {
    case 6:
      return [Math.PI, 0, 0];
    case 2:
      return [0, 0, Math.PI / 2];
    case 5:
      return [0, 0, -Math.PI / 2];
    case 3:
      return [-Math.PI / 2, 0, 0];
    case 4:
      return [Math.PI / 2, 0, 0];
    default:
      return [0, 0, 0];
  }
}

interface Pip {
  key: string;
  face: (typeof FACES)[number];
  u: number;
  v: number;
  red: boolean;
}

/** All pips of one colour on a die in a single instanced draw call. */
function Pips({ pips, red }: { pips: Pip[]; red: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const mine = useMemo(() => pips.filter((p) => p.red === red), [pips, red]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const face = new Matrix4();
    const local = new Matrix4();
    const e = new Euler();
    mine.forEach((p, i) => {
      face.makeRotationFromEuler(e.set(...p.face.rot)).setPosition(...p.face.pos);
      const r = red ? 0.09 : 0.055;
      local.makeScale(r, r, 1).setPosition(p.u, p.v, 0.001);
      mesh.setMatrixAt(i, face.multiply(local));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [mine, red]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, mine.length]} frustumCulled={false}>
      <circleGeometry args={[1, 20]} />
      <meshStandardMaterial color={red ? "#ff4f7b" : PALETTE.ink} roughness={0.4} />
    </instancedMesh>
  );
}

function Die({ value, rollId, x, motion, durationS, delay }: { value: number; rollId: number; x: number; motion: boolean; durationS: number; delay: number }) {
  const outer = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const anim = useRef({ start: -1, spin: new Euler(), yaw: 0 });

  const pips = useMemo(
    () =>
      FACES.flatMap((face) =>
        (PIPS[face.value] ?? []).map(([u, v], i) => ({ key: `${face.value}-${i}`, face, u, v, red: face.value === 1 })),
      ),
    [],
  );

  useLayoutEffect(() => {
    const a = anim.current;
    const seed = rollId * 7.13 + x;
    a.yaw = Math.sin(seed) * 0.5;
    a.spin.set(Math.PI * (4 + (seed % 2)), Math.PI * (2 + Math.cos(seed)), Math.PI * 3);
    a.start = rollId > 0 && motion ? -2 : -1;
  }, [rollId, motion, x]);

  useFrame(({ clock }) => {
    const o = outer.current;
    const i = inner.current;
    const a = anim.current;
    if (!o || !i) return;
    const [rx, ry, rz] = upRotation(value);
    if (a.start === -2) a.start = clock.elapsedTime + delay;
    let t = 1;
    if (a.start >= 0) t = Math.max(0, Math.min(1, (clock.elapsedTime - a.start) / durationS));
    const ease = 1 - Math.pow(1 - t, 3);
    const left = 1 - ease;
    i.rotation.set(rx + a.spin.x * left, ry + a.spin.y * left, rz + a.spin.z * left);
    // drop in and bounce twice
    const bounce = t < 1 ? Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) * 1.6 : 0;
    o.position.set(x + Math.sin(t * Math.PI) * 0.15 * Math.sign(x || 1), SIZE / 2 + bounce, 0);
    o.rotation.y = a.yaw * (0.4 + ease * 0.6);
    if (t >= 1 && a.start >= 0) a.start = -1;
  });

  return (
    <group ref={outer} position={[x, SIZE / 2, 0]}>
      <group ref={inner}>
        <RBox args={[SIZE, SIZE, SIZE]} radius={0.13} smoothness={4} castShadow>
          <meshStandardMaterial color={PALETTE.white} roughness={0.35} />
        </RBox>
        <Pips pips={pips} red={false} />
        <Pips pips={pips} red />
      </group>
    </group>
  );
}

interface DiceProps {
  values: [number, number];
  rollId: number;
  motion: boolean;
  durationMs: number;
}

/** Two chunky dice in the middle of the board; they tumble whenever `rollId` changes. */
export function Dice({ values, rollId, motion, durationMs }: DiceProps) {
  const d = Math.max(0.2, (durationMs / 1000) * 0.85);
  return (
    <group position={[0, 0.1, 0.75]}>
      <Die value={values[0]} rollId={rollId} x={-0.48} motion={motion} durationS={d} delay={0} />
      <Die value={values[1]} rollId={rollId} x={0.48} motion={motion} durationS={d} delay={0.05} />
    </group>
  );
}
