import type { Action, BotLevel, GameState, Phase } from "@dd/engine";
import { describe, expect, it } from "vitest";
import { botDelayMs, chooseAction, makeRng } from "./index";
import { luckKeepValue, makeCtx } from "./policy";
import { buildPhase, legalFor, makeState } from "./testFixtures";

const LEVELS: BotLevel[] = ["easy", "normal", "hard"];

function choose(state: GameState, level: BotLevel, seed = 1): Action {
  const legal = legalFor(state);
  const a = chooseAction(state, legal, { level, rng: makeRng(seed) });
  expect(legal).toContain(a);
  return a;
}

/** One fixture per phase type. */
function phaseFixtures(): Record<string, GameState> {
  const owned = { 1: [0, 1], 31: [0, 3], 20: [1, 2], 9: [2, 4], 13: [1, 0] } as const;
  const own = owned as unknown as Record<number, [number, number]>;
  const withPhase = (phase: Phase, extra: Parameters<typeof makeState>[0] = {}): GameState =>
    makeState({ owned: own, phase, ...extra });
  const base = makeState({ owned: own, players: [{ position: 4 }, {}, {}, {}] });
  return {
    roll: withPhase({ type: "awaitRoll" }),
    island: withPhase(
      { type: "awaitRoll" },
      { players: [{ position: 8, islandTurns: 2 }, {}, {}] },
    ),
    buildUnowned: { ...base, phase: buildPhase(base, 4) },
    buildOwn: withPhase(
      { type: "awaitBuild", tile: 1, minLevel: 2, maxLevel: 3 },
      { players: [{ position: 1 }, {}, {}, {}] },
    ),
    landmark: withPhase(
      { type: "awaitBuild", tile: 31, minLevel: 4, maxLevel: 4 },
      { players: [{ position: 31 }, {}, {}, {}] },
    ),
    takeover: withPhase(
      { type: "awaitTakeover", tile: 20, price: 1_200_000 },
      { players: [{ position: 20 }, {}, {}, {}] },
    ),
    jet: withPhase({ type: "awaitJetTarget" }, { players: [{ position: 24 }, {}, {}, {}] }),
    gala: withPhase({ type: "awaitGalaTarget" }, { players: [{ position: 16 }, {}, {}, {}] }),
    liquidation: withPhase(
      { type: "awaitLiquidation", amount: 900_000, creditor: "p2" },
      { players: [{ position: 9, cash: 100_000 }, {}, {}, {}] },
    ),
  };
}

describe("chooseAction — legality", () => {
  for (const [name, state] of Object.entries(phaseFixtures())) {
    for (const level of LEVELS) {
      it(`${level} returns a legal action in ${name}`, () => {
        for (let seed = 1; seed <= 20; seed++) choose(state, level, seed);
      });
    }
  }

  it("returns a legal action across randomised states (fuzz)", () => {
    const rng = makeRng(42);
    const phases = Object.values(phaseFixtures());
    for (let i = 0; i < 300; i++) {
      const fixture = phases[i % phases.length]!;
      const me = fixture.players[0]!;
      const state: GameState = {
        ...fixture,
        players: [{ ...me, cash: Math.floor(rng() * 4_000_000) }, ...fixture.players.slice(1)],
      };
      const legal = legalFor(state);
      for (const level of LEVELS)
        expect(legal).toContain(chooseAction(state, legal, { level, rng }));
    }
  });

  it("handles single-action and empty lists", () => {
    const s = makeState();
    const only: Action = { type: "roll", playerId: "p0" };
    expect(chooseAction(s, [only])).toBe(only);
    expect(() => chooseAction(s, [])).toThrow();
  });

  it("is deterministic without an rng (derived from state.rng)", () => {
    const s = phaseFixtures().jet!;
    const legal = legalFor(s);
    expect(chooseAction(s, legal, { level: "easy" })).toBe(
      chooseAction(s, legal, { level: "easy" }),
    );
  });

  it("accepts structurally equal actions from the caller's list", () => {
    const s = phaseFixtures().buildUnowned!;
    const legal = legalFor(s).map((a) => ({ ...a }));
    expect(legal).toContain(chooseAction(s, legal, { level: "normal" }));
  });

  it("uses the player's botLevel when no level is given", () => {
    const s = phaseFixtures().roll!;
    expect(chooseAction(s, legalFor(s)).type).toBe("roll");
  });
});

