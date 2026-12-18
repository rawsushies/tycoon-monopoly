import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, DoubleSide, MeshBasicMaterial, SRGBColorSpace, type Group } from "three";
import type { GameState, PropertyState, Zone } from "@dd/engine";
import { tilePlacement } from "../game/boardLayout";
import { ZONE_GLYPH, ZONE_INFO } from "../game/city";
import { rbox } from "./geo";
import { FONT_STACK, PALETTE, shade, tint } from "./palette";
import { TILE_SIZE } from "./Tile";
import { Toy } from "./Toy";

/**
 * Whole districts in 3D: when one player owns every parcel of a district, the tiles sit on a
 * raised plate in the owner's colour and a banner (crown icon, or the zone glyph + "HUB"
 * when every parcel shares one zone) stands on the grass in front of them. Icon and
 * lettering carry the meaning, so it never relies on colour alone.
 */

export interface DistrictModel {
  id: string;
  owner: string;
  color: string;
  hub: Zone | null;
  /** Plate centre and size (world units). */
  x: number;
  z: number;
  w: number;
  d: number;
  /** Banner position (inside the ring, facing the camera). */
  bx: number;
  bz: number;
}

/** Fully owned districts from the (animated) property map. Pure: exported for tests. */
export function ownedDistricts(game: GameState, properties: Record<number, PropertyState>): DistrictModel[] {
  const out: DistrictModel[] = [];
  const n = game.map.sideLength;
  const city = !!game.balance.city;
  for (const g of game.map.groups) {
    const tiles: number[] = [];
    game.map.tiles.forEach((t, i) => {
      if (t.kind === "city" && t.group === g.id) tiles.push(i);
    });
    if (tiles.length < 2) continue;
    const owner = properties[tiles[0] ?? -1]?.owner;
    if (!owner || !tiles.every((t) => properties[t]?.owner === owner)) continue;
    const zone = properties[tiles[0] ?? -1]?.zone;
    const hub = city && zone && tiles.every((t) => properties[t]?.zone === zone) ? zone : null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let side = 0;
    for (const t of tiles) {
      const p = tilePlacement(t, n);
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
      side = p.side;
    }
    const pad = TILE_SIZE / 2 + 0.1;
    const x = (minX + maxX) / 2;
    const z = (minZ + maxZ) / 2;
    // Banners stand where they hide no tile names from the default (front) camera: inside the
    // ring for the near row, behind the board edge for the far row and the side columns.
    const [ix, iz] = side === 0 ? [0, -1] : side === 1 ? [-1, 0] : side === 2 ? [0, -1] : [1, 0];
    const reach = TILE_SIZE / 2 + (side === 0 ? 0.32 : 0.22);
    const color = game.players.find((p) => p.id === owner)?.color ?? "#999999";
    out.push({ id: g.id, owner, color, hub, x, z, w: maxX - minX + pad * 2, d: maxZ - minZ + pad * 2, bx: x + ix * reach, bz: z + iz * reach });
  }
  return out;
}

