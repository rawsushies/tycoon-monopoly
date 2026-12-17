import { describe, expect, it } from "vitest";
import { applyAction, getLegalActions } from "./engine";
import { act, game, patch, roll, setup, types } from "./testkit";

describe("rolling and movement", () => {
  it("moves by the dice total and resolves the tile", () => {
    const { state, events } = roll(setup(game(), { dice: [2, 3] }));
    expect(state.lastRoll).toEqual([2, 3]);
    expect(events[0]).toEqual({ type: "diceRolled", playerId: "a", dice: [2, 3], doubles: false });
    expect(events[1]).toEqual({ type: "moved", playerId: "a", from: 0, to: 5, steps: 5, passedStart: false, teleport: false });
    expect(state.phase).toEqual({ type: "awaitBuild", tile: 5, minLevel: 0, maxLevel: 0 });
  });

  it("pays salary when passing start", () => {
    const { state, events } = roll(setup(game(), { at: 30, dice: [1, 2], cash: 0 }));
    expect(state.players[0]!.position).toBe(1);
    expect(events).toContainEqual({ type: "salaryPaid", playerId: "a", amount: 300_000 });
    expect(state.players[0]!.cash).toBe(300_000);
  });

  it("pays salary plus landing bonus when landing on start, then ends the turn", () => {
    const { state, events } = roll(setup(game(), { at: 29, dice: [1, 2], cash: 0 }));
    expect(state.players[0]!.cash).toBe(500_000);
    expect(events).toContainEqual({ type: "cashChanged", playerId: "a", delta: 200_000, reason: "startLandingBonus" });
    expect(types(events).slice(-2)).toEqual(["turnEnded", "turnStarted"]);
    expect(state.current).toBe(1);
  });
});

describe("doubles", () => {
  it("grants an extra roll after the tile resolves", () => {
    let { state } = roll(setup(game(), { dice: [2, 2] }));
    expect(state.phase.type).toBe("awaitBuild");
    expect(state.extraRoll).toBe(true);
    ({ state } = act(state, { type: "skip", playerId: "a" }));
    expect(state.current).toBe(0);
    expect(state.phase).toEqual({ type: "awaitRoll" });
    expect(state.players[0]!.doublesInRow).toBe(1);
  });

  it("third doubles in a row sends to the island without moving", () => {
    const s = patch(setup(game(), { at: 4, dice: [1, 1] }), (d) => {
      d.players[0]!.doublesInRow = 2;
    });
    const { state, events } = roll(s);
    expect(types(events)).toEqual(["diceRolled", "moved", "sentToIsland", "turnEnded", "turnStarted"]);
    expect(events[1]).toMatchObject({ teleport: true, to: 8 });
    expect(state.players[0]).toMatchObject({ position: 8, islandTurns: 3, doublesInRow: 0 });
    expect(state.current).toBe(1);
  });

  it("resets doublesInRow at end of turn", () => {
    let { state } = roll(setup(game(), { dice: [3, 3] })); // tile 6 city
    ({ state } = act(state, { type: "skip", playerId: "a" }));
    state = setup(state, { dice: [1, 2] }); // 9
    ({ state } = roll(state));
    ({ state } = act(state, { type: "skip", playerId: "a" }));
    expect(state.current).toBe(1);
    expect(state.players[0]!.doublesInRow).toBe(0);
  });
});

describe("island", () => {
  const onIsland = (turns: number, dice: number[], cash = 2_000_000) =>
    patch(setup(game(), { at: 8, dice, cash }), (d) => {
      d.players[0]!.islandTurns = turns;
    });

  it("bail frees the player who then rolls normally (doubles count)", () => {
    const s = onIsland(3, [2, 2]);
    expect(getLegalActions(s)).toContainEqual({ type: "payBail", playerId: "a" });
    const bail = act(s, { type: "payBail", playerId: "a" });
    let state = bail.state;
    const events = bail.events;
    expect(events).toContainEqual({ type: "leftIsland", playerId: "a", how: "bail" });
    expect(state.players[0]).toMatchObject({ cash: 1_800_000, islandTurns: 0 });
    expect(state.phase).toEqual({ type: "awaitRoll" });
    ({ state } = roll(state)); // 8 + 4 = 12
    expect(state.players[0]!.position).toBe(12);
    expect(state.extraRoll).toBe(true);
  });

  it("bail is not offered when unaffordable", () => {
    const s = onIsland(3, [1, 2], 100_000);
    expect(getLegalActions(s)).toEqual([{ type: "roll", playerId: "a" }]);
    expect(applyAction(s, { type: "payBail", playerId: "a" }).ok).toBe(false);
  });

  it("non-doubles: stay and count down; the last one is 'served'", () => {
    let { state, events } = roll(onIsland(3, [1, 2]));
    expect(state.players[0]).toMatchObject({ position: 8, islandTurns: 2 });
    expect(types(events)).not.toContain("leftIsland");
    expect(state.current).toBe(1);
    ({ state, events } = roll(onIsland(1, [1, 2])));
    expect(events).toContainEqual({ type: "leftIsland", playerId: "a", how: "served" });
    expect(state.players[0]!.islandTurns).toBe(0);
  });

  it("doubles escape and move, without an extra roll", () => {
    const escaped = roll(onIsland(2, [3, 3]));
    let state = escaped.state;
    const events = escaped.events;
    expect(events).toContainEqual({ type: "leftIsland", playerId: "a", how: "doubles" });
    expect(state.players[0]).toMatchObject({ position: 14, islandTurns: 0 });
    expect(state.extraRoll).toBe(false);
    ({ state } = act(state, { type: "skip", playerId: "a" }));
    expect(state.current).toBe(1);
  });

  it("landing on the island tile cancels the doubles bonus", () => {
    const { state, events } = roll(setup(game(), { at: 4, dice: [2, 2] }));
    expect(types(events)).toContain("sentToIsland");
    expect(types(events)).toEqual(["diceRolled", "moved", "sentToIsland", "turnEnded", "turnStarted"]);
    expect(state.players[0]!.islandTurns).toBe(3);
  });
});

