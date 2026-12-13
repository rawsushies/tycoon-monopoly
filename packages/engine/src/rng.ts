/** mulberry32 — tiny, fast, seedable. State is a uint32 stored in GameState.rng. */
export function nextRandom(rngState: number): { value: number; rng: number } {
  const rng = (rngState + 0x6d2b79f5) >>> 0;
  let t = rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, rng };
}

/** Integer in [min, max] inclusive. */
export function nextInt(rngState: number, min: number, max: number): { value: number; rng: number } {
  const r = nextRandom(rngState);
  return { value: min + Math.floor(r.value * (max - min + 1)), rng: r.rng };
}

export function seedToRng(seed: number): number {
  return seed >>> 0;
}
