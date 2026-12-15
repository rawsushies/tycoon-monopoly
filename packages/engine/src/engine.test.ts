import { describe, expect, it } from "vitest";
import { applyAction, getLegalActions, netWorth } from "./engine";
import { nextInt } from "./rng";
import { deepFreeze, game, patch } from "./testkit";
import type { Action, GameEvent, GameState } from "./types";

/** Play a game choosing uniformly among legal actions with a separate seeded picker. */
function playRandom(
  start: GameState,
  pickerSeed: number,
  maxSteps: number,
  onStep?: (before: GameState, action: Action, after: GameState) => void,
) {
  let s = start;
  let pick = pickerSeed >>> 0;
  const events: GameEvent[] = [];
  let steps = 0;
  while (s.phase.type !== "gameOver" && steps < maxSteps) {
    const legal = getLegalActions(s);
    const r = nextInt(pick, 0, legal.length - 1);
    pick = r.rng;
    const action = legal[r.value]!;
    const res = applyAction(s, action);
    if (!res.ok) throw new Error(`legal action rejected: ${JSON.stringify(action)}: ${res.error}`);
    onStep?.(s, action, res.state);
    events.push(...res.events);
    s = res.state;
    steps++;
  }
  return { state: s, events, steps };
}

function checkInvariants(s: GameState): void {
  for (const p of s.players) {
    expect(p.cash).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(p.cash)).toBe(true);
    if (p.bankrupt) expect(Object.values(s.properties).some((x) => x.owner === p.id)).toBe(false);
  }
  for (const [tile, prop] of Object.entries(s.properties)) {
    const owner = s.players.find((p) => p.id === prop.owner);
    expect(owner && !owner.bankrupt).toBe(true);
    const kind = s.map.tiles[Number(tile)]!.kind;
    expect(kind === "city" || kind === "resort").toBe(true);
    expect(prop.level).toBeGreaterThanOrEqual(0);
    expect(prop.level).toBeLessThanOrEqual(kind === "city" ? 4 : 0);
  }
  if (s.galaTile !== null) expect(s.properties[s.galaTile]).toBeDefined();
  expect((s.winner === null) === (s.phase.type !== "gameOver")).toBe(true);
  if (s.phase.type !== "gameOver") {
    const actor = s.players[s.current]!;
    expect(actor.bankrupt).toBe(false);
    const legal = getLegalActions(s);
    expect(legal.length).toBeGreaterThan(0);
    // Exactly one actor: every legal action belongs to the current player, nobody else can act.
    expect(legal.every((a) => a.playerId === actor.id)).toBe(true);
    for (const other of s.players) {
      if (other.id !== actor.id) expect(applyAction(s, { ...legal[0]!, playerId: other.id }).ok).toBe(false);
    }
  }
}

/** Sample actions that are NOT in the legal list must be rejected. */
function checkIllegalRejected(s: GameState): void {
  const id = s.players[s.current]!.id;
  const legal = getLegalActions(s);
  const key = (a: Action) => JSON.stringify(a);
  const legalKeys = new Set(legal.map(key));
  const candidates: Action[] = [
    { type: "roll", playerId: id },
    ...(["odd", "even", "low", "high"] as const).map((bias) => ({ type: "roll" as const, playerId: id, bias })),
    { type: "takeover", playerId: id },
    { type: "skip", playerId: id },
    { type: "payBail", playerId: id },
    { type: "declareBankruptcy", playerId: id },
    ...[-1, 0, 1, 2, 3, 4, 5].map((level) => ({ type: "build" as const, playerId: id, level })),
    ...[-1, 0, 1, 4, 8, 24, 32].flatMap((tile) => [
      { type: "jet" as const, playerId: id, tile },
      { type: "gala" as const, playerId: id, tile },
      { type: "sell" as const, playerId: id, tile },
    ]),
  ];
  for (const a of candidates) {
    if (legalKeys.has(key(a))) continue;
    expect(applyAction(s, a).ok, `${key(a)} in ${s.phase.type}`).toBe(false);
  }
}

