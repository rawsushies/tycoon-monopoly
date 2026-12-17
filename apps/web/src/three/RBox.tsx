import type { ReactNode } from "react";
import type { ThreeElements } from "@react-three/fiber";
import { rbox } from "./geo";

type MeshProps = Omit<ThreeElements["mesh"], "args" | "geometry">;

/** Drop-in for drei's RoundedBox that shares geometry between all boxes of the same size. */
export function RBox({
  args,
  radius = 0.05,
  smoothness = 3,
  children,
  ...props
}: MeshProps & { args: [number, number, number]; radius?: number; smoothness?: number; children?: ReactNode }) {
  return (
    <mesh geometry={rbox(args[0], args[1], args[2], radius, smoothness)} {...props}>
      {children}
    </mesh>
  );
}
