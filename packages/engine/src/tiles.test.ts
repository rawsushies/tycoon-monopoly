import { describe, expect, it } from "vitest";
import { applyAction, getLegalActions } from "./engine";
import { act, game, roll, setup, types } from "./testkit";

/** Player "a" lands on `to` from `to - 4` with a (1,3) roll. */
const landOn = (to: number, opts: Parameters<typeof setup>[1] = {}, players = 2) =>
  roll(setup(game(players), { at: to - 4, dice: [1, 3], ...opts }));

describe("buying and building", () => {
  it("unowned city offers levels 0..maxLevelOnPurchase", () => {
    const { state } = landOn(4);
    expect(state.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 0, maxLevel: 2 });
    expect(getLegalActions(state)).toEqual([
      { type: "build", playerId: "a", level: 0 },
      { type: "build", playerId: "a", level: 1 },
      { type: "build", playerId: "a", level: 2 },
      { type: "skip", playerId: "a" },
    ]);
  });

  it("buying + building emits one event per level and records value", () => {
    const { state, events } = act(landOn(4).state, { type: "build", playerId: "a", level: 2 });
    expect(events.slice(0, 3)).toEqual([
      { type: "propertyBought", playerId: "a", tile: 4, cost: 130_000 },
      { type: "built", playerId: "a", tile: 4, level: 1, cost: 65_000 },
      { type: "built", playerId: "a", tile: 4, level: 2, cost: 130_000 },
    ]);
    expect(state.properties[4]).toEqual({ owner: "a", level: 2, value: 325_000 });
    expect(state.players[0]!.cash).toBe(2_000_000 - 325_000);
    expect(state.current).toBe(1);
  });

  it("caps the offer at the highest affordable level, or skips when land is unaffordable", () => {
    expect(landOn(4, { cash: 150_000 }).state.phase).toMatchObject({ maxLevel: 0 });
    const { state, events } = landOn(4, { cash: 100_000 });
    expect(types(events)).toEqual(["diceRolled", "moved", "turnEnded", "turnStarted"]);
    expect(state.current).toBe(1);
  });

  it("rejects levels outside the offer", () => {
    const s = landOn(4, { cash: 150_000 }).state;
    expect(applyAction(s, { type: "build", playerId: "a", level: 1 }).ok).toBe(false);
    expect(applyAction(s, { type: "build", playerId: "a", level: 1.5 }).ok).toBe(false);
  });

  it("resorts can only be bought (level 0)", () => {
    const { state } = landOn(5);
    expect(state.phase).toEqual({ type: "awaitBuild", tile: 5, minLevel: 0, maxLevel: 0 });
  });

  it("own city upgrades up to the tower, landmark only from a tower", () => {
    expect(landOn(4, { props: { 4: { owner: "a", level: 1, value: 195_000 } } }).state.phase).toEqual({
      type: "awaitBuild",
      tile: 4,
      minLevel: 2,
      maxLevel: 3,
    });
    const tower = landOn(4, { props: { 4: { owner: "a", level: 3, value: 520_000 } } }).state;
    expect(tower.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 4, maxLevel: 4 });
    const { state } = act(tower, { type: "build", playerId: "a", level: 4 });
    expect(state.properties[4]).toEqual({ owner: "a", level: 4, value: 780_000 });
  });

  it("nothing to do on a landmark, an own resort, or an unaffordable upgrade", () => {
    for (const s of [
      landOn(4, { props: { 4: { owner: "a", level: 4 } } }).state,
      landOn(5, { props: { 5: { owner: "a" } } }).state,
      landOn(4, { cash: 10_000, props: { 4: { owner: "a", level: 1 } } }).state,
    ]) {
      expect(s.current).toBe(1);
    }
  });
});