describe("cash reserve", () => {
  it("normal scales its reserve with the biggest rival toll", () => {
    const poor = makeCtx(makeState(), "normal", Math.random);
    const scary = makeCtx(makeState({ owned: { 31: [1, 4] } }), "normal", Math.random);
    expect(scary.reserve).toBeGreaterThan(poor.reserve);
    expect(scary.reserve).toBeCloseTo(0.8 * 1_800_000);
  });

  it("normal skips a purchase that would break the reserve, buys the max level when rich", () => {
    const tight = makeState({
      owned: { 31: [1, 4] },
      players: [{ position: 1, cash: 1_500_000 }, {}, {}, {}],
    });
    expect(choose({ ...tight, phase: buildPhase(tight, 1) }, "normal").type).toBe("skip");

    const rich = makeState({
      owned: { 31: [1, 4] },
      players: [{ position: 1, cash: 3_000_000 }, {}, {}, {}],
    });
    expect(choose({ ...rich, phase: buildPhase(rich, 1) }, "normal")).toMatchObject({
      type: "build",
      level: 2,
    });
  });

  it("easy never spends below its reserve when a big toll is in reach", () => {
    // Rival landmark on Petal Path (12), 11 steps from tile 1: toll 840K → easy reserve 420K.
    const s = makeState({
      owned: { 12: [1, 4] },
      players: [{ position: 1, cash: 500_000 }, {}, {}, {}],
    });
    const state = { ...s, phase: buildPhase(s, 1) };
    for (let seed = 1; seed <= 50; seed++) expect(choose(state, "easy", seed).type).toBe("skip");

    const richer = {
      ...state,
      players: [{ ...s.players[0]!, cash: 700_000 }, ...s.players.slice(1)],
    };
    const costs = [100_000, 150_000, 250_000];
    for (let seed = 1; seed <= 50; seed++) {
      const a = choose(richer, "easy", seed);
      if (a.type === "build") expect(700_000 - costs[a.level]!).toBeGreaterThanOrEqual(420_000);
    }
  });

  it("hard looks at the next roll: skips a buy that would make a reachable landmark toll fatal", () => {
    // Rival landmark on Kite Crescent (10, toll 760K), 9 steps from tile 1. Cash 800K.
    const danger = makeState({
      owned: { 10: [1, 4] },
      players: [{ position: 1, cash: 800_000 }, {}, {}, {}],
    });
    expect(choose({ ...danger, phase: buildPhase(danger, 1) }, "hard").type).toBe("skip");
    // Normal (reserve = 0.8 × max toll) happily buys in the same spot.
    expect(choose({ ...danger, phase: buildPhase(danger, 1) }, "normal").type).toBe("build");

    // Same toll, but out of reach of the next roll: hard buys.
    const safe = makeState({
      owned: { 25: [1, 4] },
      players: [{ position: 1, cash: 800_000 }, {}, {}, {}],
    });
    expect(choose({ ...safe, phase: buildPhase(safe, 1) }, "hard").type).toBe("build");
  });

  it("buys a game-winning tile even below the reserve", () => {
    const s = makeState({
      owned: { 1: [0, 0], 2: [0, 0], 9: [0, 0], 10: [0, 0], 17: [0, 0], 31: [1, 4] },
      players: [{ position: 18, cash: 300_000 }, {}, {}, {}],
    });
    for (const level of ["normal", "hard"] as const) {
      expect(choose({ ...s, phase: buildPhase(s, 18) }, level)).toMatchObject({
        type: "build",
        level: 0,
      });
    }
  });
});

