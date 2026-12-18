import { afterEach, describe, expect, it } from "vitest";
import type { GameEvent } from "@dd/engine";
import type { Beat } from "../game/view";
import {
  audibleAt,
  chimeNotes,
  coinCount,
  crossedMilestones,
  makeGate,
  newDistrictCues,
  consumedBeats,
  cuesForBeat,
  cuesForEvent,
  hopPitch,
  intensityForRound,
  isBigMoment,
  newWalk,
} from "./cues";
import { PROGRESSIONS, STEPS_PER_BAR, bpmFor, dueSteps, makeRng, planBar, stepSeconds } from "./music";
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  loadSettings,
  resetSettingsCache,
  sanitizeSettings,
  saveSettings,
  updateSettings,
  getSettings,
} from "./settings";
import { isSupported, jitter, unlock } from "./synth";
import { playCue, playUi } from "./sfx";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe("event -> cue mapping", () => {
  const ev = (e: GameEvent): string[] => cuesForEvent(e).map((c) => c.name);
  it("maps the main events", () => {
    expect(ev({ type: "diceRolled", playerId: "p0", dice: [1, 1], doubles: true })).toEqual(["dice"]);
    expect(ev({ type: "salaryPaid", playerId: "p0", amount: 200_000 })).toEqual(["coinGain"]);
    expect(ev({ type: "tollPaid", from: "p0", to: "p1", tile: 3, amount: 5000 })).toEqual(["coinPay"]);
    expect(ev({ type: "built", playerId: "p0", tile: 1, level: 4, cost: 1 })).toEqual(["build"]);
    expect(ev({ type: "sentToIsland", playerId: "p0" })).toEqual(["snore"]);
    expect(ev({ type: "luckUsed", playerId: "p0", bias: "odd", remaining: 1 })).toEqual(["luck"]);
    expect(ev({ type: "playerBankrupt", playerId: "p0", creditor: null })).toEqual(["bankrupt"]);
    expect(ev({ type: "gameOver", winner: "p0", reason: "turnLimit" })).toEqual(["victory"]);
    expect(ev({ type: "turnEnded", playerId: "p0" })).toEqual([]);
    expect(ev({ type: "cashChanged", playerId: "p0", delta: 0, reason: "x" })).toEqual([]);
    expect(ev({ type: "cashChanged", playerId: "p0", delta: -50, reason: "x" })).toEqual(["coinPay"]);
  });

  it("maps city events to their own cues", () => {
    expect(cuesForEvent({ type: "zoned", playerId: "p0", tile: 1, zone: "industrial" })).toEqual([{ name: "zone", zone: "industrial" }]);
    expect(cuesForEvent({ type: "rezoned", playerId: "p0", tile: 1, from: "industrial", to: "civic", cost: 1 })).toEqual([{ name: "rezone", zone: "civic" }]);
    const income: Extract<GameEvent, { type: "cityIncome" }> = { type: "cityIncome", playerId: "p0", gross: 9, upkeep: 1, net: 50_000, population: 1, happiness: 50, parcels: [{ tile: 1, income: 9 }] };
    expect(ev(income)).toEqual(["cityIncome"]);
    expect(ev({ ...income, net: -5, grant: 1000 })).toEqual(["coinPay", "grant"]);
    expect(ev({ ...income, parcels: [], net: 0 })).toEqual([]);
    const card = (effect: Extract<GameEvent, { type: "fortuneDrawn" }>["card"]["effect"]): GameEvent => ({ type: "fortuneDrawn", playerId: "p0", card: { id: "x", title: "x", text: "x", effect } });
    expect(ev(card({ type: "smogFine", perUnit: 1 }))).toEqual(["fortune", "smog"]);
    expect(ev(card({ type: "festival", perUnit: 1 }))).toEqual(["fortune", "festival"]);
    expect(ev(card({ type: "cityBoom", multiplier: 2 }))).toEqual(["fortune", "boom"]);
    expect(ev({ type: "gameOver", winner: "p0", reason: "metropolis" })).toEqual(["metroWin"]);
    expect(isBigMoment({ name: "metroWin" })).toBe(true);
  });

  it("city income chime scales, and is rate-limited", () => {
    expect(chimeNotes(1_000)).toBe(1);
    expect(chimeNotes(1_000_000)).toBeGreaterThan(chimeNotes(10_000));
    expect(chimeNotes(1e12)).toBe(5);
    const gate = makeGate(900);
    expect([gate(0), gate(100), gate(899), gate(900), gate(1000)]).toEqual([true, false, false, true, false]);
  });

  it("metropolis milestones and district completions fire once", () => {
    expect(crossedMilestones(0.5, 0.8)).toEqual([0.75]);
    expect(crossedMilestones(0.7, 0.95)).toEqual([0.75, 0.9]);
    expect(crossedMilestones(0.8, 0.85)).toEqual([]);
    expect(newDistrictCues(new Set(), new Set(["a:p0"]))).toEqual([{ name: "district" }]);
    expect(newDistrictCues(new Set(["a:p0"]), new Set(["a:p0", "a:p0:civic"]))).toEqual([{ name: "hub" }]);
    expect(newDistrictCues(new Set(["a:p0"]), new Set(["a:p0"]))).toEqual([]);
  });

  it("hops rise along a walk and reset on events/teleports", () => {
    const walk = newWalk();
    const hop = (teleport = false): Beat => ({ kind: "hop", playerId: "p0", to: 1, teleport });
    const steps = [hop(), hop(), hop()].map((b) => cuesForBeat(b, walk)[0]?.step);
    expect(steps).toEqual([0, 1, 2]);
    expect(cuesForBeat(hop(true), walk)[0]?.name).toBe("jet");
    expect(cuesForBeat(hop(), walk)[0]?.step).toBe(0);
    cuesForBeat({ kind: "event", event: { type: "turnEnded", playerId: "p0" } }, walk);
    expect(cuesForBeat(hop(), walk)[0]?.step).toBe(0);
  });

  it("hop pitch is monotonic within a pentatonic run and capped", () => {
    expect(hopPitch(0)).toBe(1);
    for (let i = 1; i < 15; i++) expect(hopPitch(i)).toBeGreaterThan(hopPitch(i - 1));
    expect(hopPitch(500)).toBeLessThanOrEqual(Math.pow(2, 33 / 12));
  });

  it("coin trickle scales with amount, bounded", () => {
    expect(coinCount(1_000)).toBe(2);
    expect(coinCount(100_000)).toBeGreaterThan(coinCount(10_000));
    expect(coinCount(1e12)).toBe(10);
    expect(coinCount(-100_000)).toBe(coinCount(100_000));
  });

  it("skip speed keeps only big moments", () => {
    expect(audibleAt({ name: "hop" }, "skip")).toBe(false);
    expect(audibleAt({ name: "coinGain" }, "skip")).toBe(false);
    expect(audibleAt({ name: "takeover" }, "skip")).toBe(true);
    expect(isBigMoment({ name: "build", level: 4 })).toBe(true);
    expect(isBigMoment({ name: "build", level: 2 })).toBe(false);
    expect(audibleAt({ name: "hop" }, "2x")).toBe(true);
  });
});

