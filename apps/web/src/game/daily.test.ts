import { describe, expect, it } from "vitest";
import { maps } from "@dd/content";
import { dailyHistory, dailyMapId, dailySeed, mergeBest, parseDailyLog } from "./daily";

describe("daily city", () => {
  it("derives the seed from the local date", () => {
    expect(dailySeed(new Date(2026, 11, 19))).toBe(20261219);
    expect(dailySeed(new Date(2027, 0, 5))).toBe(20270105);
  });
  it("rotates maps by day, deterministically", () => {
    const a = dailyMapId(20261219);
    expect(dailyMapId(20261219)).toBe(a);
    const next = dailyMapId(20261220);
    expect(maps.findIndex((m) => m.id === next)).toBe((maps.findIndex((m) => m.id === a) + 1) % maps.length);
  });
  it("keeps the best of each metric and counts plays", () => {
    const first = mergeBest(undefined, { rank: 3, worth: 100, pop: 10 });
    expect(mergeBest(first, { rank: 2, worth: 80, pop: 40 })).toEqual({ rank: 2, worth: 100, pop: 40, plays: 2 });
  });
  it("ignores malformed logs and lists newest first", () => {
    expect(parseDailyLog({ bad: 1, "20261218": { rank: "x" } })).toEqual({});
    const log = parseDailyLog({ "20261218": { rank: 1, worth: 1, pop: 1, plays: 1 }, "20261219": { rank: 2, worth: 1, pop: 1, plays: 1 } });
    expect(dailyHistory(log).map((h) => h.seed)).toEqual([20261219, 20261218]);
  });
});
