import { useEffect, useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import { CanvasTexture, SRGBColorSpace } from "three";
import { CELL } from "../game/boardLayout";
import { Ambient } from "./Ambient";
import { PALETTE } from "./palette";
import { Park } from "./Park";
import { Sea } from "./Sea";
import { makeLogoTexture } from "./tileTexture";
import { Toy } from "./Toy";

/** Freshly-mown lawn: soft diagonal stripes in two greens with a few darker speckles. */
function makeLawnTexture(): CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#b2eabf";
    // Diagonal mowing stripes (drawn rotated so the lawn plane itself stays square).
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(Math.PI / 4);
    const w = size / 7;
    for (let i = -6; i <= 6; i += 2) ctx.fillRect(i * w, -size, w, size * 2);
    ctx.restore();
    ctx.fillStyle = "rgba(120, 200, 140, 0.18)";
    for (let i = 0; i < 40; i++) {
      const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * size;
      const y = (Math.sin(i * 47.3 + 1) * 0.5 + 0.5) * size;
      ctx.beginPath();
      ctx.ellipse(x, y, 2.2, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** The island: sea, sandy slab, the park with its road and fountain, and the life around it. */
export function Scenery({ sideLength, dusk }: { sideLength: number; dusk: number }) {
  const span = sideLength * CELL;
  const inner = span - CELL * 1.1;
  const logo = useMemo(() => makeLogoTexture(), []);
  const lawn = useMemo(() => makeLawnTexture(), []);
  useEffect(
    () => () => {
      logo.dispose();
      lawn.dispose();
    },
    [logo, lawn],
  );
  return (
    <group>
      <Sea half={(span + 2.6) / 2} />
      <mesh position={[0, 0.1, -inner * 0.24]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[inner * 0.62, inner * 0.62 * 0.375]} />
        <meshBasicMaterial map={logo} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      {/* Sandy island slab */}
      <RoundedBox args={[span + 2.2, 0.5, span + 2.2]} radius={0.22} smoothness={4} position={[0, -0.26, 0]} receiveShadow>
        <Toy color={PALETTE.sand} />
      </RoundedBox>
      <RoundedBox args={[span + 2.6, 0.3, span + 2.6]} radius={0.12} smoothness={4} position={[0, -0.55, 0]}>
        <Toy color={PALETTE.sandDark} />
      </RoundedBox>
      {/* Grassy park in the middle */}
      <RoundedBox args={[inner, 0.12, inner]} radius={0.06} position={[0, 0.03, 0]} receiveShadow>
        <Toy color={PALETTE.grassDark} />
      </RoundedBox>
      <mesh position={[0, 0.0905, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={() => null}>
        <planeGeometry args={[inner - 0.08, inner - 0.08]} />
        <meshToonMaterial map={lawn} />
      </mesh>
      <Park inner={inner} dusk={dusk} />
      <Ambient />
    </group>
  );
}
