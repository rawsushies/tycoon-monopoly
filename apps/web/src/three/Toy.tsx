/** Soft "plastic toy" material used everywhere for a consistent chibi look. */
export function Toy({ color, emissive, glow = 0 }: { color: string; emissive?: string; glow?: number }) {
  return <meshStandardMaterial color={color} roughness={0.5} metalness={0.02} emissive={emissive ?? "#000000"} emissiveIntensity={glow} />;
}
