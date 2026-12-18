import type { Mood, Trait } from "../../components/Avatar";

export type QuipKind =
  | "buy"
  | "gloat"
  | "ouch"
  | "takeoverWin"
  | "takeoverLose"
  | "landmark"
  | "rivalLandmark"
  | "bust"
  | "bustWitness"
  | "win"
  | "lose"
  | "luck"
  | "island"
  | "threat";

export interface Personality {
  id: Trait;
  /** One-line description shown as a tooltip. */
  title: string;
  quips: Record<QuipKind, string[]>;
}

export const QUIP_MOOD: Record<QuipKind, Mood> = {
  buy: "happy",
  gloat: "smug",
  ouch: "worried",
  takeoverWin: "cheer",
  takeoverLose: "shocked",
  landmark: "cheer",
  rivalLandmark: "worried",
  bust: "sad",
  bustWitness: "smug",
  win: "cheer",
  lose: "sad",
  luck: "smug",
  island: "sleepy",
  threat: "shocked",
};

/** Original lines, short enough to fit a small bubble. Each personality has 2+ variants per moment. */
const SUNNY: Personality = {
  id: "sunny",
  title: "Sunny optimist",
  quips: {
    buy: ["Mine, mine, mine!", "Ooh, cosy corner!", "Adding to the collection!"],
    gloat: ["Yay, tolls!", "Thanks for visiting!", "Cha-ching, friend!"],
    ouch: ["Ouchie!", "My wallet went poof...", "Worth it. Probably."],
    takeoverWin: ["Mine now! Sorry!", "Surprise purchase!", "Swapped owners!"],
    takeoverLose: ["Hey, I loved that one!", "Rude! Politely rude!", "Noooo, my lot!"],
    landmark: ["Look how tall!", "A real landmark!", "Ta-daaa!"],
    rivalLandmark: ["Wow, so shiny...", "Ooh, fancy tower."],
    bust: ["I'm out of coins...", "Good game, everyone!"],
    bustWitness: ["Aww, bye bye!", "Tough break!"],
    win: ["We did it!", "Best day ever!"],
    lose: ["Congrats, champ!", "Next time!"],
    luck: ["Lucky clover time!", "Steering gently..."],
    island: ["Nap time!", "Island vacation!"],
    threat: ["Whoa, careful there!", "That's a lot of lots!"],
  },
};

const SHARP: Personality = {
  id: "sharp",
  title: "Calm number cruncher",
  quips: {
    buy: ["Good return on that.", "Acquired. Efficient.", "Adding it to the ledger."],
    gloat: ["As projected.", "Right on schedule.", "Rent is due. Thank you."],
    ouch: ["An acceptable loss.", "I'll recoup that.", "Noted. Costly."],
    takeoverWin: ["Hostile? Just business.", "Price was fair.", "Consider it consolidated."],
    takeoverLose: ["That was unplanned.", "Bold. I'll remember.", "Recalculating..."],
    landmark: ["Premium asset online.", "Landmark secured.", "Yield improves."],
    rivalLandmark: ["Impressive capital.", "Their toll just went up."],
    bust: ["Insolvent. Well played.", "The numbers won."],
    bustWitness: ["One fewer competitor.", "Market consolidates."],
    win: ["Quarterly target met.", "Efficient win."],
    lose: ["Congratulations. Audit later.", "Margins were thin."],
    luck: ["Applying a nudge.", "Odds, adjusted."],
    island: ["Scheduled downtime.", "Idle capital..."],
    threat: ["Watch that district.", "Concentration risk."],
  },
};

const SLY: Personality = {
  id: "sly",
  title: "Cheeky schemer",
  quips: {
    buy: ["Heh, that's mine.", "Nobody saw that.", "Shopping spree!"],
    gloat: ["Pay up, pal!", "Mwahaha, tolls!", "Love it when you drop by."],
    ouch: ["You got me. This time.", "Ack! Robbery!", "I'll get you back..."],
    takeoverWin: ["MINE! Finders keepers!", "Snatched it!", "Too slow, friend!"],
    takeoverLose: ["Thief! Magnificent thief!", "You'll pay for that!", "How dare you!"],
    landmark: ["Bow before my tower!", "Behold, my empire!", "Fancy, right?"],
    rivalLandmark: ["Hmph, show-off.", "Looks breakable..."],
    bust: ["Tragic. Simply tragic.", "I was robbed!"],
    bustWitness: ["Bye-bye, loser!", "Another one bites it!"],
    win: ["Everything is mine!", "Told you so!"],
    lose: ["Rematch. Now.", "Lucky dice, that's all."],
    luck: ["A little thumb on the dice.", "Shh, don't tell."],
    island: ["Plotting from here.", "Naps are strategy."],
    threat: ["Somebody's scheming...", "Stop them! Not me. Them."],
  },
};

const PERSONALITIES: Personality[] = [SUNNY, SHARP, SLY];

/** Bots keep the same character every match: seat names map to a personality, others rotate. */
export function personalityFor(name: string, botIndex: number): Personality {
  const key = name.trim().toLowerCase();
  if (key === "mochi") return SUNNY;
  if (key === "bento") return SHARP;
  if (key === "pudding") return SLY;
  return PERSONALITIES[Math.abs(botIndex) % PERSONALITIES.length] ?? SUNNY;
}

/** Cycles through the variants so the same bot does not repeat itself back to back. */
export function pickQuip(personality: Personality, kind: QuipKind, counter: number): string {
  const lines = personality.quips[kind];
  return lines[Math.abs(counter) % lines.length] ?? "";
}

export type QuipPriority = "low" | "normal" | "high";

export interface LimiterConfig {
  /** Minimum ms between any two bubbles (high priority ignores this). */
  globalGapMs: number;
  /** Minimum ms between bubbles from the same player. */
  playerGapMs: number;
  /** Minimum ms between two bubbles of the same kind (low priority only). */
  kindGapMs: number;
}

export const DEFAULT_LIMITS: LimiterConfig = { globalGapMs: 2400, playerGapMs: 7000, kindGapMs: 12000 };

/**
 * Keeps the table chatty but not spammy: big moments always get through, everyday moments
 * are spaced out globally, per player and (for low priority) per kind.
 */
export class QuipLimiter {
  private lastAny = -Infinity;
  private readonly lastByPlayer = new Map<string, number>();
  private readonly lastByKind = new Map<string, number>();

  constructor(private readonly config: LimiterConfig = DEFAULT_LIMITS) {}

  /** Returns true (and records the quip) if this bubble may be shown now. */
  allow(now: number, playerId: string, kind: QuipKind | `voice:${string}`, priority: QuipPriority): boolean {
    const c = this.config;
    const sinceAny = now - this.lastAny;
    const sincePlayer = now - (this.lastByPlayer.get(playerId) ?? -Infinity);
    const sinceKind = now - (this.lastByKind.get(kind) ?? -Infinity);
    let ok: boolean;
    if (priority === "high") ok = sincePlayer >= 600;
    else if (priority === "normal") ok = sinceAny >= c.globalGapMs && sincePlayer >= c.playerGapMs / 2;
    else ok = sinceAny >= c.globalGapMs && sincePlayer >= c.playerGapMs && sinceKind >= c.kindGapMs;
    if (!ok) return false;
    this.lastAny = now;
    this.lastByPlayer.set(playerId, now);
    this.lastByKind.set(kind, now);
    return true;
  }

  reset(): void {
    this.lastAny = -Infinity;
    this.lastByPlayer.clear();
    this.lastByKind.clear();
  }
}
