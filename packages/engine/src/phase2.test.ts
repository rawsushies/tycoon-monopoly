/** Phase 2 rules: per-player-count balance, toll escalation, underdog salary, start upgrade, line monopoly, resort takeover. */
import { testBalance } from "@dd/content/testing";
import { describe, expect, it } from "vitest";
import { mergeBalance, tollEscalation } from "./balance";
import { getLegalActions, tollFor } from "./engine";
import { act, game, patch, roll, setup } from "./testkit";
import type { PlayerId } from "./types";

const own = (owner: PlayerId, ...tiles: number[]) => Object.fromEntries(tiles.map((t) => [t, { owner }]));

describe("byPlayerCount", () => {
  const balance = { byPlayerCount: { 2: { groupMonopolyCount: 2, salary: 123 }, 4: { turnLimit: 25 } } };

  it("createGame merges the override for the player count; state.balance is flat", () => {
    const two = game(2, { balance });
    expect(two.balance.groupMonopolyCount).toBe(2);
    expect(two.balance.salary).toBe(123);
    expect(two.balance.turnLimit).toBe(testBalance.turnLimit);
    expect(two.balance).not.toHaveProperty("byPlayerCount");
    const three = game(3, { balance });
    expect(three.balance.groupMonopolyCount).toBe(testBalance.groupMonopolyCount);
    expect(three.balance.salary).toBe(testBalance.salary);
    expect(game(4, { balance }).balance.turnLimit).toBe(25);
  });

  it("mergeBalance is a no-op without an override and never mutates its input", () => {
    const base = Object.freeze({ ...testBalance, byPlayerCount: Object.freeze({ 3: Object.freeze({ bail: 1 }) }) });
    expect(mergeBalance(base, 2)).toEqual(testBalance);
    expect(mergeBalance(base, 3)).toEqual({ ...testBalance, bail: 1 });
  });
});

describe("late toll escalation", () => {
  it("multiplies tolls from startRound on: 1 + perRound × (round − startRound + 1)", () => {
    const b = { ...testBalance, lateTollEscalation: { startRound: 10, perRound: 0.1 } };
    expect(tollEscalation(b, 9)).toBe(1);
    expect(tollEscalation(b, 10)).toBeCloseTo(1.1);
    expect(tollEscalation(b, 12)).toBeCloseTo(1.3);
    expect(tollEscalation(testBalance, 30)).toBe(1);
  });

  it("applies to city and resort tolls (after the gala), rounded once", () => {
    const base = patch(game(2, { balance: { lateTollEscalation: { startRound: 10, perRound: 0.1 } } }), (d) => {
      d.properties[1] = { owner: "b", level: 1, value: 150_000 };
      d.properties[5] = { owner: "b", level: 0, value: 200_000 };
      d.galaTile = 1;
    });
    const at = (round: number) => patch(base, (d) => void (d.round = round));
    expect([tollFor(at(9), 1), tollFor(at(9), 5)]).toEqual([120_000, 100_000]);
    expect([tollFor(at(12), 1), tollFor(at(12), 5)]).toEqual([156_000, 130_000]);
  });

  it("the escalated toll is what a visitor pays", () => {
    let s = game(2, { balance: { lateTollEscalation: { startRound: 1, perRound: 0.5 } } });
    s = setup(s, { at: 0, dice: [1, 3], props: { 4: { owner: "b", level: 1, value: 1 } } });
    const { events } = roll(s);
    // 130K × 0.6 × 1.5
    expect(events).toContainEqual({ type: "tollPaid", from: "a", to: "b", tile: 4, amount: 117_000 });
  });
});

describe("underdog salary", () => {
  const passStart = (cashA: number, cashB: number, mult = 1.5) => {
    const s = patch(game(2, { balance: { underdogSalaryMultiplier: mult } }), (d) => {
      d.players[1]!.cash = cashB;
    });
    return roll(setup(s, { at: 30, dice: [1, 2], cash: cashA })).events;
  };

  it("the strictly poorest live player gets salary × multiplier (bonus as a separate cash change)", () => {
    const events = passStart(1_000_000, 2_000_000);
    expect(events).toContainEqual({ type: "salaryPaid", playerId: "a", amount: 300_000 });
    expect(events).toContainEqual({ type: "cashChanged", playerId: "a", delta: 150_000, reason: "underdogSalary" });
  });

  it("no bonus for the leader, on a tie, or with multiplier 1", () => {
    for (const events of [passStart(2_000_000, 1_000_000), passStart(1_500_000, 1_500_000), passStart(1_000_000, 2_000_000, 1)]) {
      expect(events).toContainEqual({ type: "salaryPaid", playerId: "a", amount: 300_000 });
      expect(events.some((e) => e.type === "cashChanged" && e.reason === "underdogSalary")).toBe(false);
    }
  });

  it("bankrupt players don't count as the poorest", () => {
    const s = patch(game(3, { balance: { underdogSalaryMultiplier: 2 } }), (d) => {
      d.players[1]!.cash = 3_000_000;
      d.players[2]!.bankrupt = true;
      d.players[2]!.cash = 0;
    });
    const { events } = roll(setup(s, { at: 30, dice: [1, 2], cash: 1_000_000 }));
    expect(events).toContainEqual({ type: "cashChanged", playerId: "a", delta: 300_000, reason: "underdogSalary" });
  });
});

