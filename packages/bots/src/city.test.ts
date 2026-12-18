import { defaultBalance, fortuneDeck, maps } from "@dd/content";
import { testBalance, testMap } from "@dd/content/testing";
import type { Action, BalanceConfig, BotLevel, CityConfig, GameState, Zone } from "@dd/engine";
import { applyAction, createGame, getLegalActions } from "@dd/engine";
import { describe, expect, it } from "vitest";
import { PERSONALITIES, PERSONALITY_PERK, botPerkFor, cityStats, personalityOf } from "./city";
import { tollFor } from "./analysis";
import { chooseAction, makeRng } from "./index";

/** Local city config (testBalance stays frozen). */
const city: CityConfig = {
  zones: {
    residential: {
      tollMultiplier: 0.8,
      incomeRate: 0.03,
      upkeepRate: 0.004,
      population: 10,
      jobs: 0,
      pollution: 0,
      happiness: 0,
    },
    commercial: {
      tollMultiplier: 1.3,
      incomeRate: 0.05,
      upkeepRate: 0.006,
      population: 0,
      jobs: 8,
      pollution: 0,
      happiness: 0,
    },
    industrial: {
      tollMultiplier: 1,
      incomeRate: 0.06,
      upkeepRate: 0.008,
      population: 0,
      jobs: 12,
      pollution: 3,
      happiness: 0,
    },
    civic: {
      tollMultiplier: 0.5,
      incomeRate: 0,
      upkeepRate: 0.004,
      population: 2,
      jobs: 0,
      pollution: 0,
      happiness: 4,
    },
  },
  baseHappiness: 50,
  adjacencyCivicHappiness: 1,
  adjacencyPollutionHappiness: 1,
  happinessFactorMin: 0.5,
  happinessFactorMax: 1.5,
  demandFactorMin: 0.5,
  demandFactorMax: 1.5,
  commercialNearResidentialBonus: 0.15,
  industrialClusterBonus: 0.1,
  districtMultiplier: 1.3,
  hubMultiplier: 1.2,
  metropolisPopulation: 400,
};
const cityBalance: BalanceConfig = { ...testBalance, city };

function newGame(
  seed: number,
  players = 4,
  levels: BotLevel[] = ["easy", "normal", "hard", "normal"],
): GameState {
  return createGame({
    seed,
    map: testMap,
    balance: cityBalance,
    fortuneDeck,
    players: Array.from({ length: players }, (_, i) => ({
      id: `p${i}`,
      name: `P${i}`,
      color: "#000",
      isBot: true,
      botLevel: levels[i % levels.length]!,
    })),
  });
}

