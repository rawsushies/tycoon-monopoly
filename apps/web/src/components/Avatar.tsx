import type { CSSProperties } from "react";

interface AvatarProps {
  color: string;
  size?: number;
  sleepy?: boolean;
  sad?: boolean;
}

/** Tiny CSS chibi face matching the 3D token: cap in the player colour, big eyes, blush. */
export function Avatar({ color, size = 40, sleepy = false, sad = false }: AvatarProps) {
  const style = { "--avatar": color, "--size": `${size}px` } as CSSProperties;
  return (
    <span className={`avatar${sleepy ? " avatar--sleepy" : ""}${sad ? " avatar--sad" : ""}`} style={style} aria-hidden="true">
      <span className="avatar__cap" />
      <span className="avatar__eye avatar__eye--l" />
      <span className="avatar__eye avatar__eye--r" />
      <span className="avatar__blush avatar__blush--l" />
      <span className="avatar__blush avatar__blush--r" />
    </span>
  );
}
