import { describe, expect, it } from "vitest";
import { applyAction, getLegalActions } from "./engine";
import { act, game, patch, roll, setup, types } from "./testkit";

/** "a" lands on b's villa at tile 4 (toll 182K). */
const debtor = (cash: number, props: Parameters<typeof setup>[1]["props"] = {}, players = 2) =>
  roll(setup(game(players), { at: 0, dice: [1, 3], cash, props: { 4: { owner: "b", level: 2, value: 325_000 }, ...props } }));

describe("liquidation", () => {
  it("enters liquidation when the toll exceeds cash", () => {
    const { state, events } = debtor(10_000, { 1: { owner: "a", value: 100_000 }, 2: { owner: "a", value: 110_000 } });
    expect(types(events)).not.toContain("tollPaid");
    expect(state.phase).toEqual({ type: "awaitLiquidation", amount: 182_000, creditor: "b", reason: "toll", tile: 4 });
    expect(getLegalActions(state)).toEqual([
      { type: "sell", playerId: "a", tile: 1 },
      { type: "sell", playerId: "a", tile: 2 },
      { type: "declareBankruptcy", playerId: "a" },
    ]);
    expect(applyAction(state, { type: "sell", playerId: "a", tile: 4 }).ok).toBe(false);
    expect(applyAction(state, { type: "roll", playerId: "a" }).ok).toBe(false);
  });

  it("selling enough pays the debt automatically and skips the takeover offer", () => {
    const s = debtor(150_000, { 2: { owner: "a", value: 110_000 } }).state;
    const { state, events } = act(s, { type: "sell", playerId: "a", tile: 2 });
    expect(events.slice(0, 2)).toEqual([
      { type: "propertySold", playerId: "a", tile: 2, amount: 55_000 },
      { type: "tollPaid", from: "a", to: "b", tile: 4, amount: 182_000 },
    ]);
    expect(state.players.map((p) => p.cash)).toEqual([23_000, 2_182_000]);
    expect(state.current).toBe(1);
    expect(state.phase).toEqual({ type: "awaitRoll" });
  });

  it("selling the gala tile clears the gala; partial sales keep liquidating", () => {
    const s = patch(debtor(0, { 1: { owner: "a", value: 100_000 }, 2: { owner: "a", value: 110_000 } }).state, (d) => {
      d.galaTile = 1;
    });
    const { state } = act(s, { type: "sell", playerId: "a", tile: 1 });
    expect(state.galaTile).toBeNull();
    expect(state.phase.type).toBe("awaitLiquidation");
    expect(state.players[0]!.cash).toBe(50_000);
  });

  it("selling everything without covering the debt bankrupts the player automatically", () => {
    const s = debtor(0, { 2: { owner: "a", value: 110_000 } }, 3).state;
    const { state, events } = act(s, { type: "sell", playerId: "a", tile: 2 });
    expect(events).toContainEqual({ type: "playerBankrupt", playerId: "a", creditor: "b" });
    expect(state.players[0]).toMatchObject({ bankrupt: true, cash: 0 });
    expect(state.players[1]!.cash).toBe(2_055_000);
    expect(state.current).toBe(1);
  });

  it("a player who owns nothing goes bankrupt immediately", () => {
    const { state, events } = debtor(10_000);
    expect(types(events)).toEqual(["diceRolled", "moved", "cashChanged", "cashChanged", "playerBankrupt", "gameOver"]);
    expect(state.winner).toEqual({ playerId: "b", reason: "bankruptcy" });
    expect(state.players[1]!.cash).toBe(2_010_000);
  });

  it("declareBankruptcy: cash to creditor, properties to the bank, gala cleared, turn ends", () => {
    const s = patch(debtor(5_000, { 1: { owner: "a", value: 100_000 } }, 3).state, (d) => {
      d.galaTile = 1;
    });
    const { state } = act(s, { type: "declareBankruptcy", playerId: "a" });
    expect(state.players[0]).toMatchObject({ bankrupt: true, cash: 0 });
    expect(state.players[1]!.cash).toBe(2_005_000);
    expect(state.properties[1]).toBeUndefined();
    expect(state.galaTile).toBeNull();
    expect(state.current).toBe(1);
    expect(state.winner).toBeNull();
  });

  it("bank debts (tax) send remaining cash to nobody", () => {
    const s = roll(setup(game(3), { at: 23, dice: [1, 3], cash: 1_000, props: { 1: { owner: "a", value: 900_000 } } })).state;
    expect(s.phase).toEqual({ type: "awaitLiquidation", amount: 90_000, creditor: null, reason: "tax" });
    const { state, events } = act(s, { type: "declareBankruptcy", playerId: "a" });
    expect(events).toContainEqual({ type: "playerBankrupt", playerId: "a", creditor: null });
    expect(state.players.map((p) => p.cash)).toEqual([0, 2_000_000, 2_000_000]);
    // Settling a tax debt by selling emits taxPaid.
    const paid = act(s, { type: "sell", playerId: "a", tile: 1 });
    expect(paid.events).toContainEqual({ type: "taxPaid", playerId: "a", amount: 90_000 });
  });

  it("a liquidation phase without a reason (external state) settles as a plain transfer", () => {
    const s = patch(game(), (d) => {
      d.properties[1] = { owner: "a", level: 0, value: 400_000 };
      d.players[0]!.cash = 0;
      d.phase = { type: "awaitLiquidation", amount: 100_000, creditor: "b" };
    });
    const { state, events } = act(s, { type: "sell", playerId: "a", tile: 1 });
    expect(events).toContainEqual({ type: "cashChanged", playerId: "b", delta: 100_000, reason: "debt" });
    expect(state.players.map((p) => p.cash)).toEqual([100_000, 2_100_000]);
  });

  it("bankrupt players are skipped forever", () => {
    let s = patch(game(3), (d) => {
      d.players[1]!.bankrupt = true;
    });
    s = setup(s, { dice: [3, 4] });
    let { state } = roll(s);
    ({ state } = act(state, { type: "skip", playerId: "a" }));
    expect(state.current).toBe(2);
  });
});
