import type { GameEvent } from "@dd/engine";
import type { Beat, Speed } from "../game/view";

/** Pure, Web-Audio-free description of "what sound to play". */
export type CueName =
  | "dice"
  | "hop"
  | "coinGain"
  | "coinPay"
  | "buy"
  | "build"
  | "takeover"
  | "fortune"
  | "snore"
  | "jet"
  | "gala"
  | "luck"
  | "bankrupt"
  | "victory"
  | "release";

export interface Cue {
  name: CueName;
  /** Money amount for coin cues. */
  amount?: number;
  /** Building level for `build`. */
  level?: number;
  /** Index of this hop along the current walk (0-based). */
  step?: number;
  doubles?: boolean;
}

/** Pentatonic offsets (semitones) so a walk climbs like a little xylophone run. */
const PENTA = [0, 2, 4, 7, 9] as const;

/** Frequency multiplier for the nth hop of a walk (rises, wraps up an octave every 5 hops, capped). */
export function hopPitch(step: number): number {
  const s = Math.max(0, Math.floor(step));
  const octave = Math.min(2, Math.floor(s / PENTA.length));
  const semis = (PENTA[s % PENTA.length] ?? 0) + 12 * octave;
  return Math.pow(2, semis / 12);
}

/** Number of coins in the trickle for a money amount (2..10, log-scaled). */
export function coinCount(amount: number): number {
  const a = Math.max(1, Math.abs(amount));
  return Math.min(10, Math.max(2, Math.round((Math.log10(a) - 3) * 2) + 2));
}

/** Map an engine event to cues. */
export function cuesForEvent(e: GameEvent): Cue[] {
  switch (e.type) {
    case "diceRolled":
      return [{ name: "dice", doubles: e.doubles }];
    case "salaryPaid":
    case "propertySold":
      return [{ name: "coinGain", amount: e.amount }];
    case "propertyBought":
      return [{ name: "buy" }];
    case "built":
      return [{ name: "build", level: e.level }];
    case "rezoned":
      return [{ name: "build", level: 1 }];
    case "tollPaid":
    case "taxPaid":
      return [{ name: "coinPay", amount: e.amount }];
    case "takenOver":
      return [{ name: "takeover" }];
    case "fortuneDrawn":
      return [{ name: "fortune" }];
    case "cashChanged":
      if (e.delta === 0) return [];
      return [{ name: e.delta > 0 ? "coinGain" : "coinPay", amount: e.delta }];
    case "sentToIsland":
      return [{ name: "snore" }];
    case "leftIsland":
      return [{ name: "release" }];
    case "galaMoved":
      return [{ name: "gala" }];
    case "luckUsed":
      return [{ name: "luck" }];
    case "cityIncome":
      if (e.parcels.length === 0 || e.net === 0) return [];
      return [{ name: e.net > 0 ? "coinGain" : "coinPay", amount: e.net }];
    case "playerBankrupt":
      return [{ name: "bankrupt" }];
    case "gameOver":
      return [{ name: "victory" }];
    default:
      return [];
  }
}

/** Per-walk state the mapper threads through consecutive beats. */
export interface WalkState {
  step: number;
  playerId: string | null;
}
export const newWalk = (): WalkState => ({ step: 0, playerId: null });

/** Map one visual beat to cues, advancing the walk counter for hop pitch. */
export function cuesForBeat(beat: Beat, walk: WalkState): Cue[] {
  if (beat.kind === "hop") {
    if (beat.teleport) {
      walk.step = 0;
      walk.playerId = null;
      return [{ name: "jet" }];
    }
    if (walk.playerId !== beat.playerId) walk.step = 0;
    walk.playerId = beat.playerId;
    return [{ name: "hop", step: walk.step++ }];
  }
  walk.step = 0;
  walk.playerId = null;
  return cuesForEvent(beat.event);
}

/** Big moments: still audible at 'skip' speed, and they duck the music. */
export function isBigMoment(cue: Cue): boolean {
  switch (cue.name) {
    case "takeover":
    case "bankrupt":
    case "victory":
    case "gala":
    case "fortune":
    case "snore":
      return true;
    case "build":
      return (cue.level ?? 0) >= 4;
    default:
      return false;
  }
}

/** Whether a cue plays at the given playback speed. */
export function audibleAt(cue: Cue, speed: Speed): boolean {
  return speed !== "skip" || isBigMoment(cue);
}

/**
 * Which beats did the store just consume (start playing)? The store keeps a queue `beats`;
 * `pump()` removes from the front as beats are applied. A new match replaces `game` and resets
 * the queue, which is not consumption.
 */
export function consumedBeats(
  prev: { game: unknown; beats: readonly Beat[] },
  cur: { game: unknown; beats: readonly Beat[] },
): Beat[] {
  if (prev.game !== cur.game) return [];
  const n = prev.beats.length - cur.beats.length;
  if (n <= 0) return [];
  if (cur.beats.length > 0 && prev.beats[n] !== cur.beats[0]) return [];
  return prev.beats.slice(0, n);
}

/** Late rounds -> more musical intensity (0..1). */
export function intensityForRound(round: number, turnLimit: number): number {
  const limit = turnLimit > 0 ? turnLimit : 20;
  const x = (round / limit - 0.3) / 0.6;
  return Math.min(1, Math.max(0, x));
}
