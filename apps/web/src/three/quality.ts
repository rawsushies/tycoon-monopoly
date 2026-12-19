import { create } from "zustand";
import type { Object3D } from "three";
import { useGameStore } from "../game/store";

/**
 * Cheap rendering (no shadows, 1x DPR, no MSAA, no ambient extras) for automated browsers
 * and `?lowfx`. CI runners have no GPU, and software WebGL at full quality is too slow to
 * play a match.
 */
export const LOW_FX =
  typeof window !== "undefined" &&
  (navigator.webdriver || new URLSearchParams(window.location.search).has("lowfx"));

/**
 * Visual quality tier.
 * 2 = everything (outlines, birds, butterflies, cloud shadows, particles).
 * 1 = PerformanceMonitor fallback: keeps the living sea, traffic and juice, drops the extras.
 * 0 = LOW_FX: static-ish diorama, no particles.
 */
export type Tier = 0 | 1 | 2;

interface QualityStore {
  tier: Tier;
  setTier: (tier: Tier) => void;
  /** Lowest render DPR the adaptive scaler may use (2 normally; 1.75 on very slow devices; never above the device ratio). */
  dprFloor: number;
  setDprFloor: (floor: number) => void;
}

export const DPR_FLOOR = 2;
/** Never go softer than this: below it the tile labels stop being readable on phones. */
export const DPR_FLOOR_SLOW = 1.75;

export const useQuality = create<QualityStore>()((set) => ({
  tier: LOW_FX ? 0 : 2,
  setTier: (tier) => set({ tier: LOW_FX ? 0 : tier }),
  dprFloor: DPR_FLOOR,
  setDprFloor: (dprFloor) => set({ dprFloor }),
}));

/** Frame-time probe window: skip the first second (shader compiles), then sample this long. */
export const PROBE_SKIP_S = 1.2;
export const PROBE_SAMPLE_S = 3;

export interface ProbeVerdict {
  /** Tier to drop to (never raises), or null to keep. */
  tier: Tier | null;
  /** New DPR floor, or null to keep. */
  dprFloor: number | null;
  /** Median frame time (ms) the verdict was based on. */
  medianMs: number;
}

/**
 * Early auto-quality: from the first seconds of frame times decide whether to shed effects
 * before the PerformanceMonitor would. ≤ 20 ms (≈ 50 fps) keeps everything; up to 30 ms drops
 * to tier 1 (fewer traffic agents, no smog haze, no outlines); slower also lets DPR fall to 1.25.
 */
export function probeVerdict(frameMs: readonly number[], current: Tier): ProbeVerdict {
  const sorted = frameMs.filter((x) => Number.isFinite(x) && x > 0 && x < 250).sort((a, b) => a - b);
  const medianMs = sorted.length ? (sorted[Math.floor(sorted.length / 2)] ?? 0) : 0;
  if (sorted.length < 20 || current === 0 || medianMs <= 20) return { tier: null, dprFloor: null, medianMs };
  return { tier: current > 1 ? 1 : null, dprFloor: medianMs > 30 ? DPR_FLOOR_SLOW : null, medianMs };
}

/** Ambient animation settings derived from quality + prefers-reduced-motion. */
export function useAmbient(): { tier: Tier; motion: boolean; pace: number } {
  const tier = useQuality((s) => s.tier);
  const reduced = useGameStore((s) => s.reducedMotion);
  // Reduced motion keeps the world gently alive but slow and calm (no bounces or shakes).
  return { tier, motion: !reduced, pace: reduced ? 0.3 : 1 };
}

/** Live token groups by player id, so the camera, other tokens and effects can find them. */
export const tokenRegistry = new Map<string, Object3D>();

export type ReactionKind = "cheer" | "bigCheer" | "sad" | "shock" | "wow" | "puzzled" | "love";

/** Latest one-shot reaction per player (seconds on the performance clock). */
export const reactions = new Map<string, { kind: ReactionKind; start: number }>();

export const nowS = (): number => performance.now() / 1000;

export function react(playerId: string, kind: ReactionKind): void {
  reactions.set(playerId, { kind, start: nowS() });
}

/** Shared camera juice, written by event handlers and read by the CameraRig every frame. */
export const cameraFx = {
  /** 0..1 rotational shake energy; decays over time (shake ∝ trauma²). */
  trauma: 0,
  /** Temporary look-at override for big moments. */
  focus: null as null | { x: number; z: number; until: number; zoom: number },
};

export function addTrauma(amount: number): void {
  if (useGameStore.getState().reducedMotion) return;
  cameraFx.trauma = Math.min(1, cameraFx.trauma + amount);
}

/** Dusk amount 0..1 from match progress: a soft day → golden-hour tint over the rounds. */
/** 1 at the first round (soft morning light), easing to 0 (noon) by a quarter of the match. */
export function morningFor(round: number, limit: number): number {
  const t = Math.min(1, Math.max(0, (round - 1) / Math.max(1, limit - 1)));
  const s = Math.max(0, 1 - t / 0.25);
  return s * s;
}

export function duskFor(round: number, limit: number): number {
  const t = Math.min(1, Math.max(0, (round - 1) / Math.max(1, limit - 1)));
  const s = Math.min(1, Math.max(0, (t - 0.35) / 0.6));
  return s * s * (3 - 2 * s) * 0.75;
}

/**
 * Outline width in drawing-buffer pixels. (drei's `Outlines` applies a pixel offset when
 * `screenspace` is false — the flag is inverted in drei 10.7 — so we leave it off.)
 */
export const OUTLINE_PX = 2.4;
