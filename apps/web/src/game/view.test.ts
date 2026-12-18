import { describe, expect, it } from "vitest";
import type { GameEvent } from "@dd/engine";
import { makeFixture } from "../dev/fixtures";
import { applyBeat, beatActor, beatDuration, isRepeatBuild, planBeats, viewFromState, type Beat } from "./view";

const state = makeFixture("roll");
const island = 8;

describe("planBeats", () => {
  it("expands a walk into one hop per tile, wrapping past start", () => {
    const events: GameEvent[] = [
      { type: "diceRolled", playerId: "p0", dice: [2, 3], doubles: false },
      { type: "moved", playerId: "p0", from: 30, to: 3, steps: 5, passedStart: true, teleport: false },
    ];
    const beats = planBeats(events, 32);
    const hops = beats.filter((b) => b.kind === "hop").map((b) => (b.kind === "hop" ? b.to : -1));
    expect(hops).toEqual([31, 0, 1, 2, 3]);
    expect(beats[0]).toEqual({ kind: "event", event: events[0] });
  });

  it("walks backwards for negative steps and teleports in one beat", () => {
    const back = planBeats([{ type: "moved", playerId: "p0", from: 1, to: 31, steps: -2, passedStart: false, teleport: false }], 32);
    expect(back.filter((b) => b.kind === "hop").map((b) => (b.kind === "hop" ? b.to : -1))).toEqual([0, 31]);
    const jet = planBeats([{ type: "moved", playerId: "p0", from: 24, to: 9, steps: 0, passedStart: false, teleport: true }], 32);
    expect(jet[0]).toEqual({ kind: "hop", playerId: "p0", to: 9, teleport: true });
  });
});

describe("applyBeat", () => {
  const view = viewFromState(state);

  it("moves cash both ways on a toll", () => {
    const next = applyBeat(view, { kind: "event", event: { type: "tollPaid", from: "p0", to: "p1", tile: 6, amount: 100_000 } }, island);
    expect(next.cash.p0).toBe(view.cash.p0! - 100_000);
    expect(next.cash.p1).toBe(view.cash.p1! + 100_000);
    expect(view.cash.p0).toBe(state.players[0]!.cash); // input untouched
  });

  it("raises building level and transfers ownership on takeover", () => {
    const built = applyBeat(view, { kind: "event", event: { type: "built", playerId: "p0", tile: 1, level: 3, cost: 150_000 } }, island);
    expect(built.properties[1]?.level).toBe(3);
    const taken = applyBeat(built, { kind: "event", event: { type: "takenOver", playerId: "p2", from: "p0", tile: 1, price: 500_000 } }, island);
    expect(taken.properties[1]).toMatchObject({ owner: "p2", level: 3 });
  });

  it("sends a token to the island and clears a bankrupt player's land", () => {
    const sent = applyBeat(view, { kind: "event", event: { type: "sentToIsland", playerId: "p3" } }, island);
    expect(sent.positions.p3).toBe(island);
    expect(sent.onIsland.p3).toBe(true);
    const bust = applyBeat(view, { kind: "event", event: { type: "playerBankrupt", playerId: "p3", creditor: "p0" } }, island);
    expect(Object.values(bust.properties).some((p) => p.owner === "p3")).toBe(false);
    expect(bust.cash.p0).toBe(view.cash.p0! + view.cash.p3!);
  });

  it("rezoning swaps the zone, keeps level and owner, and charges the fee", () => {
    const zoned = { ...view, properties: { ...view.properties, 1: { ...view.properties[1]!, zone: "industrial" as const } } };
    const next = applyBeat(zoned, { kind: "event", event: { type: "rezoned", playerId: "p0", tile: 1, from: "industrial", to: "civic", cost: 40_000 } }, island);
    expect(next.properties[1]).toMatchObject({ owner: "p0", level: zoned.properties[1]!.level, zone: "civic" });
    expect(next.cash.p0).toBe(zoned.cash.p0! - 40_000);
    expect(zoned.properties[1]?.zone).toBe("industrial"); // input untouched
  });

  it("bumps the dice roll id so the dice re-tumble", () => {
    const a = applyBeat(view, { kind: "event", event: { type: "diceRolled", playerId: "p0", dice: [6, 6], doubles: true } }, island);
    const b = applyBeat(a, { kind: "event", event: { type: "diceRolled", playerId: "p0", dice: [1, 2], doubles: false } }, island);
    expect(b.dice?.values).toEqual([1, 2]);
    expect(b.dice!.rollId).toBe(a.dice!.rollId + 1);
  });
});

