import { describe, expect, it } from "vitest";
import { act, card, game, patch, roll, setup, types } from "./testkit";
import type { FortuneCard, GameState } from "./types";

/** Player "a" lands on fortune tile 3 (from 0, roll 1+2) with a one-card deck. */
function draw(effect: FortuneCard["effect"], opts: Parameters<typeof setup>[1] = {}, players = 2, edit?: (d: GameState) => void) {
  let s = setup(game(players, { deck: card(effect) }), { at: 0, dice: [1, 2], ...opts });
  if (edit) s = patch(s, edit);
  return roll(s);
}

describe("fortune", () => {
  it("emits fortuneDrawn and gains cash", () => {
    const { state, events } = draw({ type: "gainCash", amount: 300_000 });
    expect(events[2]).toMatchObject({ type: "fortuneDrawn", playerId: "a", card: { id: "t" } });
    expect(state.players[0]!.cash).toBe(2_300_000);
    expect(state.current).toBe(1);
  });

  it("pays cash to the bank", () => {
    const { state, events } = draw({ type: "payCash", amount: 100_000 });
    expect(events).toContainEqual({ type: "cashChanged", playerId: "a", delta: -100_000, reason: "fortune" });
    expect(state.players[0]!.cash).toBe(1_900_000);
  });

  it("collectFromEach takes what each rival can pay", () => {
    const { state } = draw({ type: "collectFromEach", amount: 50_000 }, {}, 3, (d) => {
      d.players[1]!.cash = 20_000;
    });
    expect(state.players.map((p) => p.cash)).toEqual([2_070_000, 0, 1_950_000]);
    expect(state.players[1]!.bankrupt).toBe(false);
  });

  it("payEach pays every live rival", () => {
    const { state } = draw({ type: "payEach", amount: 30_000 }, {}, 4, (d) => {
      d.players[3]!.bankrupt = true;
    });
    expect(state.players.map((p) => p.cash)).toEqual([1_940_000, 2_030_000, 2_030_000, 2_000_000]);
  });

  it("moveTo start with salary pays salary + bonus", () => {
    const { state, events } = draw({ type: "moveTo", tile: 0, collectSalary: true });
    expect(events[3]).toMatchObject({ type: "moved", from: 3, to: 0, teleport: true, passedStart: true });
    expect(state.players[0]).toMatchObject({ position: 0, cash: 2_500_000 });
  });

  it("moveTo without salary pays nothing; forward moveTo resolves the tile", () => {
    expect(draw({ type: "moveTo", tile: 0, collectSalary: false }).state.players[0]!.cash).toBe(2_000_000);
    expect(draw({ type: "moveTo", tile: 10, collectSalary: true }).state.phase).toMatchObject({ type: "awaitBuild", tile: 10 });
    expect(draw({ type: "moveTo", tile: 99, collectSalary: true }).state.players[0]!.position).toBe(3);
  });

  it("moveSteps forwards and backwards (backwards over start pays nothing)", () => {
    expect(draw({ type: "moveSteps", steps: 3 }).state.phase).toMatchObject({ type: "awaitBuild", tile: 6 });
    expect(draw({ type: "moveSteps", steps: -2 }).state.phase).toMatchObject({ type: "awaitBuild", tile: 1 });
    const back = draw({ type: "moveSteps", steps: -5 });
    expect(back.state.players[0]).toMatchObject({ position: 30, cash: 2_000_000 });
    expect(back.events[3]).toMatchObject({ type: "moved", steps: -5, passedStart: false });
  });

  it("chained fortune movement is bounded", () => {
    // moveSteps 0 lands on the same fortune tile forever without the depth guard.
    const { state, events } = draw({ type: "moveSteps", steps: 0 });
    expect(types(events).filter((t) => t === "fortuneDrawn").length).toBeLessThan(20);
    expect(state.current).toBe(1);
  });

  it("goToIsland", () => {
    const { state } = draw({ type: "goToIsland" }, { dice: [1, 2] });
    expect(state.players[0]).toMatchObject({ position: 8, islandTurns: 3 });
  });

  it("goToJetport flies without salary and cancels the doubles bonus", () => {
    const { state } = draw({ type: "goToJetport" }, { at: 31, dice: [2, 2] });
    expect(state.players[0]!.position).toBe(24);
    expect(state.players[0]!.cash).toBe(2_300_000); // salary from passing start with the dice only
    expect(state.current).toBe(1);
  });

  it("freeUpgrade raises the cheapest upgradable city by one level for free", () => {
    const { state, events } = draw({ type: "freeUpgrade" }, {
      props: { 1: { owner: "a", level: 3 }, 4: { owner: "a", level: 1 }, 2: { owner: "a", level: 0 }, 5: { owner: "a" } },
    });
    expect(events).toContainEqual({ type: "built", playerId: "a", tile: 2, level: 1, cost: 0 });
    expect(state.properties[2]).toMatchObject({ level: 1, value: 100_000 });
    expect(state.players[0]!.cash).toBe(2_000_000);
  });

  it("freeUpgrade does nothing without an upgradable city", () => {
    const { events } = draw({ type: "freeUpgrade" }, { props: { 1: { owner: "a", level: 3 } } });
    expect(types(events)).not.toContain("built");
  });

  it("an empty deck does nothing", () => {
    const s = patch(setup(game(), { dice: [1, 2] }), (d) => {
      d.fortuneDeck = [];
    });
    const { events } = roll(s);
    expect(types(events)).toEqual(["diceRolled", "moved", "turnEnded", "turnStarted"]);
  });

  it("the default deck is drawn via the RNG (deterministically)", () => {
    const s = setup(game(), { dice: [1, 2] });
    expect(roll(s).events).toEqual(roll(s).events);
    expect(types(roll(s).events)).toContain("fortuneDrawn");
  });
});

describe("fortune payments that cannot be afforded", () => {
  it("payCash triggers liquidation when the player owns property", () => {
    const { state } = draw({ type: "payCash", amount: 500_000 }, { cash: 0, props: { 1: { owner: "a", value: 100_000 } } });
    expect(state.phase).toEqual({ type: "awaitLiquidation", amount: 500_000, creditor: null, reason: "fortune" });
  });

  it("payEach liquidation pays recipients once settled", () => {
    let { state } = draw(
      { type: "payEach", amount: 30_000 },
      { cash: 0, props: { 1: { owner: "a", value: 200_000 } } },
      3,
    );
    expect(state.phase).toMatchObject({ type: "awaitLiquidation", amount: 60_000, reason: "payEach", recipients: ["b", "c"] });
    ({ state } = act(state, { type: "sell", playerId: "a", tile: 1 }));
    expect(state.players.map((p) => p.cash)).toEqual([40_000, 2_030_000, 2_030_000]);
  });
});
