import { describe, expect, it } from "vitest";
import { applyAction, getLegalActions } from "./engine";
import { act, game, patch, roll, setup } from "./testkit";
import type { PlayerId } from "./types";

const own = (owner: PlayerId, ...tiles: number[]) => Object.fromEntries(tiles.map((t) => [t, { owner }]));

describe("win conditions", () => {
  it("groupMonopoly: completing the 3rd colour group wins", () => {
    const s = roll(setup(game(), { at: 14, dice: [1, 3], props: own("a", 1, 2, 9, 10, 17) })).state;
    const { state, events } = act(s, { type: "build", playerId: "a", level: 0 });
    expect(state.winner).toEqual({ playerId: "a", reason: "groupMonopoly" });
    expect(state.phase).toEqual({ type: "gameOver" });
    expect(events.at(-1)).toEqual({ type: "gameOver", winner: "a", reason: "groupMonopoly" });
    expect(getLegalActions(state)).toEqual([]);
    expect(applyAction(state, { type: "roll", playerId: "b" })).toEqual({ ok: false, error: "game is over" });
  });

  it("lineMonopoly: owning every property on one side wins", () => {
    const s = roll(setup(game(), { at: 3, dice: [1, 3], props: own("a", 1, 2, 4, 5, 6) })).state;
    expect(act(s, { type: "build", playerId: "a", level: 0 }).state.winner).toEqual({ playerId: "a", reason: "lineMonopoly" });
  });

  it("resortMonopoly: owning every resort wins", () => {
    const s = roll(setup(game(), { at: 25, dice: [1, 3], props: own("a", 5, 13, 21) })).state;
    expect(act(s, { type: "build", playerId: "a", level: 0 }).state.winner).toEqual({ playerId: "a", reason: "resortMonopoly" });
  });

  it("a takeover can complete a monopoly", () => {
    const s = roll(setup(game(), { at: 3, dice: [1, 3], props: { ...own("a", 1, 2, 4, 5, 6), 7: { owner: "b", value: 150_000 } } })).state;
    expect(s.phase.type).toBe("awaitTakeover");
    expect(act(s, { type: "takeover", playerId: "a" }).state.winner).toEqual({ playerId: "a", reason: "lineMonopoly" });
  });

  it("a bankruptcy can hand a rival the win", () => {
    const s = patch(game(3), (d) => {
      d.players[2]!.bankrupt = true;
      d.properties[1] = { owner: "a", level: 0, value: 1 };
      d.phase = { type: "awaitLiquidation", amount: 100, creditor: null };
      d.players[0]!.cash = 0;
    });
    expect(act(s, { type: "declareBankruptcy", playerId: "a" }).state.winner).toEqual({ playerId: "b", reason: "bankruptcy" });
  });

  it("turnLimit: highest net worth after the last round wins", () => {
    let s = game(2, { balance: { turnLimit: 1 } });
    s = setup(s, { who: 1, dice: [3, 4] }); // b → 7
    s = patch(s, (d) => {
      d.properties[1] = { owner: "a", level: 0, value: 1 };
    });
    let { state } = roll(s);
    expect(state.round).toBe(1);
    ({ state } = act(state, { type: "skip", playerId: "b" }));
    expect(state.winner).toEqual({ playerId: "a", reason: "turnLimit" });
    expect(state.round).toBe(1);
  });

  it("turnLimit ties go to the lowest seat; earlier rounds just advance", () => {
    let s = setup(game(3, { balance: { turnLimit: 2 } }), { who: 2, dice: [3, 4] });
    let { state } = roll(s);
    ({ state } = act(state, { type: "skip", playerId: "c" }));
    expect(state.round).toBe(2);
    expect(state.winner).toBeNull();
    s = setup(state, { who: 2, dice: [3, 4] });
    ({ state } = roll(s)); // c → 14 (unowned), skip
    ({ state } = act(state, { type: "skip", playerId: "c" }));
    expect(state.winner).toEqual({ playerId: "a", reason: "turnLimit" });
  });
});
