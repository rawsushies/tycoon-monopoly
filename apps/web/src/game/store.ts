import { dailyMapId, dailySeed } from "./daily";
import { create } from "zustand";
import type { Action, GameState, RollBias } from "@dd/engine";
import { biasMatches } from "@dd/engine";
import { applyAction, createMatch } from "./engineAdapter";
import { describeEvent, type LogEntry } from "./describe";
import { emitBeatShown, fortuneCardStyle, fxListForEvent, type Fx, type Toast } from "./fx";
import { formatMoney } from "./format";
import { loadSetup, playersFromSetup, resolveSeed, saveSetup, type MatchSetup } from "./setup";
import { recordHistory, type HistoryPoint } from "./history";
import { clearSave, newRecord, parseSave, peekSaveRound, readSaveText, replaySave, writeSave, type SaveRecord } from "./savegame";
import { applyBeat, beatActor, beatDuration, isRepeatBuild, planBeats, viewFromState, type Beat, type BoardView, type Speed } from "./view";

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
  /** Config + actions of the live match, persisted after every action; null for fixtures. */
  record: SaveRecord | null;
  /** Round of the stored match the title screen can continue, or null. */
  savedRound: number | null;
  /** Net worth / population per round, for the game-over chart. */
  history: HistoryPoint[];
  /** Daily City seed (YYYYMMDD) of the live match, or null for a normal match. */
  daily: number | null;

  goTo: (screen: Screen) => void;
  /** `seed` overrides the setup's (blank = random) seed, so a preview on the setup screen matches the match. */
  startMatch: (setup: MatchSetup, seed?: number) => void;
  /** Today's Daily City: date seed, rotating map, three normal bots. */
  startDaily: () => void;
  loadState: (state: GameState) => void;
  dispatch: (action: Action) => boolean;
  setSpeed: (speed: Speed) => void;
  inspect: (tile: number | null) => void;
  toggleLog: (open?: boolean) => void;
  dismissToast: (id: number) => void;
  /** Rebuilds the stored match by replaying its actions; false (and a toast) when it can't. */
  resumeMatch: () => boolean;
  /** Title screen: drops a save that can no longer be loaded, with a toast. */
  checkSave: () => void;
}

