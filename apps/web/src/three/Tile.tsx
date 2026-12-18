import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Sparkles } from "@react-three/drei";
import { RBox } from "./RBox";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { InstancedMesh, Matrix4, MeshBasicMaterial, type Group, type Mesh } from "three";
import { frameGeometry, rbox } from "./geo";
import { useQuality } from "./quality";
import type { TileKind, Zone } from "@dd/engine";
import { CELL } from "../game/boardLayout";
import { Building } from "./Building";
import { PALETTE } from "./palette";
import { makeTileTexture, type LotSide, type TileFace } from "./tileTexture";
import { TileProp } from "./TileProps";
import { Toy } from "./Toy";

export const TILE_SIZE = CELL * 0.94;
export const TILE_HEIGHT = 0.2;
export const TILE_TOP = TILE_HEIGHT;
/** Props and buildings stand on the back half of the tile so the label stays readable. */
export const LOT_Z = -0.2;

/** Side-column lots: distance of the building strip's centre from the tile centre. */
export const SIDE_LOT_X = 0.27;

/** Lot centre (relative to the tile centre) and the building's yaw so its front faces the road. */
export function lotTransform(lot: LotSide): { x: number; z: number; rot: number } {
  if (lot === "left") return { x: -SIDE_LOT_X, z: 0, rot: Math.PI / 2 };
  if (lot === "right") return { x: SIDE_LOT_X, z: 0, rot: -Math.PI / 2 };
  return { x: 0, z: LOT_Z, rot: 0 };
}

export interface TileModel {
  index: number;
  kind: TileKind;
  x: number;
  z: number;
  /** Where the building lot sits on the tile (see `lotSideFor`). */
  lot: LotSide;
  face: TileFace;
  building: { level: number; color: string; zone?: Zone; landmark: boolean } | null;
  gala: boolean;
  pickable: boolean;
  selected: boolean;
}

interface TileProps {
  tile: TileModel;
  motion: boolean;
  onPick: (index: number) => void;
}

function PickHalo({ motion }: { motion: boolean }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.position.y = TILE_TOP + 0.75 + (motion ? Math.sin(t * 4) * 0.08 : 0);
    ref.current.rotation.y = motion ? t * 2 : 0;
  });
  return (
    <>
      <RBox args={[TILE_SIZE + 0.1, 0.08, TILE_SIZE + 0.1]} radius={0.06} position={[0, 0.02, 0]}>
        <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.gold} emissiveIntensity={0.9} />
      </RBox>
      <group ref={ref}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.13, 0.22, 4]} />
          <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.goldDeep} emissiveIntensity={0.5} />
        </mesh>
      </group>
    </>
  );
}

const BULBS = 14;
const BULB_COLORS = ["#ff7b9c", "#ffcc3d", "#7fe0ff", "#b78cff"];

/** Party tile: pulsing gold ring, a string of blinking bulbs and drifting sparkles. */
function GalaGlow({ motion, tier }: { motion: boolean; tier: number }) {
  const ring = useRef<Mesh>(null);
  const bulbs = useRef<Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (ring.current && motion) ring.current.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
    const g = bulbs.current;
    if (!g) return;
    const step = motion ? Math.floor(t * 4) : 0;
    g.children.forEach((c, i) => {
      const lit = (i + step) % 2 === 0;
      c.scale.setScalar(lit ? 1.25 : 0.8);
      const m = (c as Mesh).material as MeshBasicMaterial;
      m.opacity = lit ? 1 : 0.45;
    });
  });
  const half = TILE_SIZE / 2 - 0.02;
  return (
    <>
      <mesh ref={ring} position={[0, TILE_TOP + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.44, 0.52, 40]} />
        <meshBasicMaterial color={PALETTE.gold} transparent opacity={0.85} />
      </mesh>
      <group ref={bulbs}>
        {Array.from({ length: BULBS }, (_, i) => {
          // Bulbs walk round the tile's edge.
          const u = (i / BULBS) * 4;
          const side = Math.floor(u);
          const f = u - side - 0.5;
          const p: [number, number] = side === 0 ? [f * 2 * half, half] : side === 1 ? [half, -f * 2 * half] : side === 2 ? [-f * 2 * half, -half] : [-half, f * 2 * half];
          return (
            <mesh key={i} position={[p[0], TILE_TOP + 0.04, p[1]]}>
              <sphereGeometry args={[0.03, 8, 6]} />
              <meshBasicMaterial color={BULB_COLORS[i % BULB_COLORS.length]} transparent toneMapped={false} />
            </mesh>
          );
        })}
      </group>
      {tier > 0 && (
        <Sparkles count={22} scale={[1, 1.1, 1]} position={[0, TILE_TOP + 0.55, 0]} size={5} speed={motion ? 0.8 : 0} color="#fff1a8" />
      )}
    </>
  );
}

