/**
 * @dd/bots — AI players for Dice Dynasty.
 *
 * `chooseAction(state, legal)` always returns one of `legal` (the caller passes
 * `getLegalActions(state)`). It is pure apart from the optional `rng`; without one, a
 * deterministic generator derived from `state.rng` is used, so replays stay reproducible.
 */
import type { Action, BotLevel, GameState } from "@dd/engine";
import { decide, makeCtx } from "./policy";

export interface ChooseOptions {
  level?: BotLevel;
  /** Uniform [0,1) source. Defaults to a generator seeded from `state.rng`. */
  rng?: () => number;
}

/** mulberry32, local copy so the bots don't need the engine at runtime. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sameAction(a: Action, b: Action): boolean {
  const ka = Object.keys(a) as (keyof Action)[];
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k as keyof Action]);
}

export function chooseAction(state: GameState, legal: Action[], opts: ChooseOptions = {}): Action {
  if (legal.length === 0) throw new Error("@dd/bots: chooseAction called with no legal actions");
  if (legal.length === 1) return legal[0]!;
  const level = opts.level ?? state.players[state.current]?.botLevel ?? "normal";
  const rng = opts.rng ?? makeRng(state.rng ^ 0x9e3779b9);
  const picked = decide(makeCtx(state, level, rng), legal);
  if (picked) {
    if (legal.includes(picked)) return picked;
    const match = legal.find((a) => sameAction(a, picked));
    if (match) return match;
  }
  // Safe fallback: prefer anything but bankruptcy.
  return legal.find((a) => a.type !== "declareBankruptcy") ?? legal[0]!;
}

/** Thinking delay the UI should wait before applying a bot move. */
export function botDelayMs(level: BotLevel): number {
  switch (level) {
    case "easy":
      return 500;
    case "normal":
      return 700;
    case "hard":
      return 900;
  }
}

export type { Ctx } from "./policy";
export { botPerkFor, personalityForSeat, personalityOf, PERSONALITIES, PERSONALITY_PERK, type Personality } from "./city";
export * as analysis from "./analysis";