describe("consumedBeats", () => {
  const b = (n: number): Beat => ({ kind: "hop", playerId: "p0", to: n, teleport: false });
  const game = {};
  it("returns the removed front of the queue", () => {
    const q = [b(1), b(2), b(3)];
    expect(consumedBeats({ game, beats: q }, { game, beats: q.slice(1) })).toEqual([q[0]]);
    expect(consumedBeats({ game, beats: q }, { game, beats: [] })).toEqual(q);
  });
  it("ignores growth, new matches and unrelated queues", () => {
    const q = [b(1)];
    expect(consumedBeats({ game, beats: [] }, { game, beats: q })).toEqual([]);
    expect(consumedBeats({ game, beats: q }, { game: {}, beats: [] })).toEqual([]);
    expect(consumedBeats({ game, beats: [b(1), b(2)] }, { game, beats: [b(9)] })).toEqual([]);
  });
});

describe("intensity", () => {
  it("rises with round progress", () => {
    expect(intensityForRound(1, 20)).toBe(0);
    expect(intensityForRound(20, 20)).toBe(1);
    expect(intensityForRound(12, 20)).toBeGreaterThan(intensityForRound(8, 20));
    expect(intensityForRound(5, 0)).toBe(0);
  });
});

describe("music scheduler math", () => {
  it("schedules every step inside the lookahead window", () => {
    const d = stepSeconds(120); // 0.25s
    const { times, next } = dueSteps(1.0, 1.0, 0.6, d);
    expect(times).toEqual([1.0, 1.25, 1.5]);
    expect(next).toBeCloseTo(1.75);
    expect(dueSteps(next, 1.2, 0.6, d).times).toEqual([1.75]);
  });
  it("resyncs after a long stall instead of bursting", () => {
    const { times } = dueSteps(1, 10, 0.3, 0.25);
    expect(times[0]).toBeGreaterThanOrEqual(10);
    expect(times.length).toBeLessThanOrEqual(2);
  });
  it("tempo grows with intensity", () => {
    expect(bpmFor(1)).toBeGreaterThan(bpmFor(0));
    expect(stepSeconds(bpmFor(1))).toBeLessThan(stepSeconds(bpmFor(0)));
  });
  it("melody generator is deterministic and in range", () => {
    const chord = PROGRESSIONS[0]![0]!;
    const a = planBar(makeRng(7), chord, 0.8, null);
    const b = planBar(makeRng(7), chord, 0.8, null);
    expect(a).toEqual(b);
    expect(a.melody).toHaveLength(STEPS_PER_BAR);
    for (const n of a.melody) {
      if (n == null) continue;
      expect(n).toBeGreaterThanOrEqual(72);
      expect(n).toBeLessThanOrEqual(91);
    }
    expect(planBar(makeRng(7), chord, 0, null).arp.every((n) => n === null)).toBe(true);
    expect(planBar(makeRng(7), chord, 1, null).arp.some((n) => n !== null)).toBe(true);
  });
});

