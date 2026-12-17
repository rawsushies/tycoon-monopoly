import { audioNow, duckMusic, isUnlocked, midiToHz, noise, onUnlock, tone } from "./synth";

/**
 * Gentle procedural toy-piano tune. 8th-note grid, 8 steps per bar, 4-bar phrases over one of
 * a few I-vi-IV-V style progressions in C. Scheduled with Web Audio lookahead.
 */

export const STEPS_PER_BAR = 8;
export const LOOKAHEAD_S = 0.3;
export const TICK_MS = 70;

/** Small deterministic PRNG (mulberry32) so tunes are testable. */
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

export interface Chord {
  root: number; // midi, bass octave
  tones: number[]; // midi chord tones (mid register)
}

const C = (root: number, ...intervals: number[]): Chord => ({ root, tones: intervals.map((i) => root + 24 + i) });
const maj = (r: number): Chord => C(r, 0, 4, 7, 11);
const min = (r: number): Chord => C(r, 0, 3, 7, 10);
const dom = (r: number): Chord => C(r, 0, 4, 7, 10);

/** Root pitches in the 36-47 bass octave. */
export const PROGRESSIONS: Chord[][] = [
  [maj(36), min(45 - 12), maj(41 - 12), dom(43 - 12)], // I vi IV V
  [maj(36), dom(43 - 12), min(45 - 12), maj(41 - 12)], // I V vi IV
  [min(45 - 12), maj(41 - 12), maj(36), dom(43 - 12)], // vi IV I V
  [maj(41 - 12), maj(36), dom(43 - 12), min(45 - 12)], // IV I V vi
];

/** C major pentatonic across two octaves, used for passing notes. */
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88];

/** Rhythm cells for the melody (1 = note on that 8th). */
const RHYTHMS: number[][] = [
  [1, 0, 1, 0, 1, 0, 0, 0],
  [1, 0, 0, 1, 0, 1, 0, 0],
  [1, 0, 1, 1, 0, 0, 1, 0],
  [0, 0, 1, 0, 1, 1, 0, 0],
  [1, 0, 0, 0, 1, 0, 1, 0],
];

export interface BarPlan {
  chord: Chord;
  /** Melody midi note per 8th step, or null for rest. */
  melody: (number | null)[];
  /** Arpeggio layer (high), only populated when intensity is high. */
  arp: (number | null)[];
  /** Hi-hat accents per step. */
  hats: boolean[];
}

const nearest = (pool: number[], target: number): number =>
  pool.reduce((best, n) => (Math.abs(n - target) < Math.abs(best - target) ? n : best), pool[0] ?? target);

/** Generate one bar of melody over a chord. `prev` is the last melody note for continuity. */
export function planBar(rng: () => number, chord: Chord, intensity: number, prev: number | null): BarPlan {
  const rhythm = RHYTHMS[Math.floor(rng() * RHYTHMS.length)] ?? RHYTHMS[0]!;
  // Thin the melody a little at low intensity for a calmer feel.
  const density = 0.7 + 0.3 * intensity;
  const chordPool = chord.tones.flatMap((t) => [t, t + 12]).filter((n) => n >= 72 && n <= 91);
  let last = prev ?? chordPool[0] ?? 76;
  const melody: (number | null)[] = rhythm.map((on, step) => {
    if (!on || (step !== 0 && rng() > density)) return null;
    const strong = step % 4 === 0;
    const pool = strong ? chordPool : PENTA;
    // random walk: target within a third or so of the previous note
    const target = last + Math.round((rng() - 0.5) * 7);
    const note = nearest(pool, target);
    last = note;
    return note;
  });
  const arp: (number | null)[] = Array.from({ length: STEPS_PER_BAR }, (_, s) =>
    intensity > 0.55 && s % 2 === 1 ? ((chord.tones[(s >> 1) % chord.tones.length] ?? 72) + 12) : null,
  );
  const hats = Array.from({ length: STEPS_PER_BAR }, (_, s) => intensity > 0.3 && s % 2 === 1);
  return { chord, melody, arp, hats };
}

/** Seconds per 8th-note step; tempo creeps up with intensity. */
export function bpmFor(intensity: number): number {
  return 80 + 20 * Math.min(1, Math.max(0, intensity));
}
export const stepSeconds = (bpm: number): number => 60 / bpm / 2;

/**
 * Lookahead scheduler math: given the next un-scheduled step time and the current time, return
 * the times of every step that must be handed to Web Audio now, and the new next time.
 */
