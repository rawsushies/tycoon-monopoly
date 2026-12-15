import { TOON_RAMP } from "./toon";

/** Soft cel-shaded "plastic toy" material used everywhere for a consistent chibi look. */
export function Toy({ color, emissive, glow = 0 }: { color: string; emissive?: string; glow?: number }) {
  return <meshToonMaterial color={color} gradientMap={TOON_RAMP} emissive={emissive ?? "#000000"} emissiveIntensity={glow} />;
}
