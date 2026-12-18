import { maps } from "@dd/content";

/** Daily City: the seed comes from the local date, so everyone playing that day gets the same city. */
export const DAILY_STORAGE_KEY = "dice-dynasty:daily:v1";

export interface DailyBest {
  /** Best finishing place (1 = winner). */
  rank: number;
  worth: number;
  pop: number;
  plays: number;
}
export type DailyLog = Record<string, DailyBest>;

/** YYYYMMDD as a number, from the local calendar date. */
export function dailySeed(date: Date = new Date()): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

/** Fixed rotation: one map per day, cycling through every map in order. */
export function dailyMapId(seed: number): string {
  const y = Math.floor(seed / 10000);
  const m = Math.floor((seed % 10000) / 100);
  const d = seed % 100;
  const dayNumber = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  return maps[((dayNumber % maps.length) + maps.length) % maps.length]!.id;
}

export function dailyLabel(seed: number): string {
  const s = String(seed);
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

export function mergeBest(prev: DailyBest | undefined, run: { rank: number; worth: number; pop: number }): DailyBest {
  if (!prev) return { ...run, plays: 1 };
  return {
    rank: Math.min(prev.rank, run.rank),
    worth: Math.max(prev.worth, run.worth),
    pop: Math.max(prev.pop, run.pop),
    plays: prev.plays + 1,
  };
}

export function parseDailyLog(raw: unknown): DailyLog {
  const out: DailyLog = {};
  if (typeof raw !== "object" || raw === null) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{8}$/.test(k) || typeof v !== "object" || v === null) continue;
    const o = v as Record<string, unknown>;
    const nums = [o.rank, o.worth, o.pop, o.plays];
    if (nums.every((n) => typeof n === "number" && Number.isFinite(n))) {
      out[k] = { rank: o.rank as number, worth: o.worth as number, pop: o.pop as number, plays: o.plays as number };
    }
  }
  return out;
}

export function loadDailyLog(): DailyLog {
  try {
    const text = localStorage.getItem(DAILY_STORAGE_KEY);
    return text ? parseDailyLog(JSON.parse(text)) : {};
  } catch {
    return {};
  }
}

/** Records a finished daily run and returns the updated log (keeps the 30 newest days). */
export function recordDaily(seed: number, run: { rank: number; worth: number; pop: number }): DailyLog {
  const log = loadDailyLog();
  log[String(seed)] = mergeBest(log[String(seed)], run);
  const keys = Object.keys(log).sort().slice(-30);
  const trimmed: DailyLog = {};
  for (const k of keys) trimmed[k] = log[k]!;
  try {
    localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Private mode / quota: history is a nicety only.
  }
  return trimmed;
}

/** Newest first. */
export function dailyHistory(log: DailyLog, limit = 5): { seed: number; best: DailyBest }[] {
  return Object.keys(log)
    .sort()
    .reverse()
    .slice(0, limit)
    .map((k) => ({ seed: Number(k), best: log[k]! }));
}