export function dueSteps(
  nextTime: number,
  now: number,
  lookahead: number,
  stepDur: number,
): { times: number[]; next: number } {
  const times: number[] = [];
  let t = nextTime;
  // If we fell far behind (tab was throttled), resync instead of bursting a backlog.
  if (t < now - stepDur * 2) t = now + 0.05;
  while (t < now + lookahead) {
    times.push(t);
    t += stepDur;
  }
  return { times, next: t };
}

// ── player ──

interface MusicState {
  wanted: boolean;
  timer: ReturnType<typeof setInterval> | null;
  nextTime: number;
  step: number;
  bar: number;
  progression: Chord[];
  plan: BarPlan | null;
  lastNote: number | null;
  intensity: number;
  rng: () => number;
}

const st: MusicState = {
  wanted: false,
  timer: null,
  nextTime: 0,
  step: 0,
  bar: 0,
  progression: PROGRESSIONS[0] ?? [],
  plan: null,
  lastNote: null,
  intensity: 0,
  rng: makeRng(1),
};

function playPad(chord: Chord, when: number, dur: number): void {
  chord.tones.slice(0, 3).forEach((m) => tone({ freq: midiToHz(m - 12), dur, type: "sine", gain: 0.035, attack: 0.25, when, bus: "music" }));
}

function toyPiano(midi: number, when: number, gain: number): void {
  const f = midiToHz(midi);
  tone({ freq: f, dur: 0.55, type: "triangle", gain, attack: 0.004, when, bus: "music" });
  tone({ freq: f * 4.01, dur: 0.12, type: "sine", gain: gain * 0.35, attack: 0.002, when, bus: "music" });
}

function scheduleStep(time: number, stepDur: number): void {
  if (st.step === 0) {
    if (st.bar % 4 === 0) {
      const pick = PROGRESSIONS[Math.floor(st.rng() * PROGRESSIONS.length)];
      if (pick) st.progression = pick;
    }
    const chord = st.progression[st.bar % st.progression.length];
    if (chord) {
      st.plan = planBar(st.rng, chord, st.intensity, st.lastNote);
      playPad(chord, time, stepDur * STEPS_PER_BAR * 1.05);
    }
  }
  const plan = st.plan;
  if (plan) {
    if (st.step % 4 === 0) {
      tone({ freq: midiToHz(plan.chord.root + (st.step === 4 ? 7 : 0)), dur: stepDur * 3, type: "triangle", gain: 0.09, attack: 0.01, when: time, bus: "music" });
    }
    const m = plan.melody[st.step];
    if (m != null) {
      toyPiano(m, time, 0.075);
      st.lastNote = m;
    }
    const a = plan.arp[st.step];
    if (a != null) toyPiano(a, time, 0.03);
    if (plan.hats[st.step]) noise({ dur: 0.04, gain: 0.018 + 0.012 * st.intensity, filter: "highpass", freq: 8000, when: time, bus: "music" });
  }
  st.step++;
  if (st.step >= STEPS_PER_BAR) {
    st.step = 0;
    st.bar++;
  }
}

function tick(): void {
  if (!isUnlocked()) return;
  const stepDur = stepSeconds(bpmFor(st.intensity));
  const { times, next } = dueSteps(st.nextTime, audioNow(), LOOKAHEAD_S, stepDur);
  for (const t of times) scheduleStep(t, stepDur);
  st.nextTime = next;
}

function begin(): void {
  if (st.timer || !st.wanted || !isUnlocked()) return;
  st.nextTime = audioNow() + 0.1;
  st.step = 0;
  st.bar = 0;
  st.plan = null;
  st.rng = makeRng((Date.now() & 0xffff) + 1);
  st.timer = setInterval(tick, TICK_MS);
}

onUnlock(() => {
  // The context may still be resuming; poll briefly.
  if (!st.wanted) return;
  if (isUnlocked()) begin();
  else setTimeout(begin, 120);
});

/** Begin looping (waits for the user-gesture unlock if needed). */
export function startMusic(): void {
  st.wanted = true;
  begin();
}

export function stopMusic(): void {
  st.wanted = false;
  if (st.timer) clearInterval(st.timer);
  st.timer = null;
}

/** 0..1: rises in late rounds (adds hats/arpeggio, nudges tempo). */
export function setMusicIntensity(x: number): void {
  st.intensity = Math.min(1, Math.max(0, x));
}

/** Fade the music under a big sfx moment. */
export function duckUnderMoment(seconds = 1.6, depth = 0.6): void {
  duckMusic(seconds, depth);
}

export const isMusicPlaying = (): boolean => st.timer !== null;