describe("takeover", () => {
  // p0 owns Sprout Street (1); p1 owns Clover Court (2) at level 1 → taking it completes mint.
  const completing = makeState({
    owned: { 1: [0, 0], 2: [1, 1] },
    players: [{ position: 2, cash: 600_000 }, {}, {}, {}],
    phase: { type: "awaitTakeover", tile: 2, price: 330_000 },
  });

  it("normal and hard take over to complete a colour group", () => {
    expect(choose(completing, "normal").type).toBe("takeover");
    expect(choose(completing, "hard").type).toBe("takeover");
  });

  it("normal skips a pricey non-strategic takeover", () => {
    const s = makeState({
      owned: { 20: [1, 1] },
      players: [{ position: 20, cash: 1_200_000 }, {}, {}, {}],
      phase: { type: "awaitTakeover", tile: 20, price: 900_000 },
    });
    expect(choose(s, "normal").type).toBe("skip");
    expect(choose(s, "hard").type).toBe("skip");
  });

  it("normal blocks a rival one tile away from a line monopoly", () => {
    const s = makeState({
      owned: { 1: [1, 0], 2: [1, 0], 4: [1, 0], 5: [1, 0], 6: [1, 1] },
      players: [{ position: 6, cash: 1_000_000 }, {}, {}, {}],
      phase: { type: "awaitTakeover", tile: 6, price: 420_000 },
    });
    expect(choose(s, "normal").type).toBe("takeover");
    expect(choose(s, "hard").type).toBe("takeover");
  });

  it("easy only takes over while keeping its reserve", () => {
    const s = {
      ...completing,
      players: [{ ...completing.players[0]!, cash: 350_000 }, ...completing.players.slice(1)],
    };
    for (let seed = 1; seed <= 30; seed++) expect(choose(s, "easy", seed).type).toBe("skip");
  });
});

describe("liquidation", () => {
  const debt = (owned: Record<number, [number, number]>, cash = 100_000): GameState =>
    makeState({
      owned,
      players: [{ position: 9, cash }, {}, {}, {}],
      phase: { type: "awaitLiquidation", amount: 900_000, creditor: "p1" },
    });

  it("sells the lowest-value property first", () => {
    const s = debt({ 1: [0, 0], 31: [0, 2], 17: [0, 0] });
    expect(choose(s, "normal")).toMatchObject({ type: "sell", tile: 1 });
  });

  it("keeps members of a completed colour group over a cheaper-looking loner", () => {
    // Mint (1, 2) is complete; Petal Path (12) is a lone lilac — sell it first despite its higher value.
    const s = debt({ 1: [0, 0], 2: [0, 0], 12: [0, 0] });
    expect(choose(s, "normal")).toMatchObject({ type: "sell", tile: 12 });
  });

  it("never declares bankruptcy while something can be sold", () => {
    const s = debt({ 1: [0, 0] }, 0);
    for (const level of LEVELS)
      for (let seed = 1; seed <= 20; seed++) expect(choose(s, level, seed).type).toBe("sell");
  });

  it("declares bankruptcy when nothing is left to sell", () => {
    const s = debt({}, 0);
    for (const level of LEVELS) expect(choose(s, level).type).toBe("declareBankruptcy");
  });

  it("hard prefers one sale that clears the debt over selling several", () => {
    // Short by 300K: the three cheap side-0 tiles only raise 170K, so the royal city must go anyway —
    // hard sees that and sells just it; normal starts with the cheapest tile.
    const s = makeState({
      owned: { 1: [0, 0], 2: [0, 0], 4: [0, 0], 31: [0, 2] },
      players: [{ position: 9, cash: 600_000 }, {}, {}, {}],
      phase: { type: "awaitLiquidation", amount: 900_000, creditor: "p1" },
    });
    expect(choose(s, "hard")).toMatchObject({ type: "sell", tile: 31 });
    expect(choose(s, "normal")).not.toMatchObject({ tile: 31 });
  });
});

