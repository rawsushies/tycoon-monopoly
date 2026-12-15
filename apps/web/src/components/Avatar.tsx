import type { CSSProperties } from "react";

/** Face expressions, all drawn with CSS shapes. */
export type Mood = "happy" | "cheer" | "smug" | "worried" | "shocked" | "sleepy" | "sad";
/** Bot character flavour: small permanent tells (glasses, raised brow, sparkle). */
export type Trait = "sunny" | "sharp" | "sly";

interface AvatarProps {
  color: string;
  size?: number;
  sleepy?: boolean;
  sad?: boolean;
  mood?: Mood;
  trait?: Trait;
}

/** Tiny CSS chibi face matching the 3D token: cap in the player colour, big eyes, blush. */
export function Avatar({ color, size = 40, sleepy = false, sad = false, mood, trait }: AvatarProps) {
  const style = { "--avatar": color, "--size": `${size}px` } as CSSProperties;
  const face: Mood = mood ?? (sad ? "sad" : sleepy ? "sleepy" : "happy");
  const classes = ["avatar", `avatar--${face}`, trait ? `avatar--trait-${trait}` : ""];
  // Legacy class names stay so existing styles / selectors keep working.
  if (face === "sleepy") classes.push("avatar--sleepy");
  if (face === "sad") classes.push("avatar--sad");
  return (
    <span className={classes.filter(Boolean).join(" ")} style={style} aria-hidden="true">
      <span className="avatar__cap" />
      <span className="avatar__brow avatar__brow--l" />
      <span className="avatar__brow avatar__brow--r" />
      <span className="avatar__eye avatar__eye--l" />
      <span className="avatar__eye avatar__eye--r" />
      {trait === "sharp" && <span className="avatar__glasses" />}
      <span className="avatar__blush avatar__blush--l" />
      <span className="avatar__blush avatar__blush--r" />
      <span className="avatar__mouth" />
    </span>
  );
}