let uid = 1;
/** Bias announced by the latest `luckUsed` event, awaiting its `diceRolled` beat. */
const pendingLuck = new Map<string, string>();
/** Whether the dice landed on the luck bias (engine rule; display only). */
function luckHit(total: number, bias: string): boolean {
  return biasMatches(total, bias as RollBias);
}
const LUCK_NAME: Record<string, string> = { odd: "Odd roll", even: "Even roll", low: "Low roll", high: "High roll" };
/** Bumped on every new match so stale timers from an old match do nothing. */
let generation = 0;
let beatTimer: ReturnType<typeof setTimeout> | null = null;
/** The beat shown last, to shorten repeated build steps. */
let lastBeat: Beat | null = null;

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
    if (event.type === "cityIncome" && get().speed !== "skip" && (event.parcels.length > 0 || (event.grant ?? 0) > 0)) {
      const player = state.players.find((p) => p.id === event.playerId);
      if (player && !player.isBot) {
        const grant = event.grant ?? 0;
        const onlyGrant = event.parcels.length === 0;
        const toast: Toast = {
          id: uid++,
          title: onlyGrant
            ? `Council grant +${formatMoney(grant)}`
            : event.net >= 0
              ? `City income +${formatMoney(event.net)}`
              : `City upkeep −${formatMoney(-event.net)}`,
          text: onlyGrant
            ? "The council helps the smallest city catch up"
            : `Earned ${formatMoney(event.gross)} · upkeep ${formatMoney(event.upkeep)} · ${event.population} residents${grant > 0 ? ` · grant +${formatMoney(grant)}` : ""}`,
          tone: event.net + grant >= 0 ? "money" : "alert",
        };
        patch.toasts = [...(patch.toasts ?? get().toasts), toast].slice(-3);
        const gen = generation;
        setTimeout(() => gen === generation && get().dismissToast(toast.id), 2600);
      }
    }
    if (event.type === "luckUsed") pendingLuck.set(event.playerId, event.bias);
    if (event.type === "diceRolled" && pendingLuck.has(event.playerId)) {
      const bias = pendingLuck.get(event.playerId)!;
      pendingLuck.delete(event.playerId);
      const total = event.dice[0] + event.dice[1];
      const hit = luckHit(total, bias);
      const who = state.players.find((p) => p.id === event.playerId);
      const subject = who?.isBot ? `${who.name}'s luck` : "Luck";
      const toast: Toast = {
        id: uid++,
        title: hit ? `${subject} paid off — ${LUCK_NAME[bias] ?? bias}!` : `${subject} nudged the odds, but the dice said ${total}`,
        text: hit ? `Steered ${bias}: rolled ${total}` : `Steered ${bias} and missed: rolled ${total}`,
        tone: hit ? "money" : "alert",
      };
      patch.toasts = [...(patch.toasts ?? get().toasts), toast].slice(-3);
      const gen = generation;
      setTimeout(() => gen === generation && get().dismissToast(toast.id), 2600);
    }
    if (event.type === "fortuneDrawn" && get().speed !== "skip") {
      const drawer = state.players.find((p) => p.id === event.playerId);
      const style = fortuneCardStyle(event.card.effect);
      const toast: Toast = {
        id: uid++,
        title: event.card.title,
        text: event.card.text,
        tone: "fortune",
        art: style.art,
        by: event.playerId,
        kicker: drawer && drawer.isBot ? `${style.kicker} · ${drawer.name}` : style.kicker,
      };
      patch.toasts = [...get().toasts, toast].slice(-3);
      const gen = generation;
      setTimeout(() => gen === generation && get().dismissToast(toast.id), 3200);
    }
    // The card's money lands right after it is drawn: show the actual amount on the card.
    if (event.type === "cashChanged" && event.reason === "fortune" && get().speed !== "skip") {
      const toasts = patch.toasts ?? get().toasts;
      const last = toasts[toasts.length - 1];
      if (last?.tone === "fortune" && !last.outcome && last.by === event.playerId) {
        const who = state.players.find((p) => p.id === event.playerId);
        const amount = event.delta >= 0 ? `+${formatMoney(event.delta)}` : `−${formatMoney(-event.delta)}`;
        const outcome = event.delta === 0 ? "Nothing to collect this time" : who && !who.isBot ? `${amount} for you` : `${amount} for ${who?.name ?? "them"}`;
        patch.toasts = [...toasts.slice(0, -1), { ...last, outcome }];
      }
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
      const actor = beatActor(beat);
      const speed = get().speed;
      const pace = { bot: speed === "1x" && !!actor && !!game.players.find((p) => p.id === actor)?.isBot, repeat: isRepeatBuild(beat, lastBeat) };
      lastBeat = beat;
      const ms = beatDuration(beat, speed, get().reducedMotion, pace);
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

  const showToast = (toast: Omit<Toast, "id">, ms: number) => {
    const t: Toast = { id: uid++, ...toast };
    set({ toasts: [...get().toasts, t].slice(-3) });
    setTimeout(() => get().dismissToast(t.id), ms);
  };

  const discardSave = () => {
    clearSave();
    set({ savedRound: null });
    showToast({ title: "Saved match discarded", text: "It was made with different rules or got damaged", tone: "alert" }, 4000);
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
    record: null,
    savedRound: peekSaveRound(),
    history: [],
    daily: null,

    goTo: (screen) => set({ screen }),

    startMatch: (setup, seed) => {
      saveSetup(setup);
      const matchSeed = setup.seed.trim() ? resolveSeed(setup.seed) : (seed ?? resolveSeed(setup.seed));
      const game = createMatch(matchSeed, playersFromSetup(setup, matchSeed), setup.mapId);
      get().loadState(game);
      const record = newRecord(game, game.map.id);
      writeSave(record, game);
      set({ setup, record, savedRound: game.round, history: recordHistory([], game), log: [{ id: uid++, text: "Let the dice roll! Good luck, tycoons.", color: "#8a7fb0", round: 1 }] });
    },

    startDaily: () => {
      const seed = dailySeed();
      const prev = get().setup;
      const setup: MatchSetup = { playerName: prev.playerName, bots: ["normal", "normal", "normal"], seed: String(seed), mapId: dailyMapId(seed), noPerks: true };
      get().startMatch(setup);
      saveSetup(prev);
      set({ setup: prev, daily: seed });
    },

    loadState: (game) => {
      resetRuntime();
      set({
        daily: null,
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
        record: null,
        history: recordHistory([], game),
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
      const record = get().record;
      let savedRound = get().savedRound;
      if (record) {
        record.actions.push(action);
        if (result.state.phase.type === "gameOver") {
          clearSave();
          savedRound = null;
        } else {
          writeSave(record, result.state);
          savedRound = result.state.round;
        }
      }
      set({
        game: result.state,
        savedRound,
        history: recordHistory(get().history, result.state),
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

    resumeMatch: () => {
      const parsed = parseSave(readSaveText());
      if (!parsed) {
        set({ savedRound: null });
        return false;
      }
      let history: HistoryPoint[] = [];
      const result = parsed.ok ? replaySave(parsed.save, (state) => (history = recordHistory(history, state))) : parsed;
      if (!result.ok) {
        discardSave();
        return false;
      }
      // Jump straight to the final state: no beats, no animations.
      get().loadState(result.state);
      set({
        record: result.record,
        savedRound: result.state.round,
        history,
        log: [{ id: uid++, text: `Welcome back! Round ${result.state.round} continues.`, color: "#8a7fb0", round: result.state.round }],
      });
      return true;
    },

    checkSave: () => {
      const parsed = parseSave(readSaveText());
      if (parsed && !parsed.ok) discardSave();
    },
  };
});

/** True when no animation is pending: the UI may accept the next input. */
export const selectIdle = (s: Pick<GameStore, "beats" | "playing">): boolean => s.beats.length === 0 && !s.playing;