describe("city mode bots", () => {
  it("always choose a legal action (fuzz over seeds, all levels, 4 players)", () => {
    for (let seed = 1; seed <= 12; seed++) {
      let state = newGame(seed);
      const rng = makeRng(seed);
      let zoned = 0;
      for (let step = 0; step < 4000 && !state.winner; step++) {
        const legal = getLegalActions(state);
        const a = chooseAction(state, legal, { rng });
        expect(legal).toContain(a);
        if (a.type === "build" && state.phase.type === "awaitBuild" && state.phase.needsZone) {
          expect(a.zone).toBeDefined();
          zoned++;
        }
        const res = applyAction(state, a);
        expect(res.ok).toBe(true);
        if (!res.ok) return;
        state = res.state;
      }
      expect(zoned).toBeGreaterThan(0);
    }
  });

  it("assigns personalities deterministically by seat, rotated by the game seed", () => {
    const s = newGame(1);
    const rot = (k: number) => PERSONALITIES.map((_, i) => PERSONALITIES[(i + k) % PERSONALITIES.length]);
    expect(s.players.map((p) => personalityOf(s, p.id))).toEqual(rot(s.seed));
    const t = newGame(2);
    expect(t.players.map((p) => personalityOf(t, p.id))).toEqual(rot(t.seed));
    expect(new Set(s.players.map((p) => personalityOf(s, p.id))).size).toBe(4);
  });

  it("gives each bot the perk of its personality: four seats, four different perks", () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = newGame(seed);
      const perks = s.players.map((_, seat) => botPerkFor(seed, seat));
      expect(perks).toEqual(s.players.map((p) => PERSONALITY_PERK[personalityOf(s, p.id)]));
      expect(new Set(perks).size).toBe(4);
    }
    expect(PERSONALITY_PERK).toEqual({ mayor: "patron", merchant: "shopkeeper", industrialist: "baron", shark: "planner" });
  });

  /** Puts p0 on `tile` with the build phase open (unowned, needsZone) and given owned parcels. */
  function setup(
    tile: number,
    owned: Record<number, { zone: Zone; level?: number; owner?: string }>,
    cash = 5_000_000,
  ): GameState {
    const base = newGame(3, 4, ["hard"]);
    const properties = { ...base.properties };
    for (const [t, o] of Object.entries(owned))
      properties[Number(t)] = {
        owner: o.owner ?? "p0",
        level: o.level ?? 0,
        value: 100_000,
        zone: o.zone,
      };
    return {
      ...base,
      properties,
      current: 0,
      players: base.players.map((p, i) => (i === 0 ? { ...p, position: tile, cash } : p)),
      phase: { type: "awaitBuild", tile, minLevel: 0, maxLevel: 0, needsZone: true },
    };
  }

  function choose(state: GameState, level: BotLevel): Action {
    const legal = getLegalActions(state);
    const a = chooseAction(state, legal, { level, rng: makeRng(7) });
    expect(legal).toContain(a);
    return a;
  }

  it("hard bots do not zone polluting industry next to their own residential parcels", () => {
    const first = [...testMap.tiles.keys()].find((i) => testMap.tiles[i]!.kind === "city")!;
    const s = setup(first + 1, { [first]: { zone: "residential", level: 2 } });
    const a = choose(s, "hard") as Extract<Action, { type: "build" }>;
    expect(a.type).toBe("build");
    expect(a.zone).not.toBe("industrial");
  });

  it("zone choices differ with context: lonely mayor picks residential, population counts toward metropolis", () => {
    const first = [...testMap.tiles.keys()].find((i) => testMap.tiles[i]!.kind === "city")!;
    const s = setup(first, {});
    const a = choose(s, "hard") as Extract<Action, { type: "build" }>;
    expect(a.type).toBe("build");
    expect(["residential", "civic", "commercial"]).toContain(a.zone);
    const before = cityStats(s, "p0").population;
    const res = applyAction(s, a);
    expect(res.ok).toBe(true);
    if (res.ok) expect(cityStats(res.state, "p0").population).toBeGreaterThanOrEqual(before);
  });

  it("rezones a polluting parcel in a residential district (normal/hard) but easy never rezones", () => {
    // Tiles 4, 6, 7 form one district on the test map.
    const base = setup(4, {
      4: { zone: "industrial", level: 3 },
      6: { zone: "residential", level: 3 },
      7: { zone: "residential", level: 3 },
    });
    const s: GameState = {
      ...base,
      balance: { ...base.balance, city: { ...city, rezoneCostRate: 0.25 } },
      phase: { type: "awaitBuild", tile: 4, minLevel: 4, maxLevel: 3 },
    };
    expect(getLegalActions(s).filter((a) => a.type === "rezone")).toHaveLength(3);
    for (const level of ["hard", "normal"] as const) {
      const a = choose(s, level);
      expect(a.type).toBe("rezone");
      const res = applyAction(s, a);
      if (!res.ok) throw new Error(res.error);
      expect(cityStats(res.state, "p0").net).toBeGreaterThan(cityStats(s, "p0").net);
    }
    expect(choose(s, "easy").type).toBe("skip");
  });

  it("classic (no city config) states are unaffected: no zone on builds", () => {
    const classic = createGame({
      seed: 5,
      map: testMap,
      balance: testBalance,
      fortuneDeck,
      players: [0, 1].map((i) => ({
        id: `p${i}`,
        name: "x",
        color: "#000",
        isBot: true,
        botLevel: "normal" as const,
      })),
    });
    let state = classic;
    for (let i = 0; i < 300 && !state.winner; i++) {
      const legal = getLegalActions(state);
      const a = chooseAction(state, legal);
      expect(legal).toContain(a);
      if (a.type === "build") expect(a.zone).toBeUndefined();
      const res = applyAction(state, a);
      if (!res.ok) throw new Error(res.error);
      state = res.state;
    }
  });
});

describe("bots on every map (default balance)", () => {
  it.each(maps.map((m) => [m.id, m] as const))("%s: full games stay legal and finish", (_id, map) => {
    for (let seed = 1; seed <= 6; seed++) {
      const players = 2 + (seed % 3);
      let s = createGame({
        seed,
        map,
        balance: defaultBalance,
        fortuneDeck,
        players: Array.from({ length: players }, (_, i) => ({
          id: `p${i}`, name: `P${i}`, color: "#000", isBot: true, botLevel: (["easy", "normal", "hard"] as const)[(i + seed) % 3],
        })),
      });
      const rng = makeRng(seed);
      let steps = 0;
      while (!s.winner && steps++ < 5_000) {
        const legal = getLegalActions(s);
        const p = s.players[s.current]!;
        const a = chooseAction(s, legal, { level: p.botLevel ?? "normal", rng });
        expect(legal).toContainEqual(a);
        const r = applyAction(s, a);
        if (!r.ok) throw new Error(r.error);
        s = r.state;
      }
      expect(s.winner).not.toBeNull();
    }
  });
});

describe("bot toll estimate mirrors tenant relief", () => {
  it("halves the toll the poorest pays the richest at rate 0.5", () => {
    const base = newGame(1, 2);
    const tile = [...testMap.tiles.keys()].find((i) => testMap.tiles[i]!.kind === "city")!;
    const mk = (rate: number): GameState => ({
      ...base,
      balance: { ...base.balance, city: { ...city, tenantReliefRate: rate } },
      players: base.players.map((p, i) => ({ ...p, cash: i === 0 ? 500_000 : 3_000_000 })),
      properties: { [tile]: { owner: "p1", level: 1, value: 200_000, zone: "residential" } },
    });
    expect(tollFor(mk(0.5), tile, "p0")).toBe(Math.round(tollFor(mk(0), tile, "p0") * 0.5));
    expect(tollFor(mk(0), tile, "p0")).toBeGreaterThan(0);
  });
});