describe("tolls and takeover", () => {
  const rival = { 4: { owner: "b", level: 1, value: 195_000 } } as const;

  it("pays toll to the owner, then offers a takeover", () => {
    const { state, events } = landOn(4, { props: rival });
    expect(events).toContainEqual({ type: "tollPaid", from: "a", to: "b", tile: 4, amount: 78_000 });
    expect(state.players.map((p) => p.cash)).toEqual([1_922_000, 2_078_000]);
    expect(state.phase).toEqual({ type: "awaitTakeover", tile: 4, price: 390_000 });
  });

  it("takeover transfers ownership and offers an upgrade", () => {
    const s = { ...landOn(4, { props: rival }).state, galaTile: 4 };
    const { state, events } = act(s, { type: "takeover", playerId: "a" });
    expect(events[0]).toEqual({ type: "takenOver", playerId: "a", from: "b", tile: 4, price: 390_000 });
    expect(state.properties[4]).toEqual({ owner: "a", level: 1, value: 195_000 });
    expect(state.galaTile).toBe(4);
    expect(state.players.map((p) => p.cash)).toEqual([1_532_000, 2_468_000]);
    expect(state.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 2, maxLevel: 3 });
  });

  it("takeover without an affordable upgrade ends the turn", () => {
    const s = landOn(4, { props: rival, cash: 78_000 + 390_000 }).state;
    const { state } = act(s, { type: "takeover", playerId: "a" });
    expect(state.current).toBe(1);
  });

  it("skip declines the takeover", () => {
    const { state } = act(landOn(4, { props: rival }).state, { type: "skip", playerId: "a" });
    expect(state.properties[4]!.owner).toBe("b");
    expect(state.current).toBe(1);
  });

  it("no takeover on landmarks, resorts, or when unaffordable", () => {
    expect(landOn(4, { props: { 4: { owner: "b", level: 4, value: 780_000 } } }).state.current).toBe(1);
    expect(landOn(5, { props: { 5: { owner: "b", value: 200_000 } } }).state.current).toBe(1);
    expect(landOn(4, { props: rival, cash: 400_000 }).state.current).toBe(1);
  });

  it("resort toll", () => {
    const { events } = landOn(5, { props: { 5: { owner: "b" }, 13: { owner: "b" } } });
    expect(events).toContainEqual({ type: "tollPaid", from: "a", to: "b", tile: 5, amount: 200_000 });
  });
});

describe("tax", () => {
  it("charges taxRate × own property value", () => {
    const { state, events } = landOn(27, { props: { 1: { owner: "a", value: 100_000 }, 2: { owner: "a", value: 110_000 } } });
    expect(events).toContainEqual({ type: "taxPaid", playerId: "a", amount: 21_000 });
    expect(state.players[0]!.cash).toBe(1_979_000);
  });
  it("is 0 with no properties", () => {
    expect(landOn(27).events).toContainEqual({ type: "taxPaid", playerId: "a", amount: 0 });
  });
});

describe("gala", () => {
  it("owner of a city picks the gala tile", () => {
    const { state } = landOn(16, { props: { 1: { owner: "a" }, 5: { owner: "a" } } });
    expect(state.phase).toEqual({ type: "awaitGalaTarget" });
    expect(getLegalActions(state)).toEqual([
      { type: "gala", playerId: "a", tile: 1 },
      { type: "skip", playerId: "a" },
    ]);
    expect(applyAction(state, { type: "gala", playerId: "a", tile: 5 }).ok).toBe(false);
    const r = act(state, { type: "gala", playerId: "a", tile: 1 });
    expect(r.events[0]).toEqual({ type: "galaMoved", playerId: "a", tile: 1 });
    expect(r.state.galaTile).toBe(1);
    expect(r.state.current).toBe(1);
    expect(act(state, { type: "skip", playerId: "a" }).state.galaTile).toBeNull();
  });
  it("nothing happens without a city", () => {
    expect(landOn(16, { props: { 5: { owner: "a" } } }).state.current).toBe(1);
  });
});

describe("start and jetport tiles", () => {
  it("landing on the jetport ends the turn; the next turn starts with a jet", () => {
    let { state } = landOn(24);
    expect(state.current).toBe(1);
    state = setup(state, { at: 4, dice: [1, 2] }); // b → 7, skip
    ({ state } = roll(state));
    ({ state } = act(state, { type: "skip", playerId: "b" }));
    expect(state.phase).toEqual({ type: "awaitJetTarget" });
  });
});
