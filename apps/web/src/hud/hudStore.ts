import { create } from "zustand";
import type { PlayerId } from "@dd/engine";
import type { Mood } from "../components/Avatar";
import { emptyStats, type MatchStats } from "./lib/stats";
import type { Threat } from "./lib/threats";

export interface Banner {
  id: number;
  playerId: PlayerId;
  name: string;
  color: string;
  isHuman: boolean;
  /** "turn" = new turn, "doubles" = bonus roll for the same player. */
  variant: "turn" | "doubles";
  tagline: string;
}

export type MomentKind = "takeover" | "landmark" | "threat" | "bankrupt";

export interface Moment {
  id: number;
  kind: MomentKind;
  title: string;
  subtitle: string;
  color: string;
}

export interface Bubble {
  id: number;
  text: string;
  mood: Mood;
}

interface HudState {
  banner: Banner | null;
  moment: Moment | null;
  bubbles: Record<PlayerId, Bubble>;
  /** Luck charges as shown while animations play (falls back to the engine value). */
  luck: Record<PlayerId, number>;
  stats: MatchStats;
  threats: Threat[];

  showBanner: (banner: Omit<Banner, "id">, ms: number) => void;
  showMoment: (moment: Omit<Moment, "id">, ms: number) => void;
  say: (playerId: PlayerId, text: string, mood: Mood, ms?: number) => void;
  setLuck: (playerId: PlayerId, remaining: number) => void;
  clearLuck: () => void;
  setStats: (stats: MatchStats) => void;
  setThreats: (threats: Threat[]) => void;
  reset: () => void;
}

let uid = 1;
let bannerTimer: ReturnType<typeof setTimeout> | null = null;
let momentTimer: ReturnType<typeof setTimeout> | null = null;
const bubbleTimers = new Map<PlayerId, ReturnType<typeof setTimeout>>();

export const useHudStore = create<HudState>()((set, get) => ({
  banner: null,
  moment: null,
  bubbles: {},
  luck: {},
  stats: emptyStats(),
  threats: [],

  showBanner: (banner, ms) => {
    const id = uid++;
    if (bannerTimer) clearTimeout(bannerTimer);
    set({ banner: { ...banner, id } });
    bannerTimer = setTimeout(() => {
      if (get().banner?.id === id) set({ banner: null });
    }, ms);
  },

  showMoment: (moment, ms) => {
    const id = uid++;
    if (momentTimer) clearTimeout(momentTimer);
    set({ moment: { ...moment, id } });
    momentTimer = setTimeout(() => {
      if (get().moment?.id === id) set({ moment: null });
    }, ms);
  },

  say: (playerId, text, mood, ms = 2800) => {
    const id = uid++;
    const old = bubbleTimers.get(playerId);
    if (old) clearTimeout(old);
    set({ bubbles: { ...get().bubbles, [playerId]: { id, text, mood } } });
    bubbleTimers.set(
      playerId,
      setTimeout(() => {
        const current = get().bubbles[playerId];
        if (current?.id !== id) return;
        const next = { ...get().bubbles };
        delete next[playerId];
        set({ bubbles: next });
      }, ms),
    );
  },

  setLuck: (playerId, remaining) => set({ luck: { ...get().luck, [playerId]: remaining } }),
  clearLuck: () => {
    if (Object.keys(get().luck).length > 0) set({ luck: {} });
  },
  setStats: (stats) => set({ stats }),
  setThreats: (threats) => set({ threats }),

  reset: () => {
    if (bannerTimer) clearTimeout(bannerTimer);
    if (momentTimer) clearTimeout(momentTimer);
    for (const t of bubbleTimers.values()) clearTimeout(t);
    bubbleTimers.clear();
    set({ banner: null, moment: null, bubbles: {}, luck: {}, stats: emptyStats(), threats: [] });
  },
}));