describe("settings", () => {
  afterEach(() => resetSettingsCache());
  it("round-trips through storage and sanitises garbage", () => {
    const s = mem();
    saveSettings({ muted: true, music: 0.2, sfx: 0.9 }, s);
    expect(loadSettings(s)).toEqual({ muted: true, music: 0.2, sfx: 0.9 });
    s.m.set(SETTINGS_KEY, "not json");
    expect(loadSettings(s)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ muted: "yes", music: 5, sfx: -1 })).toEqual({ muted: false, music: 1, sfx: 0 });
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  });
  it("survives missing or throwing storage", () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    const bad = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    expect(loadSettings(bad)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(DEFAULT_SETTINGS, bad)).not.toThrow();
  });
  it("updateSettings clamps and updates the shared snapshot without storage", () => {
    updateSettings({ music: 3 });
    expect(getSettings().music).toBe(1);
  });
});

describe("synth with Web Audio absent", () => {
  it("is a safe no-op", () => {
    expect(isSupported()).toBe(false);
    expect(unlock()).toBe(false);
    expect(() => {
      playCue({ name: "dice", doubles: true });
      playCue({ name: "victory" });
      for (const name of ["zone", "rezone", "cityIncome", "grant", "smog", "festival", "boom", "district", "hub", "metroNear", "metroWin"] as const) {
        playCue({ name, zone: "commercial", amount: 50_000 });
      }
      playUi("click");
    }).not.toThrow();
    const j = jitter(0.1, () => 1);
    expect(j).toBeCloseTo(1.1);
  });
});
