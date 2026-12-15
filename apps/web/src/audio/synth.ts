/**
 * Thin Web Audio layer: lazy context (only created after a user gesture), a master chain
 * (gain -> compressor), separate sfx / music buses, and two voice primitives (`tone`, `noise`).
 * Everything is a safe no-op when Web Audio is missing (SSR, tests).
 */
export type BusName = "sfx" | "music";

interface Engine {
  ctx: AudioContext;
  master: GainNode;
  sfx: GainNode;
  music: GainNode;
  /** Extra gain stage on the music bus used for ducking under big moments. */
  duck: GainNode;
  noise: AudioBuffer;
}

export interface Levels {
  muted: boolean;
  music: number;
  sfx: number;
}

let engine: Engine | null = null;
let levels: Levels = { muted: false, music: 0.5, sfx: 0.8 };
const unlockListeners = new Set<() => void>();

const MASTER_GAIN = 0.8;
const SFX_GAIN = 0.9;
const MUSIC_GAIN = 0.55;
/** Perceptual taper: slider position -> linear gain. */
export const taper = (v: number): number => v * v;

type AudioCtor = typeof AudioContext;

function audioCtor(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export const isSupported = (): boolean => audioCtor() !== null;
export const isUnlocked = (): boolean => engine !== null && engine.ctx.state === "running";

function applyLevels(e: Engine): void {
  const t = e.ctx.currentTime;
  e.master.gain.setTargetAtTime(levels.muted ? 0 : MASTER_GAIN, t, 0.03);
  e.sfx.gain.setTargetAtTime(taper(levels.sfx) * SFX_GAIN, t, 0.03);
  e.music.gain.setTargetAtTime(taper(levels.music) * MUSIC_GAIN, t, 0.05);
}

/** Update mute / volumes; applied immediately if the context exists, else on unlock. */
export function setLevels(next: Levels): void {
  levels = { ...next };
  if (engine) applyLevels(engine);
}

export function getLevels(): Levels {
  return levels;
}

function build(ctx: AudioContext): Engine {
  const master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  const sfx = ctx.createGain();
  const music = ctx.createGain();
  const duck = ctx.createGain();
  sfx.connect(master);
  music.connect(duck).connect(master);
  const len = ctx.sampleRate;
  const noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return { ctx, master, sfx, music, duck, noise };
}

/**
 * Create / resume the AudioContext. MUST be called from a user-gesture handler the first time.
 * Returns true when audio is running.
 */
export function unlock(): boolean {
  const Ctor = audioCtor();
  if (!Ctor) return false;
  try {
    if (!engine) {
      engine = build(new Ctor());
      applyLevels(engine);
    }
    if (engine.ctx.state === "suspended") void engine.ctx.resume().catch(() => undefined);
    unlockListeners.forEach((l) => l());
    return true;
  } catch {
    engine = null;
    return false;
  }
}

/** Run `cb` whenever the context is (re)unlocked by a gesture. */
export function onUnlock(cb: () => void): () => void {
  unlockListeners.add(cb);
  return () => unlockListeners.delete(cb);
}

/** Install one-shot-ish gesture listeners that unlock audio. Returns cleanup. */
export function armUnlock(target: Document | null = typeof document === "undefined" ? null : document): () => void {
  if (!target) return () => undefined;
  const handler = () => {
    if (unlock() && isUnlocked()) detach();
  };
  const events = ["pointerdown", "keydown", "touchend"] as const;
  const detach = () => events.forEach((ev) => target.removeEventListener(ev, handler, true));
  events.forEach((ev) => target.addEventListener(ev, handler, true));
  return detach;
}

export function audioNow(): number {
  return engine?.ctx.currentTime ?? 0;
}

export function isReady(): boolean {
  return engine !== null && engine.ctx.state === "running" && !levels.muted;
}

/** Briefly lower the music so a big sfx moment stands out. depth 0..1 (1 = silent). */
export function duckMusic(seconds: number, depth = 0.6): void {
  if (!engine) return;
  const g = engine.duck.gain;
  const t = engine.ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(1 - depth, t, 0.05);
  g.setTargetAtTime(1, t + seconds, 0.4);
}

export interface ToneOpts {
  freq: number;
  /** Glide target frequency by the end of the note. */
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  /** Seconds from now. */
  delay?: number;
  /** Absolute context time; overrides delay. */
  when?: number;
  bus?: BusName;
  detune?: number;
  /** Flat sustain for this fraction of dur before decaying (0 = pure decay). */
  hold?: number;
}

function startTime(e: Engine, o: { delay?: number; when?: number }): number {
  return Math.max(e.ctx.currentTime, o.when ?? e.ctx.currentTime + (o.delay ?? 0)) + 0.005;
}

export function tone(o: ToneOpts): void {
  const e = engine;
  if (!e || e.ctx.state !== "running" || levels.muted) return;
  const t0 = startTime(e, o);
  const osc = e.ctx.createOscillator();
  const g = e.ctx.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(Math.max(20, o.freq), t0);
  if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
  if (o.detune) osc.detune.value = o.detune;
  const peak = o.gain ?? 0.2;
  const attack = Math.min(o.attack ?? 0.006, o.dur / 2);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  if (o.hold) g.gain.setValueAtTime(peak, t0 + o.dur * o.hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g).connect(o.bus === "music" ? e.music : e.sfx);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.03);
}

export interface NoiseOpts {
  dur: number;
  gain?: number;
  filter?: BiquadFilterType;
  freq?: number;
  freqTo?: number;
  q?: number;
  attack?: number;
  delay?: number;
  when?: number;
  bus?: BusName;
}

export function noise(o: NoiseOpts): void {
  const e = engine;
  if (!e || e.ctx.state !== "running" || levels.muted) return;
  const t0 = startTime(e, o);
  const src = e.ctx.createBufferSource();
  src.buffer = e.noise;
  src.loop = true;
  const f = e.ctx.createBiquadFilter();
  f.type = o.filter ?? "bandpass";
  f.frequency.setValueAtTime(o.freq ?? 2000, t0);
  if (o.freqTo !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqTo), t0 + o.dur);
  f.Q.value = o.q ?? 1;
  const g = e.ctx.createGain();
  const attack = Math.min(o.attack ?? 0.004, o.dur / 2);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(o.gain ?? 0.15, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  src.connect(f).connect(g).connect(o.bus === "music" ? e.music : e.sfx);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + o.dur + 0.03);
}

/** Small random pitch multiplier, e.g. jitter(0.03) -> 0.97..1.03. */
export const jitter = (amount = 0.03, rnd: () => number = Math.random): number => 1 + (rnd() * 2 - 1) * amount;

export const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
