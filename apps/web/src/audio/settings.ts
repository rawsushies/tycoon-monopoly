import { useSyncExternalStore } from "react";

export interface AudioSettings {
  muted: boolean;
  /** 0..1 */
  music: number;
  /** 0..1 */
  sfx: number;
}

export const DEFAULT_SETTINGS: AudioSettings = { muted: false, music: 0.5, sfx: 0.8 };
export const SETTINGS_KEY = "dd.audio.v1";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const clamp01 = (n: unknown, fallback: number): number =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;

/** Coerce arbitrary parsed JSON into valid settings. */
export function sanitizeSettings(raw: unknown): AudioSettings {
  if (typeof raw !== "object" || raw === null) return { ...DEFAULT_SETTINGS };
  const r = raw as Record<string, unknown>;
  return {
    muted: typeof r.muted === "boolean" ? r.muted : DEFAULT_SETTINGS.muted,
    music: clamp01(r.music, DEFAULT_SETTINGS.music),
    sfx: clamp01(r.sfx, DEFAULT_SETTINGS.sfx),
  };
}

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export function loadSettings(storage: StorageLike | null = defaultStorage()): AudioSettings {
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    const text = storage.getItem(SETTINGS_KEY);
    return text ? sanitizeSettings(JSON.parse(text)) : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AudioSettings, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* private mode / quota: settings just won't persist */
  }
}

// ── tiny external store so the hook, the controls and the synth share one source of truth ──

let current: AudioSettings | null = null;
const listeners = new Set<() => void>();

export function getSettings(): AudioSettings {
  if (!current) current = loadSettings();
  return current;
}

export function updateSettings(patch: Partial<AudioSettings>): void {
  current = sanitizeSettings({ ...getSettings(), ...patch });
  saveSettings(current);
  listeners.forEach((l) => l());
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test helper: forget the in-memory copy so the next read hits storage again. */
export function resetSettingsCache(): void {
  current = null;
}

export function useAudioSettings(): AudioSettings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}