describe("start landing free upgrade", () => {
  const props = {
    1: { owner: "a", level: 1, value: 150_000 },
    9: { owner: "a", level: 1, value: 270_000 },
    2: { owner: "a", level: 3, value: 440_000 },
  };

  it("landing exactly on start upgrades the most developed city below the tower (ties → pricier)", () => {
    const s = setup(game(2, { balance: { startLandingFreeUpgrade: true } }), { at: 28, dice: [1, 3], props });
    const { state, events } = roll(s);
    expect(events).toContainEqual({ type: "built", playerId: "a", tile: 9, level: 2, cost: 0 });
    expect(state.properties[9]).toEqual({ owner: "a", level: 2, value: 270_000 });
    expect(state.properties[2]!.level).toBe(3);
  });

  it("passing start, or the flag being off, upgrades nothing", () => {
    const pass = roll(setup(game(2, { balance: { startLandingFreeUpgrade: true } }), { at: 28, dice: [2, 3], props })).events;
    const off = roll(setup(game(2), { at: 28, dice: [1, 3], props })).events;
    for (const events of [pass, off]) expect(events.some((e) => e.type === "built")).toBe(false);
  });

  it("jetting to start also triggers it", () => {
    const s = setup(game(2, { balance: { startLandingFreeUpgrade: true } }), { at: 24, props });
    const jet = patch(s, (d) => void (d.phase = { type: "awaitJetTarget" }));
    expect(act(jet, { type: "jet", playerId: "a", tile: 0 }).events).toContainEqual({
      type: "built",
      playerId: "a",
      tile: 9,
      level: 2,
      cost: 0,
    });
  });
});

describe("line monopoly (cities only)", () => {
  const board = { ...own("a", 1, 2, 4, 6), 5: { owner: "b" as PlayerId, value: 200_000 } };

  it("a rival resort no longer blocks the side", () => {
    const s = roll(setup(game(2, { balance: { lineMonopolyCitiesOnly: true } }), { at: 3, dice: [1, 3], props: board })).state;
    expect(act(s, { type: "build", playerId: "a", level: 0 }).state.winner).toEqual({ playerId: "a", reason: "lineMonopoly" });
  });

  it("with the Phase 1 rule the resort is still required", () => {
    const s = roll(setup(game(2), { at: 3, dice: [1, 3], props: board })).state;
    expect(act(s, { type: "build", playerId: "a", level: 0 }).state.winner).toBeNull();
  });
});

describe("resort takeover", () => {
  const land = (balance: object) =>
    roll(setup(game(2, { balance }), { at: 0, dice: [2, 3], props: { 5: { owner: "b", value: 200_000 } } })).state;

  it("is offered at resortTakeoverMultiplier × value and moves ownership", () => {
    const s = land({ resortTakeoverMultiplier: 3 });
    expect(s.phase).toEqual({ type: "awaitTakeover", tile: 5, price: 600_000 });
    expect(getLegalActions(s).map((a) => a.type)).toEqual(["takeover", "skip"]);
    const { state, events } = act(s, { type: "takeover", playerId: "a" });
    expect(events).toContainEqual({ type: "takenOver", playerId: "a", from: "b", tile: 5, price: 600_000 });
    expect(state.properties[5]!.owner).toBe("a");
    expect(state.current).toBe(1); // resorts have nothing to build
  });

  it("is not offered when the multiplier is absent", () => {
    expect(land({}).current).toBe(1);
  });
});

describe("group monopoly by city count", () => {
  // peach (4, 6, 7) + lilac (12, 14, 15) = 6 cities in two complete groups.
  it("complete groups holding ≥ groupMonopolyMinCities cities win", () => {
    const s = roll(setup(game(2, { balance: { groupMonopolyMinCities: 6 } }), { at: 10, dice: [2, 3], props: own("a", 4, 6, 7, 12, 14) })).state;
    expect(act(s, { type: "build", playerId: "a", level: 0 }).state.winner).toEqual({ playerId: "a", reason: "groupMonopoly" });
  });

  it("fewer cities (mint 2 + sky 2 = 4) don't, and without the field two groups never do", () => {
    const four = roll(setup(game(2, { balance: { groupMonopolyMinCities: 6 } }), { at: 7, dice: [1, 2], props: own("a", 1, 2, 9) })).state;
    expect(act(four, { type: "build", playerId: "a", level: 0 }).state.winner).toBeNull();
    const off = roll(setup(game(2), { at: 10, dice: [2, 3], props: own("a", 4, 6, 7, 12, 14) })).state;
    expect(act(off, { type: "build", playerId: "a", level: 0 }).state.winner).toBeNull();
  });
});

describe("line monopoly with lineMonopolyMinTiles", () => {
  it("5 of the 6 lots on a side win (resort counted)", () => {
    // a owns 1, 2, 4, 5 (resort); b owns 7; a buys 6 → 5 of 6.
    const props = { ...own("a", 1, 2, 4, 5), 7: { owner: "b" as PlayerId, value: 150_000 } };
    const s = roll(setup(game(2, { balance: { lineMonopolyMinTiles: 5 } }), { at: 3, dice: [1, 2], props })).state;
    expect(act(s, { type: "build", playerId: "a", level: 0 }).state.winner).toEqual({ playerId: "a", reason: "lineMonopoly" });
  });

  it("4 of 6 is not enough", () => {
    const props = { ...own("a", 1, 2, 5), 7: { owner: "b" as PlayerId, value: 150_000 } };
    const s = roll(setup(game(2, { balance: { lineMonopolyMinTiles: 5 } }), { at: 3, dice: [1, 2], props })).state;
    expect(act(s, { type: "build", playerId: "a", level: 0 }).state.winner).toBeNull();
  });
});
