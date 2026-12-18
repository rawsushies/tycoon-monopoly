import { create } from "zustand";
import type { Action, GameState } from "@dd/engine";
import { applyAction, createMatch } from "./engineAdapter";
import { describeEvent, type LogEntry } from "./describe";
import { emitBeatShown, fxListForEvent, type Fx, type Toast } from "./fx";
import { formatMoney } from "./format";
import { loadSetup, playersFromSetup, resolveSeed, saveSetup, type MatchSetup } from "./setup";
import { applyBeat, beatDuration, planBeats, viewFromState, type Beat, type BoardView, type Speed } from "./view";

export type Screen = "title" | "setup" | "game";

interface GameStore {
  screen: Screen;
  setup: MatchSetup;
  /** Authoritative engine state. Updated immediately on every action. */
  game: GameState | null;
  /** What the board currently shows; trails `game` while beats play. */
  view: BoardView | null;
  beats: Beat[];
  /** A beat with a duration is on screen right now. */
  playing: boolean;
  log: LogEntry[];
  fx: Fx[];
  toasts: Toast[];
  speed: Speed;
  reducedMotion: boolean;
  inspectTile: number | null;
  logOpen: boolean;
  lastError: string | null;

  goTo: (screen: Screen) => void;
  startMatch: (setup: MatchSetup) => void;
  loadState: (state: GameState) => void;
  dispatch: (action: Action) => boolean;
  setSpeed: (speed: Speed) => void;
  inspect: (tile: number | null) => void;
  toggleLog: (open?: boolean) => void;
  dismissToast: (id: number) => void;
}

let uid = 1;
/** Bumped on every new match so stale timers from an old match do nothing. */
let generation = 0;
let beatTimer: ReturnType<typeof setTimeout> | null = null;

const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;

export const useGameStore = create<GameStore>()((set, get) => {
  const islandTile = (state: GameState): number | null => {
    const i = state.map.tiles.findIndex((t) => t.kind === "island");
    return i >= 0 ? i : null;
  };

  /** Side effects of showing a beat: log line, board fx, toasts. */
  const present = (beat: Beat, state: GameState, view: BoardView) => {
    if (beat.kind !== "event") return;
    const event = beat.event;
    emitBeatShown(event, view);
    const text = describeEvent(event, state);
    const actor = "playerId" in event ? event.playerId : event.type === "tollPaid" ? event.from : null;
    const color = state.players.find((p) => p.id === actor)?.color ?? "#8a7fb0";
    const patch: Partial<GameStore> = {};
    if (text) patch.log = [...get().log, { id: uid++, text, color, round: state.round }].slice(-120);
    const reqs = get().speed === "skip" && event.type === "cityIncome" ? [] : fxListForEvent(event, formatMoney);
    if (reqs.length > 0) {
      const now = performance.now();
      const added: Fx[] = [];
      for (const req of reqs) {
        const tile = req.tile === "player" ? (req.playerId ? view.positions[req.playerId] : undefined) : req.tile;
        if (tile === undefined) continue;
        added.push({ id: uid++, kind: req.kind, tile, color, born: now, label: req.label, zone: req.zone, delay: req.delay });
      }
      if (added.length > 0) patch.fx = [...get().fx.filter((f) => now - f.born < 2500 + (f.delay ?? 0)), ...added];
    }
    if (event.type === "cityIncome" && get().speed !== "skip" && event.parcels.length > 0) {
      const player = state.players.find((p) => p.id === event.playerId);
      if (player && !player.isBot) {
        const toast: Toast = {
          id: uid++,
          title: event.net >= 0 ? `City income +${formatMoney(event.net)}` : `City upkeep −${formatMoney(-event.net)}`,
          text: `Earned ${formatMoney(event.gross)} · upkeep ${formatMoney(event.upkeep)} · ${event.population} residents`,
          tone: event.net >= 0 ? "money" : "alert",
        };
        patch.toasts = [...(patch.toasts ?? get().toasts), toast].slice(-3);
        const gen = generation;
        setTimeout(() => gen === generation && get().dismissToast(toast.id), 2600);
      }
    }
    if (event.type === "fortuneDrawn" && get().speed !== "skip") {
      const toast: Toast = { id: uid++, title: event.card.title, text: event.card.text, tone: "fortune" };
      patch.toasts = [...get().toasts, toast].slice(-3);
      const gen = generation;
      setTimeout(() => gen === generation && get().dismissToast(toast.id), 2800);
    }
    set(patch);
  };

  /** Plays queued beats: zero-length beats apply instantly, others hold the queue. */
  const pump = () => {
    const { game, playing } = get();
    if (!game || playing) return;
    let view = get().view ?? viewFromState(game);
    const beats = [...get().beats];
    const island = islandTile(game);
    while (beats.length > 0) {
      const beat = beats.shift()!;
      view = applyBeat(view, beat, island);
      present(beat, game, view);
      const ms = beatDuration(beat, get().speed, get().reducedMotion);
      if (ms > 0) {
        set({ view, beats, playing: true });
        const gen = generation;
        beatTimer = setTimeout(() => {
          if (gen !== generation) return;
          set({ playing: false });
          pump();
        }, ms);
        return;
      }
    }
    // Drained: snap to the truth so the view can never drift from the engine.
    set({ view: { ...viewFromState(game, view), dice: view.dice }, beats: [], playing: false });
  };

  const resetRuntime = () => {
    generation++;
    if (beatTimer) clearTimeout(beatTimer);
    beatTimer = null;
  };

  return {
    screen: "title",
    setup: loadSetup(),
    game: null,
    view: null,
    beats: [],
    playing: false,
    log: [],
    fx: [],
    toasts: [],
    speed: "1x",
    reducedMotion: prefersReducedMotion(),
    inspectTile: null,
    logOpen: false,
    lastError: null,

    goTo: (screen) => set({ screen }),

    startMatch: (setup) => {
      saveSetup(setup);
      const game = createMatch(resolveSeed(setup.seed), playersFromSetup(setup));
      get().loadState(game);
      set({ setup, log: [{ id: uid++, text: "Let the dice roll! Good luck, tycoons.", color: "#8a7fb0", round: 1 }] });
    },

    loadState: (game) => {
      resetRuntime();
      set({
        screen: "game",
        game,
        view: viewFromState(game),
        beats: [],
        playing: false,
        log: [],
        fx: [],
        toasts: [],
        inspectTile: null,
        lastError: null,
      });
    },

    dispatch: (action) => {
      const { game } = get();
      if (!game) return false;
      const result = applyAction(game, action);
      if (!result.ok) {
        set({ lastError: result.error });
        console.warn("[dice-dynasty] rejected action", action, result.error);
        return false;
      }
      set({
        game: result.state,
        beats: [...get().beats, ...planBeats(result.events, result.state.map.tiles.length)],
        lastError: null,
        inspectTile: null,
      });
      pump();
      return true;
    },

    setSpeed: (speed) => {
      set({ speed });
      if (speed === "skip" && get().playing) {
        // Cut the current beat short and flush the rest.
        if (beatTimer) clearTimeout(beatTimer);
        set({ playing: false });
        pump();
      }
    },

    inspect: (tile) => set({ inspectTile: tile }),
    toggleLog: (open) => set({ logOpen: open ?? !get().logOpen }),
    dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  };
});

/** True when no animation is pending: the UI may accept the next input. */
export const selectIdle = (s: Pick<GameStore, "beats" | "playing">): boolean => s.beats.length === 0 && !s.playing;