describe("jet, gala, roll", () => {
  it("normal and hard jet to the tile that wins the game", () => {
    const s = makeState({
      owned: { 1: [0, 0], 2: [0, 0], 9: [0, 0], 10: [0, 0], 17: [0, 0] },
      players: [{ position: 24, cash: 1_000_000 }, {}, {}, {}],
      phase: { type: "awaitJetTarget" },
    });
    expect(choose(s, "normal")).toMatchObject({ type: "jet", tile: 18 });
    expect(choose(s, "hard")).toMatchObject({ type: "jet", tile: 18 });
  });

  it("never jets onto a rival toll it cannot pay", () => {
    const s = makeState({
      owned: { 28: [1, 4], 30: [1, 4], 31: [1, 4], 2: [2, 4] },
      players: [{ position: 24, cash: 400_000 }, {}, {}, {}],
      phase: { type: "awaitJetTarget" },
    });
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 10; seed++) {
        const a = choose(s, level, seed);
        expect(a.type).toBe("jet");
        if (a.type === "jet") expect([28, 30, 31, 2]).not.toContain(a.tile);
      }
    }
  });

  it("normal hosts the gala on its highest-toll city", () => {
    const s = makeState({
      owned: { 1: [0, 0], 31: [0, 3], 20: [0, 1] },
      players: [{ position: 16 }, {}, {}, {}],
      phase: { type: "awaitGalaTarget" },
    });
    expect(choose(s, "normal")).toMatchObject({ type: "gala", tile: 31 });
    expect(choose(s, "hard").type).toBe("gala");
    expect(choose(s, "easy").type).toBe("gala");
  });

  it("only pays bail when it can afford it comfortably", () => {
    const broke = makeState({
      players: [{ position: 8, islandTurns: 2, cash: 250_000 }, {}, {}, {}],
    });
    for (const level of LEVELS) expect(choose(broke, level).type).toBe("roll");
    const rich = makeState({
      round: 2,
      players: [{ position: 8, islandTurns: 2, cash: 3_000_000 }, {}, {}, {}],
    });
    expect(choose(rich, "normal").type).toBe("payBail");
  });

  const luckLegal: Action[] = [
    { type: "roll", playerId: "p0" },
    ...(["odd", "even", "low", "high"] as const).map((bias): Action => ({
      type: "roll",
      playerId: "p0",
      bias,
    })),
  ];
  const withLuck = (st: ReturnType<typeof makeState>) => ({
    ...st,
    balance: { ...st.balance, rollBiasStrength: 0.5, luckCharges: 3 },
  });

  it("spends a luck charge to dodge a ruinous toll zone, biased away from it", () => {
    const s = withLuck(
      makeState({
        // Rival landmarks on the even-step tiles 2, 4, 6 from start: "low"/"even" are the worst biases.
        owned: { 2: [1, 4], 4: [1, 4], 5: [1, 0], 6: [1, 4] },
        players: [{ position: 0, cash: 450_000, luckCharges: 3 }, {}, {}, {}],
      }),
    );
    for (const level of ["normal", "hard"] as const) {
      const a = chooseAction(s, luckLegal, { level });
      expect(a.type).toBe("roll");
      if (a.type === "roll") expect(["odd", "high"]).toContain(a.bias);
    }
  });

  it("keeps its luck charges when nothing much is at stake", () => {
    const s = withLuck(makeState({ players: [{ position: 0, luckCharges: 3 }, {}, {}, {}] }));
    for (const level of ["normal", "hard"] as const) {
      const a = chooseAction(s, luckLegal, { level });
      expect(a).toEqual({ type: "roll", playerId: "p0" });
    }
  });

  it("spends a charge to reach a game-winning tile", () => {
    // p0 owns all of mint, peach and sky except Kite Crescent (10): 9 steps away from tile 1.
    const s = withLuck(
      makeState({
        owned: { 1: [0, 0], 2: [0, 0], 4: [0, 0], 6: [0, 0], 7: [0, 0], 9: [0, 0] },
        players: [{ position: 1, luckCharges: 1 }, {}, {}, {}],
      }),
    );
    for (const level of ["normal", "hard"] as const) {
      const a = chooseAction(s, luckLegal, { level });
      expect(a.type === "roll" && a.bias).toBeTruthy();
      if (a.type === "roll") expect(["odd", "high"]).toContain(a.bias);
    }
  });
});

describe("luck charge valuation", () => {
  it("hard values a charge less as rounds run out relative to charges; normal stays strict", () => {
    const at = (round: number, luckCharges: number) =>
      makeState({ round, players: [{ luckCharges }, {}, {}, {}] });
    const hard = (round: number, charges: number) => luckKeepValue(makeCtx(at(round, charges), "hard", () => 0.5));
    expect(hard(5, 1)).toBeGreaterThan(hard(28, 1));
    expect(hard(20, 3)).toBeLessThan(hard(20, 1));
    expect(hard(30, 3)).toBeGreaterThan(0);
    const normal = luckKeepValue(makeCtx(at(5, 3), "normal", () => 0.5));
    expect(normal).toBeGreaterThan(hard(5, 3));
  });
});

describe("botDelayMs", () => {
  it("gives a short, level-dependent delay", () => {
    for (const level of LEVELS) {
      expect(botDelayMs(level)).toBeGreaterThanOrEqual(500);
      expect(botDelayMs(level)).toBeLessThanOrEqual(900);
    }
  });
});