/** Shared pulsing frame materials, one per owner colour, animated by a single frame hook. */
const ownerGlow = new Map<string, MeshBasicMaterial>();
function ownerGlowMaterial(color: string): MeshBasicMaterial {
  let m = ownerGlow.get(color);
  if (!m) {
    m = new MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
    ownerGlow.set(color, m);
  }
  return m;
}

/** Mount once: breathes every owner's tile frames in sync (owner colour glow pulse). */
export function OwnerGlowPulse({ motion }: { motion: boolean }) {
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    let i = 0;
    for (const m of ownerGlow.values()) {
      m.opacity = motion ? 0.45 + Math.sin(t * 2.2 + i * 1.3) * 0.25 : 0.55;
      i++;
    }
  });
  return null;
}

function OwnerFrame({ color }: { color: string }) {
  const geo = useMemo(() => frameGeometry(TILE_SIZE / 2 + 0.035, TILE_SIZE / 2 - 0.04, 0.1, 0.06), []);
  return (
    <mesh geometry={geo} material={ownerGlowMaterial(color)} position={[0, TILE_TOP + 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} />
  );
}

/** Gala host building bobs to the music. */
function Bounce({ on, motion, children }: { on: boolean; motion: boolean; children: React.ReactNode }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    if (!on || !motion) {
      g.scale.set(1, 1, 1);
      g.position.y = 0;
      return;
    }
    const k = Math.abs(Math.sin(clock.elapsedTime * Math.PI * 2));
    g.scale.set(1 + (1 - k) * 0.06, 0.92 + k * 0.1, 1 + (1 - k) * 0.06);
    g.position.y = k * 0.03;
  });
  return <group ref={ref}>{children}</group>;
}

export function Tile({ tile, motion, onPick }: TileProps) {
  const tier = useQuality((s) => s.tier);
  const { face } = tile;
  const texture = useMemo(
    () => makeTileTexture(face),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuild only when visible text/colours change
    [face.name, face.accent, face.caption, face.owner, face.corner, face.zone, face.lot],
  );
  useEffect(() => () => texture.dispose(), [texture]);

  const lotPos = lotTransform(tile.lot);
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 8) return; // it was an orbit drag, not a tap
    onPick(tile.index);
  };

  return (
    <group position={[tile.x, 0, tile.z]}>
      <group
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <mesh position={[0, TILE_TOP + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[TILE_SIZE - 0.06, TILE_SIZE - 0.06]} />
          <meshStandardMaterial map={texture} roughness={0.75} />
        </mesh>
      </group>
      <group position={[lotPos.x, TILE_TOP, lotPos.z]} rotation={[0, lotPos.rot, 0]}>
        {tile.kind !== "city" && <TileProp kind={tile.kind} motion={motion} />}
        {tile.building && (
          <group position={tile.kind === "resort" ? [-0.28, 0, 0.02] : [0, 0, 0]} scale={tile.kind === "resort" ? 0.8 : 1}>
            <Bounce on={tile.gala} motion={motion}>
              <Building level={tile.building.level} color={tile.building.color} zone={tile.building.zone} landmark={tile.building.landmark} animate={motion} tile={tile.index} />
            </Bounce>
          </group>
        )}
      </group>
      {tile.building && <OwnerFrame color={tile.building.color} />}
      {tile.gala && <GalaGlow motion={motion} tier={tier} />}
      {tile.pickable && <PickHalo motion={motion} />}
      {tile.selected && !tile.pickable && (
        <RBox args={[TILE_SIZE + 0.12, 0.1, TILE_SIZE + 0.12]} radius={0.06} position={[0, 0.03, 0]}>
          <meshStandardMaterial color="#ffffff" emissive={PALETTE.gold} emissiveIntensity={0.7} />
        </RBox>
      )}
    </group>
  );
}


/** Every tile's chunky base in one instanced draw call (the textured tops stay per tile). */
export function TileBases({ positions }: { positions: [number, number][] }) {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => rbox(TILE_SIZE, TILE_HEIGHT, TILE_SIZE, 0.08, 3), []);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    positions.forEach(([x, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, TILE_HEIGHT / 2, z)));
    mesh.count = positions.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [positions]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, Math.max(1, positions.length)]} receiveShadow raycast={() => null}>
      <Toy color={PALETTE.tileSide} />
    </instancedMesh>
  );
}
