/** Shared candy palette for the 3D scene. */
export const PALETTE = {
  tile: "#fffaf0",
  tileSide: "#f3e3cf",
  grass: "#bdf0c8",
  grassDark: "#9fe3b0",
  sand: "#ffe6b8",
  sandDark: "#f6cf92",
  water: "#9fe2f2",
  ink: "#4a3b6b",
  inkSoft: "#8a7fb0",
  gold: "#ffcc3d",
  goldDeep: "#f5a623",
  wall: "#fff6ea",
  window: "#8fd3ff",
  pink: "#ff8fb1",
  skin: "#ffe5d0",
  cheek: "#ff9db8",
  white: "#ffffff",
} as const;

export const FONT_STACK = `"ui-rounded", "SF Pro Rounded", "Nunito", "Varela Round", "Quicksand", system-ui, sans-serif`;

/** Mix a hex colour towards white by `amount` (0..1). */
export function tint(hex: string, amount: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `#${((1 << 24) | (mix(r) << 16) | (mix(g) << 8) | mix(b)).toString(16).slice(1)}`;
}

/** Darken a hex colour by `amount` (0..1). */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const f = (c: number) => Math.round(c * (1 - amount));
  return `#${((1 << 24) | (f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1)}`;
}