const textureCache = new Map<string, CanvasTexture>();
function bannerTexture(color: string, hub: Zone | null): CanvasTexture {
  const key = `${color}:${hub ?? "-"}`;
  let tex = textureCache.get(key);
  if (tex) return tex;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Swallow-tail pennant in the owner's colour with a white border.
    ctx.beginPath();
    ctx.moveTo(8, 8);
    ctx.lineTo(248, 8);
    ctx.lineTo(248, 184);
    ctx.lineTo(128, 150);
    ctx.lineTo(8, 184);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = PALETTE.white;
    ctx.stroke();
    // Diagonal stripes: a pattern, so the banner never relies on hue alone.
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = tint(color, 0.25);
    ctx.lineWidth = 8;
    for (let k = -192; k < 256; k += 28) {
      ctx.beginPath();
      ctx.moveTo(k, 192);
      ctx.lineTo(k + 192, 0);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = PALETTE.white;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (hub && typeof Path2D !== "undefined") {
      ctx.save();
      ctx.translate(128 - 36, 18);
      ctx.scale(3, 3);
      for (const g of ZONE_GLYPH[hub]) {
        ctx.globalAlpha = g.opacity ?? 1;
        ctx.fillStyle = g.white ? color : PALETTE.white;
        ctx.fill(new Path2D(g.d));
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.fillStyle = PALETTE.white;
      ctx.font = `900 46px ${FONT_STACK}`;
      ctx.fillText("HUB", 128, 120);
    } else {
      // Crown.
      ctx.beginPath();
      ctx.moveTo(78, 96);
      ctx.lineTo(70, 36);
      ctx.lineTo(100, 62);
      ctx.lineTo(128, 26);
      ctx.lineTo(156, 62);
      ctx.lineTo(186, 36);
      ctx.lineTo(178, 96);
      ctx.closePath();
      ctx.fill();
      ctx.font = `900 30px ${FONT_STACK}`;
      ctx.fillText("DISTRICT", 128, 124);
    }
  }
  tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

const bannerMats = new Map<string, MeshBasicMaterial>();
function bannerMaterial(color: string, hub: Zone | null): MeshBasicMaterial {
  const key = `${color}:${hub ?? "-"}`;
  let m = bannerMats.get(key);
  if (!m) {
    m = new MeshBasicMaterial({ map: bannerTexture(color, hub), transparent: true, alphaTest: 0.5, side: DoubleSide, toneMapped: false });
    bannerMats.set(key, m);
  }
  return m;
}

function District({ d, motion }: { d: DistrictModel; motion: boolean }) {
  const flag = useRef<Group>(null);
  const seed = useMemo(() => d.x * 3.1 + d.z * 1.7, [d.x, d.z]);
  const pop = useRef(0);
  const monument = useRef<Group>(null);
  const mono = useRef(0);
  useFrame((_, dt) => {
    // Hub monument: pops up (elastic) a beat after the banner rises.
    const m = monument.current;
    if (m) {
      mono.current = motion ? Math.min(1.4, mono.current + dt) : 1.4;
      const t = Math.max(0, Math.min(1, (mono.current - 0.4) / 0.6));
      const s = t <= 0 ? 0.001 : 1.3 * (1 - Math.cos(t * Math.PI * 3) * Math.exp(-t * 5));
      m.scale.set(s, s, s);
      m.rotation.y = motion ? performance.now() / 2400 : 0;
    }
    const g = flag.current;
    if (!g) return;
    // Raise the banner once when the district is completed, then sway gently.
    pop.current = motion ? Math.min(1, pop.current + dt * 1.6) : 1;
    const k = 1 - Math.pow(1 - pop.current, 3);
    g.position.y = 0.4 + k * 0.82;
    g.rotation.y = motion ? Math.sin(performance.now() / 700 + seed) * 0.12 : 0;
  });
  const plateColor = tint(d.color, 0.35);
  const hubTint = d.hub ? ZONE_INFO[d.hub].color : PALETTE.gold;
  return (
    <group>
      {/* Raised plate under the district: shows as a soft owner-coloured rim round the tiles. */}
      <mesh geometry={rbox(d.w, 0.14, d.d, 0.1, 2)} position={[d.x, 0.07, d.z]} receiveShadow raycast={() => null}>
        <Toy color={plateColor} />
      </mesh>
      <group position={[d.bx, 0, d.bz]}>
        <mesh position={[0, 0.72, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.022, 0.03, 1.44, 8]} />
          <Toy color={PALETTE.white} />
        </mesh>
        <mesh position={[0, 1.47, 0]} raycast={() => null}>
          <sphereGeometry args={[0.06, 12, 10]} />
          <Toy color={hubTint} emissive={hubTint} glow={0.3} />
        </mesh>
        <mesh position={[0, 0.03, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.09, 0.1, 0.06, 14]} />
          <Toy color={shade(d.color, 0.1)} />
        </mesh>
        {d.hub && (
          // Hub monument beside the pole: plinth, zone-coloured obelisk and a glowing orb.
          <group ref={monument} position={[-0.2, 0, 0.04]} scale={0.001}>
            <mesh position={[0, 0.05, 0]} raycast={() => null}>
              <cylinderGeometry args={[0.11, 0.13, 0.1, 6]} />
              <Toy color={PALETTE.white} />
            </mesh>
            <mesh position={[0, 0.3, 0]} rotation={[0, Math.PI / 4, 0]} raycast={() => null}>
              <coneGeometry args={[0.075, 0.42, 4]} />
              <Toy color={hubTint} emissive={hubTint} glow={0.2} />
            </mesh>
            <mesh position={[0, 0.56, 0]} raycast={() => null}>
              <sphereGeometry args={[0.045, 10, 8]} />
              <Toy color={PALETTE.gold} emissive={PALETTE.gold} glow={0.6} />
            </mesh>
          </group>
        )}
        <group ref={flag}>
          <mesh material={bannerMaterial(d.color, d.hub)} position={[0.33, 0, 0]} raycast={() => null}>
            <planeGeometry args={[0.64, 0.48]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

export function Districts({ game, properties, motion }: { game: GameState; properties: Record<number, PropertyState>; motion: boolean }) {
  const districts = useMemo(() => ownedDistricts(game, properties), [game, properties]);
  return (
    <>
      {districts.map((d) => (
        <District key={`${d.id}:${d.owner}:${d.hub ?? ""}`} d={d} motion={motion} />
      ))}
    </>
  );
}