describe("jetport", () => {
  it("a turn starting on the jetport requires a jet target", () => {
    let { state } = roll(setup(game(), { dice: [3, 4] })); // a → 7
    state = patch(state, (d) => {
      d.players[1]!.position = 24;
    });
    ({ state } = act(state, { type: "skip", playerId: "a" }));
    expect(state.phase).toEqual({ type: "awaitJetTarget" });
    const legal = getLegalActions(state);
    expect(legal).toHaveLength(31);
    expect(legal).not.toContainEqual({ type: "jet", playerId: "b", tile: 24 });
    expect(applyAction(state, { type: "jet", playerId: "b", tile: 24 }).ok).toBe(false);
    expect(applyAction(state, { type: "roll", playerId: "b" }).ok).toBe(false);
  });

  const onJet = () =>
    patch(game(), (d) => {
      d.players[0]!.position = 24;
      d.phase = { type: "awaitJetTarget" };
    });

  it("jetting past start pays salary and resolves the target tile", () => {
    const { state, events } = act(onJet(), { type: "jet", playerId: "a", tile: 2 });
    expect(events[0]).toEqual({ type: "moved", playerId: "a", from: 24, to: 2, steps: 10, passedStart: true, teleport: true });
    expect(events).toContainEqual({ type: "salaryPaid", playerId: "a", amount: 300_000 });
    expect(state.phase).toMatchObject({ type: "awaitBuild", tile: 2 });
  });

  it("jetting forward pays nothing; jetting to start pays the bonus too", () => {
    let { state } = act(onJet(), { type: "jet", playerId: "a", tile: 30 });
    expect(state.players[0]!.cash).toBe(2_000_000);
    ({ state } = act(onJet(), { type: "jet", playerId: "a", tile: 0 }));
    expect(state.players[0]!.cash).toBe(2_500_000);
    expect(state.current).toBe(1);
  });
});

describe("roll bias & luck charges", () => {
  it("biased rolls are illegal without luck (strength 0 or no charges)", () => {
    const s = setup(game(), { dice: [1, 1] });
    expect(s.players.map((p) => p.luckCharges)).toEqual([0, 0]);
    expect(getLegalActions(s)).toEqual([{ type: "roll", playerId: "a" }]);
    expect(applyAction(s, { type: "roll", playerId: "a", bias: "high" }).ok).toBe(false);
    // Charges but strength 0: luck is switched off.
    const off = setup(game(2, { balance: { luckCharges: 3 } }), { dice: [1, 1] });
    expect(off.players[0]!.luckCharges).toBe(3);
    expect(getLegalActions(off)).toEqual([{ type: "roll", playerId: "a" }]);
    expect(applyAction(off, { type: "roll", playerId: "a", bias: "odd" }).ok).toBe(false);
    // Strength but no charges left.
    const empty = setup(game(2, { balance: { rollBiasStrength: 1 } }), { dice: [1, 1] });
    expect(getLegalActions(empty)).toHaveLength(1);
    expect(applyAction(empty, { type: "roll", playerId: "a", bias: "odd" }).ok).toBe(false);
  });

  it("createGame hands out luckCharges from the balance", () => {
    expect(game(3, { balance: { luckCharges: 2 } }).players.map((p) => p.luckCharges)).toEqual([2, 2, 2]);
  });

  it("re-rolls a mismatching total with strength 1, lists biased rolls and spends a charge", () => {
    const s = setup(game(2, { balance: { rollBiasStrength: 1, luckCharges: 2 } }), { dice: [1, 1] });
    expect(getLegalActions(s)).toHaveLength(5);
    const { state: r, events } = act(s, { type: "roll", playerId: "a", bias: "high" });
    expect(r.lastRoll).not.toEqual([1, 1]);
    expect(events[0]).toEqual({ type: "luckUsed", playerId: "a", bias: "high", remaining: 1 });
    expect(events[1]!.type).toBe("diceRolled");
    expect(r.players[0]!.luckCharges).toBe(1);
    // A matching total is kept (and still spends the charge).
    const low = act(s, { type: "roll", playerId: "a", bias: "low" }).state;
    expect(low.lastRoll).toEqual([1, 1]);
    expect(low.players[0]!.luckCharges).toBe(1);
    // An unbiased roll keeps the charges.
    expect(roll(s).state.players[0]!.luckCharges).toBe(2);
    for (const bias of ["odd", "even"] as const) expect(applyAction(s, { type: "roll", playerId: "a", bias }).ok).toBe(true);
    expect(applyAction(s, { type: "roll", playerId: "a", bias: "weird" as never }).ok).toBe(false);
  });

  it("the last charge disables biased rolls", () => {
    const s = setup(game(2, { balance: { rollBiasStrength: 0.5, luckCharges: 1 } }), { dice: [3, 4] });
    const { state, events } = act(s, { type: "roll", playerId: "a", bias: "odd" });
    expect(events).toContainEqual({ type: "luckUsed", playerId: "a", bias: "odd", remaining: 0 });
    const next = patch(state, (d) => {
      d.current = 0;
      d.phase = { type: "awaitRoll" };
    });
    expect(getLegalActions(next)).toEqual([{ type: "roll", playerId: "a" }]);
    expect(applyAction(next, { type: "roll", playerId: "a", bias: "odd" }).ok).toBe(false);
  });
});
