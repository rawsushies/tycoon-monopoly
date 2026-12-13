import { useEffect, useMemo, useRef } from "react";
import { RoundedBox, Sparkles } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import type { Group, Mesh } from "three";
import type { TileKind } from "@dd/engine";
import { CELL } from "../game/boardLayout";
import { Building } from "./Building";
import { PALETTE } from "./palette";
import { makeTileTexture, type TileFace } from "./tileTexture";
import { TileProp } from "./TileProps";
import { Toy } from "./Toy";

export const TILE_SIZE = CELL * 0.94;
export const TILE_HEIGHT = 0.2;
export const TILE_TOP = TILE_HEIGHT;
/** Props and buildings stand on the back half of the tile so the label stays readable. */
export const LOT_Z = -0.2;

export interface TileModel {
  index: number;
  kind: TileKind;
  x: number;
  z: number;
  face: TileFace;
  building: { level: number; color: string } | null;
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
      <RoundedBox args={[TILE_SIZE + 0.1, 0.08, TILE_SIZE + 0.1]} radius={0.06} position={[0, 0.02, 0]}>
        <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.gold} emissiveIntensity={0.9} />
      </RoundedBox>
      <group ref={ref}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.13, 0.22, 4]} />
          <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.goldDeep} emissiveIntensity={0.5} />
        </mesh>
      </group>
    </>
  );
}

function GalaGlow({ motion }: { motion: boolean }) {
  const ring = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (ring.current && motion) ring.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.06);
  });
  return (
    <>
      <mesh ref={ring} position={[0, TILE_TOP + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.44, 0.52, 40]} />
        <meshBasicMaterial color={PALETTE.gold} transparent opacity={0.85} />
      </mesh>
      <Sparkles count={22} scale={[1, 1.1, 1]} position={[0, TILE_TOP + 0.55, 0]} size={5} speed={motion ? 0.8 : 0} color="#fff1a8" />
    </>
  );
}

export function Tile({ tile, motion, onPick }: TileProps) {
  const { face } = tile;
  const texture = useMemo(
    () => makeTileTexture(face),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuild only when visible text/colours change
    [face.name, face.accent, face.caption, face.owner, face.corner],
  );
  useEffect(() => () => texture.dispose(), [texture]);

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
        <RoundedBox args={[TILE_SIZE, TILE_HEIGHT, TILE_SIZE]} radius={0.08} smoothness={3} position={[0, TILE_HEIGHT / 2, 0]} receiveShadow>
          <Toy color={PALETTE.tileSide} />
        </RoundedBox>
        <mesh position={[0, TILE_TOP + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[TILE_SIZE - 0.06, TILE_SIZE - 0.06]} />
          <meshStandardMaterial map={texture} roughness={0.75} />
        </mesh>
      </group>
      <group position={[0, TILE_TOP, LOT_Z]}>
        {tile.kind !== "city" && <TileProp kind={tile.kind} motion={motion} />}
        {tile.building && (
          <group position={tile.kind === "resort" ? [-0.28, 0, 0.02] : [0, 0, 0]} scale={tile.kind === "resort" ? 0.8 : 1}>
            <Building level={tile.building.level} color={tile.building.color} animate={motion} />
          </group>
        )}
      </group>
      {tile.gala && <GalaGlow motion={motion} />}
      {tile.pickable && <PickHalo motion={motion} />}
      {tile.selected && !tile.pickable && (
        <RoundedBox args={[TILE_SIZE + 0.12, 0.1, TILE_SIZE + 0.12]} radius={0.06} position={[0, 0.03, 0]}>
          <meshStandardMaterial color="#ffffff" emissive={PALETTE.gold} emissiveIntensity={0.7} />
        </RoundedBox>
      )}
    </group>
  );
}