describe("random full games (property test)", () => {
  it("every legal action is accepted, invariants hold, games terminate", () => {
    let finished = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const players = 2 + (seed % 3);
      const start = game(players, { seed: seed * 7919, balance: { turnLimit: 12 + (seed % 10) } });
      const { state } = playRandom(start, seed, 20_000, (before, _a, after) => {
        checkInvariants(after);
        if (seed <= 15) checkIllegalRejected(before);
      });
      expect(state.phase.type).toBe("gameOver");
      expect(state.winner).not.toBeNull();
      finished++;
    }
    expect(finished).toBe(120);
  }, 30_000);

  it("with every Phase 2 rule switched on: legal actions accepted, invariants hold, games terminate", () => {
    const phase2 = {
      rollBiasStrength: 0.5,
      luckCharges: 2,
      lateTollEscalation: { startRound: 6, perRound: 0.1 },
      underdogSalaryMultiplier: 2,
      startLandingFreeUpgrade: true,
      maxLevelOnPurchase: 3,
      groupMonopolyMinCities: 5,
      lineMonopolyMinTiles: 5,
      resortTakeoverMultiplier: 2.5,
      byPlayerCount: { 2: { seatCashBonus: 100_000 }, 4: { turnLimit: 15 } },
    };
    for (let seed = 1; seed <= 60; seed++) {
      const players = 2 + (seed % 3);
      const start = game(players, { seed: seed * 104_729, balance: { ...phase2, turnLimit: 12 + (seed % 10) } });
      const { state } = playRandom(start, seed, 20_000, (before, a, after) => {
        checkInvariants(after);
        expect(after.players.every((p) => p.luckCharges >= 0 && p.luckCharges <= 2)).toBe(true);
        if (a.type === "roll" && a.bias) {
          const id = before.players[before.current]!.id;
          expect(after.players.find((p) => p.id === id)!.luckCharges).toBe(before.players[before.current]!.luckCharges - 1);
        }
        if (seed <= 10) checkIllegalRejected(before);
      });
      expect(state.phase.type).toBe("gameOver");
      expect(state.winner).not.toBeNull();
    }
  }, 30_000);

  it("all legal actions (not just the chosen one) are accepted", () => {
    for (let seed = 1; seed <= 10; seed++) {
      playRandom(game(3, { seed, balance: { rollBiasStrength: 0.5 } }), seed + 99, 3_000, (before) => {
        for (const a of getLegalActions(before)) expect(applyAction(before, a).ok).toBe(true);
      });
    }
  }, 30_000);

  it("winners match their reason", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { state } = playRandom(game(2, { seed }), seed, 20_000);
      const w = state.winner!;
      if (w.reason === "turnLimit") {
        const best = Math.max(...state.players.filter((p) => !p.bankrupt).map((p) => netWorth(state, p.id)));
        expect(netWorth(state, w.playerId)).toBe(best);
      }
      if (w.reason === "bankruptcy") expect(state.players.filter((p) => !p.bankrupt)).toHaveLength(1);
    }
  }, 30_000);
});

describe("purity and determinism", () => {
  it("never mutates (deep-frozen) inputs", () => {
    let s = deepFreeze(game(4, { seed: 5 }));
    let pick = 5;
    for (let i = 0; i < 1_500 && s.phase.type !== "gameOver"; i++) {
      const legal = getLegalActions(s);
      const r = nextInt(pick, 0, legal.length - 1);
      pick = r.rng;
      const snapshot = JSON.stringify(s);
      const res = applyAction(s, legal[r.value]!);
      expect(res.ok).toBe(true);
      expect(JSON.stringify(s)).toBe(snapshot);
      if (res.ok) s = deepFreeze(res.state);
    }
  });

  it("same seed + same actions ⇒ identical states and events", () => {
    for (const seed of [1, 2, 3, 12345]) {
      const a = playRandom(game(3, { seed }), 77, 5_000);
      const b = playRandom(game(3, { seed }), 77, 5_000);
      expect(b.state).toEqual(a.state);
      expect(b.events).toEqual(a.events);
    }
    const c = playRandom(game(3, { seed: 1 }), 77, 5_000);
    const d = playRandom(game(3, { seed: 2 }), 77, 5_000);
    expect(c.events).not.toEqual(d.events);
  });
});

describe("illegal input", () => {
  const s = game();
  it("rejects wrong player, wrong phase, bad args and malformed actions without throwing", () => {
    expect(applyAction(s, { type: "roll", playerId: "b" })).toMatchObject({ ok: false, error: expect.stringContaining("turn") });
    expect(applyAction(s, { type: "roll", playerId: "nobody" }).ok).toBe(false);
    expect(applyAction(s, { type: "build", playerId: "a", level: 0 })).toMatchObject({ ok: false, error: expect.stringContaining("illegal") });
    expect(applyAction(s, { type: "skip", playerId: "a" }).ok).toBe(false);
    expect(applyAction(s, { type: "sell", playerId: "a", tile: 1 }).ok).toBe(false);
    expect(applyAction(s, { type: "declareBankruptcy", playerId: "a" }).ok).toBe(false);
    expect(applyAction(s, null as never).ok).toBe(false);
    expect(applyAction(s, { type: "fly" } as never).ok).toBe(false);
    expect(applyAction(s, { type: "jet", playerId: "a", tile: "x" } as never).ok).toBe(false);
  });

  it("returns ok:false instead of throwing on a corrupt state", () => {
    const broken = patch(s, (d) => {
      d.phase = { type: "awaitTakeover", tile: 4, price: 1 };
      d.properties[4] = { owner: "ghost", level: 0, value: 1 };
    });
    const r = applyAction(broken, { type: "takeover", playerId: "a" });
    expect(r.ok).toBe(false);
    expect(getLegalActions(patch(s, (d) => void (d.current = 9)))).toEqual([]);
  });
});

describe("seat cash bonus", () => {
  it("gives each later seat seatCashBonus more starting cash", () => {
    const s = game(4, { balance: { startingCash: 1_000_000, seatCashBonus: 100_000 } });
    expect(s.players.map((p) => p.cash)).toEqual([1_000_000, 1_100_000, 1_200_000, 1_300_000]);
  });

  it("defaults to equal cash when seatCashBonus is absent", () => {
    const s = game(3, { balance: { startingCash: 1_000_000, seatCashBonus: undefined } });
    expect(s.players.map((p) => p.cash)).toEqual([1_000_000, 1_000_000, 1_000_000]);
  });
});