describe("beatDuration", () => {
  const hop = { kind: "hop", playerId: "p0", to: 1, teleport: false } as const;
  it("halves at 2x and is zero on skip", () => {
    expect(beatDuration(hop, "2x", false)).toBe(beatDuration(hop, "1x", false) / 2);
    expect(beatDuration(hop, "skip", false)).toBe(0);
  });
  it("shortens under reduced motion", () => {
    expect(beatDuration(hop, "1x", true)).toBeLessThan(beatDuration(hop, "1x", false));
  });
  it("plays bot beats faster but keeps one dice tempo", () => {
    expect(beatDuration(hop, "1x", false, { bot: true })).toBeLessThan(beatDuration(hop, "1x", false));
    const dice: Beat = { kind: "event", event: { type: "diceRolled", playerId: "p1", dice: [2, 3], doubles: false } };
    expect(beatDuration(dice, "1x", false, { bot: true })).toBe(beatDuration(dice, "1x", false));
  });
  it("shortens the later steps of a multi-level build", () => {
    const built = (level: number): Beat => ({ kind: "event", event: { type: "built", playerId: "p0", tile: 3, level, cost: 10 } });
    expect(isRepeatBuild(built(2), built(1))).toBe(true);
    expect(isRepeatBuild(built(1), null)).toBe(false);
    expect(beatDuration(built(2), "1x", false, { repeat: true })).toBeLessThan(beatDuration(built(1), "1x", false));
    expect(beatActor(built(1))).toBe("p0");
    expect(beatActor(hop)).toBe("p0");
  });
});

describe("city beats", () => {
  const view = viewFromState(state);
  it("keeps the zone from a zoned beat through the purchase and builds", () => {
    let v = applyBeat(view, { kind: "event", event: { type: "zoned", playerId: "p0", tile: 3, zone: "industrial" } }, island);
    expect(v.properties[3]?.zone).toBe("industrial");
    v = applyBeat(v, { kind: "event", event: { type: "propertyBought", playerId: "p0", tile: 3, cost: 120_000 } }, island);
    expect(v.properties[3]).toMatchObject({ owner: "p0", level: 0, zone: "industrial" });
    v = applyBeat(v, { kind: "event", event: { type: "built", playerId: "p0", tile: 3, level: 2, cost: 50_000 } }, island);
    expect(v.properties[3]).toMatchObject({ level: 2, zone: "industrial", value: 170_000 });
  });

  it("applies city income net to the shown cash; empty income is instant", () => {
    const event: GameEvent = { type: "cityIncome", playerId: "p1", gross: 900, upkeep: 300, net: 600, population: 4, happiness: 50, parcels: [{ tile: 4, income: 900 }] };
    const v = applyBeat(view, { kind: "event", event }, island);
    expect(v.cash.p1).toBe((view.cash.p1 ?? 0) + 600);
    expect(beatDuration({ kind: "event", event }, "1x", false)).toBeGreaterThan(0);
    expect(beatDuration({ kind: "event", event: { ...event, parcels: [] } }, "1x", false)).toBe(0);
  });

  it("adds a council grant on top of net and shows grant-only income", () => {
    const event: GameEvent = { type: "cityIncome", playerId: "p1", gross: 0, upkeep: 0, net: 0, population: 0, happiness: 50, parcels: [], grant: 60_000 };
    const v = applyBeat(view, { kind: "event", event }, island);
    expect(v.cash.p1).toBe((view.cash.p1 ?? 0) + 60_000);
    expect(beatDuration({ kind: "event", event }, "1x", false)).toBeGreaterThan(0);
  });
});
