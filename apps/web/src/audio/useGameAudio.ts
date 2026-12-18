import { useEffect } from "react";
import { useGameStore } from "../game/store";
import type { GameState } from "@dd/engine";
import type { BoardView } from "../game/view";
import { cityStatsOf, metropolisTarget } from "../game/city";
import { ownedDistricts } from "../three/districtsModel";
import {
  INCOME_CHIME_GAP_MS,
  audibleAt,
  consumedBeats,
  crossedMilestones,
  cuesForBeat,
  intensityForRound,
  isBigMoment,
  makeGate,
  newDistrictCues,
  newWalk,
  type Cue,
} from "./cues";
import { duckUnderMoment, setMusicIntensity, startMusic, stopMusic } from "./music";
import { playCue, playUi } from "./sfx";
import { getSettings, subscribeSettings } from "./settings";
import { armUnlock, isReady, setLevels } from "./synth";

/** Gap between sounds from beats applied in the same tick (zero-length beats). */
const STAGGER_S = 0.08;
const HOVER_MIN_GAP_MS = 70;

const INTERACTIVE = 'button, [role="button"], [role="switch"], [role="checkbox"], input[type="range"], a[href], summary';

function interactiveTarget(e: Event): HTMLElement | null {
  const t = e.target;
  if (!(t instanceof Element)) return null;
  const el = t.closest<HTMLElement>(INTERACTIVE);
  if (!el || el.dataset.noSound !== undefined) return null;
  if (el instanceof HTMLButtonElement && el.disabled) return null;
  if (el.getAttribute("aria-disabled") === "true") return null;
  return el;
}

/**
 * Subscribes to the game store and plays sound in sync with the *visual* beat (not the raw
 * engine batch): every time `pump()` consumes beats from the queue we play their cues.
 * Also starts the background music on the game screen, and adds delegated UI click/hover sounds.
 * Mount once, near the app root.
 */
export function useGameAudio(): void {
  useEffect(() => {
    const disarm = armUnlock();
    setLevels(getSettings());
    const offSettings = subscribeSettings(() => setLevels(getSettings()));

    // ── game beats ──
    const walk = newWalk();
    const syncMusic = (screen: string, round: number, turnLimit: number) => {
      if (screen === "game") startMusic();
      else stopMusic();
      setMusicIntensity(intensityForRound(round, turnLimit));
    };
    const incomeGate = makeGate(INCOME_CHIME_GAP_MS);
    // City milestones are read off the shown board (not events): districts, hubs, metropolis.
    let districtKeys = new Set<string>();
    let metroProgress = 0;
    const cityMilestones = (game: GameState, view: BoardView, baseline: boolean): Cue[] => {
      if (!game.balance.city) return [];
      const keys = new Set<string>();
      for (const d of ownedDistricts(game, view.properties)) {
        keys.add(`${d.id}:${d.owner}`);
        if (d.hub) keys.add(`${d.id}:${d.owner}:${d.hub}`);
      }
      const target = metropolisTarget(game);
      let progress = 0;
      if (target) {
        const shown: GameState = { ...game, properties: view.properties };
        for (const p of game.players) {
          if (view.bankrupt[p.id] ?? p.bankrupt) continue;
          progress = Math.max(progress, (cityStatsOf(shown, p.id)?.population ?? 0) / target);
        }
      }
      const out: Cue[] = baseline ? [] : [...newDistrictCues(districtKeys, keys)];
      if (!baseline && crossedMilestones(metroProgress, progress).length > 0 && progress < 1) out.push({ name: "metroNear" });
      districtKeys = keys;
      metroProgress = progress;
      return out;
    };
    const s0 = useGameStore.getState();
    syncMusic(s0.screen, s0.game?.round ?? 1, s0.game?.balance.turnLimit ?? 0);

    const offStore = useGameStore.subscribe((s, prev) => {
      if (s.screen !== prev.screen || s.game?.round !== prev.game?.round) {
        syncMusic(s.screen, s.game?.round ?? 1, s.game?.balance.turnLimit ?? 0);
      }
      let extra: Cue[] = [];
      if (s.game && s.view && s.view !== prev.view) {
        const fresh = !prev.game || !prev.view || s.screen !== prev.screen || s.game.round < prev.game.round;
        extra = cityMilestones(s.game, s.view, fresh);
      }
      const beats = consumedBeats(prev, s);
      if (extra.length > 0 && isReady()) {
        extra.forEach((cue, i) => playCue(cue, 0.25 + i * 0.4));
        duckUnderMoment(duckSeconds(s.speed));
      }
      if (beats.length === 0 || !isReady()) {
        if (beats.length > 0) beats.forEach((b) => cuesForBeat(b, walk)); // keep walk state coherent
        return;
      }
      let slot = 0;
      let duck = false;
      for (const beat of beats) {
        for (const cue of cuesForBeat(beat, walk)) {
          if (!audibleAt(cue, s.speed)) continue;
          if (cue.name === "cityIncome" && !incomeGate(performance.now())) continue;
          playCue(cue, slot * (s.speed === "skip" ? STAGGER_S * 3 : STAGGER_S));
          if (isBigMoment(cue)) duck = true;
          slot++;
        }
      }
      if (duck) duckUnderMoment(duckSeconds(s.speed));
    });

    // ── UI sounds (delegated; opt out with data-no-sound) ──
    let lastHover = 0;
    let lastHoverEl: HTMLElement | null = null;
    const onDown = (e: PointerEvent) => {
      const el = interactiveTarget(e);
      if (!el || !isReady()) return;
      const isToggle =
        el.hasAttribute("aria-pressed") || el.getAttribute("role") === "switch" || el.getAttribute("role") === "checkbox";
      if (el instanceof HTMLInputElement && el.type === "range") return;
      if (isToggle) {
        const wasOn = el.getAttribute("aria-pressed") === "true" || el.getAttribute("aria-checked") === "true";
        playUi("toggle", !wasOn);
      } else playUi("click");
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = interactiveTarget(e);
      if (!el || el === lastHoverEl || !isReady()) return;
      lastHoverEl = el;
      const now = performance.now();
      if (now - lastHover < HOVER_MIN_GAP_MS) return;
      lastHover = now;
      playUi("hover");
    };
    const onOut = () => {
      lastHoverEl = null;
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);

    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      offStore();
      offSettings();
      stopMusic();
      disarm();
    };
  }, []);
}

const duckSeconds = (speed: string): number => (speed === "skip" ? 0.8 : 1.6);
