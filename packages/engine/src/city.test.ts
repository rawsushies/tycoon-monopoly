import { describe, expect, it } from "vitest";
import { fortuneDeck } from "@dd/content";
import { testBalance, testMap } from "@dd/content/testing";
import { adjacentParcels, cityStatsOf, isCityMode, leaderLevyOf, parcelIncome, rezoneCost } from "./city";
import { applyAction, createGame, getLegalActions, tollFor } from "./engine";
import { act, card, deepFreeze, game, patch, roll, setup, types } from "./testkit";
import type { BalanceConfig, CityConfig, FortuneCard, GameEvent, GameState, PerkId, PlayerId, PropertyState } from "./types";

/** Explicit city config for these tests (independent of defaultBalance). */
const TEST_CITY: CityConfig = {
  zones: {
    residential: { tollMultiplier: 1, incomeRate: 0.1, upkeepRate: 0.01, population: 10, jobs: 0, pollution: 0, happiness: 0 },
    commercial: { tollMultiplier: 2, incomeRate: 0.1, upkeepRate: 0.01, population: 0, jobs: 10, pollution: 0, happiness: 0 },
    industrial: { tollMultiplier: 0.5, incomeRate: 0.1, upkeepRate: 0.02, population: 0, jobs: 20, pollution: 5, happiness: 0 },
    civic: { tollMultiplier: 1, incomeRate: 0, upkeepRate: 0.01, population: 0, jobs: 0, pollution: 0, happiness: 10 },
  },
  baseHappiness: 50,
  adjacencyCivicHappiness: 2,
  adjacencyPollutionHappiness: 1,
  happinessFactorMin: 0.5,
  happinessFactorMax: 2,
  demandFactorMin: 0.5,
  demandFactorMax: 2,
  commercialNearResidentialBonus: 0.5,
  industrialClusterBonus: 0.25,
  districtMultiplier: 2,
  hubMultiplier: 1.5,
  metropolisPopulation: 100,
};

const cityGame = (players = 2, extra: Parameters<typeof game>[1] = {}) =>
  game(players, { ...extra, balance: { city: TEST_CITY, ...extra.balance } });

type Props = Record<number, Partial<PropertyState> & { owner: PlayerId }>;
const withProps = (props: Props, s = cityGame()) => setup(s, { props });

describe("city mode switch", () => {
  it("is off for the frozen fixtures and classic builds carry no zone", () => {
    const s = setup(game(2), { at: 0, dice: [1, 3] });
    expect(isCityMode(s)).toBe(false);
    const { state } = roll(s);
    expect(state.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 0, maxLevel: 2 });
    expect(getLegalActions(state).every((a) => !("zone" in a))).toBe(true);
    expect(cityStatsOf(state, "a").population).toBe(0);
    expect(parcelIncome(withProps({ 1: { owner: "a" } }, game(2)), 1)).toBe(0);
  });
});

describe("zoning", () => {
  const landed = () => roll(setup(cityGame(), { at: 0, dice: [1, 3] })).state;

  it("an unowned parcel needs a zone: build × 4 zones per level", () => {
    const s = landed();
    expect(s.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 0, maxLevel: 2, needsZone: true });
    const legal = getLegalActions(s);
    expect(legal.filter((a) => a.type === "build")).toHaveLength(12);
    expect(legal).toContainEqual({ type: "build", playerId: "a", level: 1, zone: "civic" });
    expect(legal.at(-1)).toEqual({ type: "skip", playerId: "a" });
  });

  it("rejects a build without a zone (or an unknown zone) when one is needed", () => {
    const s = landed();
    expect(applyAction(s, { type: "build", playerId: "a", level: 0 }).ok).toBe(false);
    expect(applyAction(s, { type: "build", playerId: "a", level: 0, zone: "farm" as never }).ok).toBe(false);
  });

  it("stores the zone and emits `zoned` before the purchase events", () => {
    const s = deepFreeze(landed());
    const { state, events } = act(s, { type: "build", playerId: "a", level: 1, zone: "commercial" });
    expect(types(events).slice(0, 3)).toEqual(["zoned", "propertyBought", "built"]);
    expect(events[0]).toEqual({ type: "zoned", playerId: "a", tile: 4, zone: "commercial" });
    expect(state.properties[4]).toEqual({ owner: "a", level: 1, value: 195_000, zone: "commercial" });
  });

  it("resorts are never zoned", () => {
    const { state } = roll(setup(cityGame(), { at: 0, dice: [2, 3] }));
    expect(state.phase).toEqual({ type: "awaitBuild", tile: 5, minLevel: 0, maxLevel: 0 });
    expect(getLegalActions(state)).toContainEqual({ type: "build", playerId: "a", level: 0 });
  });

  it("upgrading a zoned parcel takes no zone; an unzoned owned parcel must be zoned", () => {
    const zoned = roll(setup(cityGame(), { at: 0, dice: [1, 3], props: { 4: { owner: "a", zone: "industrial", value: 130_000 } } })).state;
    expect(zoned.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 1, maxLevel: 3 });
    expect(applyAction(zoned, { type: "build", playerId: "a", level: 1, zone: "civic" }).ok).toBe(false);
    const up = act(zoned, { type: "build", playerId: "a", level: 1 });
    expect(up.state.properties[4]!.zone).toBe("industrial");
    expect(types(up.events)).not.toContain("zoned");

    const bare = roll(setup(cityGame(), { at: 0, dice: [1, 3], props: { 4: { owner: "a", value: 130_000 } } })).state;
    expect(bare.phase).toMatchObject({ type: "awaitBuild", needsZone: true });
    expect(act(bare, { type: "build", playerId: "a", level: 1, zone: "civic" }).state.properties[4]!.zone).toBe("civic");
  });

  it("keeps the zone on takeover and clears it when sold to the bank", () => {
    const s = setup(cityGame(), { at: 0, dice: [1, 3], props: { 4: { owner: "b", level: 1, value: 195_000, zone: "commercial" } } });
    const r = roll(s);
    // 130K × 0.6 (level 1) × 2 (commercial)
    expect(r.events).toContainEqual({ type: "tollPaid", from: "a", to: "b", tile: 4, amount: 156_000 });
    const t = act(r.state, { type: "takeover", playerId: "a" });
    expect(t.state.properties[4]).toMatchObject({ owner: "a", zone: "commercial", level: 1 });

    const owed = patch(withProps({ 4: { owner: "a", level: 1, value: 195_000, zone: "commercial" } }), (d) => {
      d.phase = { type: "awaitLiquidation", amount: 50_000, creditor: null };
      d.players[0]!.cash = 0;
    });
    const sold = act(owed, { type: "sell", playerId: "a", tile: 4 });
    expect(sold.state.properties[4]).toBeUndefined();
  });
});

describe("rent multipliers", () => {
  it("applies zone, district and hub multipliers to tolls", () => {
    // Level 0 toll = price × 0.2.
    const hub = withProps({ 1: { owner: "a", zone: "residential" }, 2: { owner: "a", zone: "residential" } });
    expect(tollFor(hub, 1)).toBe(60_000); // 100K × 0.2 × 1 × 2 (district) × 1.5 (hub)
    const mixed = withProps({ 1: { owner: "a", zone: "residential" }, 2: { owner: "a", zone: "commercial" } });
    expect(tollFor(mixed, 1)).toBe(40_000);
    expect(tollFor(mixed, 2)).toBe(88_000); // 110K × 0.2 × 2 × 2
    const split = withProps({ 1: { owner: "a", zone: "industrial" }, 2: { owner: "b", zone: "industrial" } });
    expect(tollFor(split, 1)).toBe(10_000); // no district
  });
});

describe("adjacency, happiness and demand", () => {
  it("adjacent parcels are city neighbours on the board, wrapping", () => {
    const s = cityGame();
    expect(adjacentParcels(s, 1)).toEqual([2]); // 0 is start
    expect(adjacentParcels(s, 4)).toEqual([]); // fortune and resort
    expect(adjacentParcels(s, 31)).toEqual([30]); // 0 (start) wraps but isn't a parcel
    expect(adjacentParcels(s, 10)).toEqual([9]);
  });

  it("neighbouring civic units raise, pollution lowers a residential owner's happiness (any owner)", () => {
    const civic = withProps({ 1: { owner: "a", zone: "residential" }, 2: { owner: "b", zone: "civic", level: 1 } });
    expect(cityStatsOf(civic, "a").happiness).toBe(54);
    expect(cityStatsOf(civic, "b").happiness).toBe(70); // own civic: 2 units × 10
    expect(parcelIncome(civic, 1)).toBe(10_800); // 100K × 0.1 × 54/50

    const dirty = withProps({ 1: { owner: "a", zone: "residential" }, 2: { owner: "b", zone: "industrial" } });
    expect(cityStatsOf(dirty, "a").happiness).toBe(45);
    const own = withProps({ 1: { owner: "a", zone: "residential" }, 2: { owner: "a", zone: "industrial" } });
    expect(cityStatsOf(own, "a")).toMatchObject({ happiness: 40, pollution: 5, population: 10, jobs: 20 });
  });

  it("clamps residential income by the happiness factor", () => {
    const sad = withProps({ 1: { owner: "a", zone: "residential" }, 2: { owner: "b", zone: "industrial", level: 4 } });
    expect(cityStatsOf(sad, "a").happiness).toBe(25);
    expect(parcelIncome(sad, 1)).toBe(5_000); // clamp(0.5) at the floor
  });

  it("commercial/industrial income follows the clamped population ÷ jobs demand", () => {
    const low = withProps({ 1: { owner: "a", zone: "residential" }, 4: { owner: "a", zone: "commercial", level: 3 } });
    expect(cityStatsOf(low, "a").demand).toBe(0.5); // 10 / 40 clamped
    expect(parcelIncome(low, 4)).toBe(26_000); // 130K × 0.1 × 4 × 0.5
    const high = withProps({ 12: { owner: "a", zone: "residential", level: 3 }, 4: { owner: "a", zone: "commercial" } });
    expect(cityStatsOf(high, "a").demand).toBe(2); // 40 / 10 clamped
    expect(parcelIncome(high, 4)).toBe(26_000); // 130K × 0.1 × 1 × 2
  });

  it("commercial gains per adjacent residential; industrial clusters; district + hub on income", () => {
    const shop = withProps({ 6: { owner: "a", zone: "commercial" }, 7: { owner: "b", zone: "residential" }, 12: { owner: "a", zone: "residential" } });
    expect(parcelIncome(shop, 6)).toBe(21_000); // 140K × 0.1 × demand 1 × 1.5
    const ind = withProps({ 9: { owner: "a", zone: "industrial" }, 10: { owner: "a", zone: "industrial" } });
    // 180K × 0.1 × 1.25 (cluster) × 2 (district) × 1.5 (hub); industrial ignores demand
    expect(parcelIncome(ind, 9)).toBe(67_500);
    expect(cityStatsOf(ind, "a").districts).toEqual(["sky"]);
    expect(cityStatsOf(ind, "a").zones).toEqual({ residential: 0, commercial: 0, industrial: 2, civic: 0 });
    expect(parcelIncome(ind, 5)).toBe(0); // resort
  });
});

describe("per-turn city economy", () => {
  // b ends their turn on the island, so a's turn starts.
  const toA = (props: Props, aCash?: number, mod?: (d: GameState) => void) => {
    const s = patch(setup(cityGame(), { who: 1, at: 5, dice: [1, 2], props }), (d) => {
      if (aCash !== undefined) d.players[0]!.cash = aCash;
      mod?.(d);
    });
    return roll(deepFreeze(s));
  };

  it("settles income at the start of the owner's turn", () => {
    const { state, events } = toA({ 1: { owner: "a", zone: "residential" } });
    const i = events.findIndex((e) => e.type === "turnStarted" && e.playerId === "a");
    expect(events[i + 1]).toEqual({
      type: "cityIncome",
      playerId: "a",
      gross: 10_000,
      upkeep: 1_000,
      net: 9_000,
      population: 10,
      happiness: 50,
      parcels: [{ tile: 1, income: 10_000 }],
    });
    expect(state.players[0]!.cash).toBe(2_009_000);
    expect(state.phase).toEqual({ type: "awaitRoll" });
  });

  it("caps a negative net at the player's cash (no debt), also on the island", () => {
    const { state, events } = toA({ 1: { owner: "a", zone: "civic" } }, 400, (d) => void (d.players[0]!.islandTurns = 2));
    expect(events.find((e) => e.type === "cityIncome")).toMatchObject({ gross: 0, upkeep: 1_000, net: -400 });
    expect(state.players[0]!.cash).toBe(0);
    expect(state.phase).toEqual({ type: "awaitRoll" });
  });

  it("emits nothing for a player without zoned parcels", () => {
    expect(types(toA({}).events)).not.toContain("cityIncome");
  });

  it("the free start-landing upgrade still works and keeps the zone", () => {
    const s = setup(cityGame(2, { balance: { startLandingFreeUpgrade: true } }), {
      at: 28,
      dice: [1, 3],
      props: { 1: { owner: "a", zone: "residential" } },
    });
    const { state, events } = roll(s);
    expect(events).toContainEqual({ type: "built", playerId: "a", tile: 1, level: 1, cost: 0 });
    expect(state.properties[1]).toMatchObject({ level: 1, zone: "residential" });
  });

  it("fortune freeUpgrade still works", () => {
    const s = setup(cityGame(2, { deck: card({ type: "freeUpgrade" }) }), { at: 0, dice: [1, 2], props: { 1: { owner: "a", zone: "civic" } } });
    expect(roll(s).state.properties[1]).toMatchObject({ level: 1, zone: "civic" });
  });
});

describe("metropolis victory", () => {
  const props: Props = { 1: { owner: "a", zone: "residential", level: 3 }, 2: { owner: "a", zone: "residential", level: 3 } };

  it("wins once population reaches the target", () => {
    const s = roll(setup(cityGame(), { at: 0, dice: [1, 3], props })).state;
    expect(s.winner).toBeNull(); // 80 < 100
    const { state, events } = act(s, { type: "build", playerId: "a", level: 2, zone: "residential" });
    expect(cityStatsOf(state, "a").population).toBe(110);
    expect(events.at(-1)).toEqual({ type: "gameOver", winner: "a", reason: "metropolis" });
    expect(state.winner).toEqual({ playerId: "a", reason: "metropolis" });
  });

  it("a free upgrade can complete it too; no target = no metropolis win", () => {
    const near = { ...props, 9: { owner: "a" as const, zone: "residential" as const, level: 1 } }; // 100 - 10
    const s = setup(cityGame(2, { deck: card({ type: "freeUpgrade" }) }), { at: 0, dice: [1, 2], props: { ...near, 9: { ...near[9], level: 0 } } });
    expect(roll(s).state.winner).toEqual({ playerId: "a", reason: "metropolis" });
    const off = setup(game(2, { balance: { city: { ...TEST_CITY, metropolisPopulation: 0 } } }), { at: 0, dice: [1, 3], props });
    const r = act(roll(off).state, { type: "build", playerId: "a", level: 2, zone: "residential" });
    expect(r.state.winner).toBeNull();
  });
});

describe("determinism and purity", () => {
  function play(seed: number): { state: GameState; events: GameEvent[] } {
    let s = cityGame(4, { seed });
    const all: GameEvent[] = [];
    for (let step = 0; step < 600 && !s.winner; step++) {
      deepFreeze(s);
      const legal = getLegalActions(s);
      const r = applyAction(s, legal[(step * 7) % legal.length]!);
      if (!r.ok) throw new Error(r.error);
      all.push(...r.events);
      s = r.state;
    }
    return { state: s, events: all };
  }

  it("same seed + same actions ⇒ identical states and events, inputs never mutated", () => {
    const a = play(11);
    const b = play(11);
    expect(b.events).toEqual(a.events);
    expect(b.state).toEqual(a.state);
    expect(a.events.some((e) => e.type === "zoned")).toBe(true);
    expect(a.events.some((e) => e.type === "cityIncome")).toBe(true);
  });
});

describe("district development: landmark gate", () => {
  const gated = (min: number | undefined, props: Props) =>
    roll(setup(cityGame(2, { balance: { city: { ...TEST_CITY, landmarkMinDistrictParcels: min } } }), { at: 0, dice: [1, 3], props })).state;
  const tower = { owner: "a" as const, zone: "residential" as const, level: 3 };

  it("no gate: a tower on a lone parcel can become a landmark", () => {
    expect(gated(undefined, { 4: tower }).phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 4, maxLevel: 4 });
  });

  it("gate 2: the landmark needs a second owned parcel of the district (any owner)", () => {
    const lone = gated(2, { 4: tower, 1: { owner: "a", zone: "residential" } });
    expect(lone.phase.type).not.toBe("awaitBuild");
    expect(lone.current).toBe(1);
    expect(gated(2, { 4: tower, 7: { owner: "a", zone: "civic" } }).phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 4, maxLevel: 4 });
    expect(gated(2, { 4: tower, 6: { owner: "b", zone: "residential" } }).phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 4, maxLevel: 4 });
  });

  it("the gate is capped at the district size; lower levels are unaffected", () => {
    expect(gated(9, { 4: tower, 6: { owner: "b" }, 7: { owner: "a" } }).phase).toMatchObject({ type: "awaitBuild", minLevel: 4 });
    expect(gated(9, { 4: tower, 6: { owner: "b" } }).phase.type).not.toBe("awaitBuild");
    expect(gated(9, { 4: { ...tower, level: 1 } }).phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 2, maxLevel: 3 });
  });
});

describe("civic services: district income bonus", () => {
  const civ = (props: Props, bonus: number | null = 0.5) =>
    setup(cityGame(2, { balance: { city: bonus === null ? TEST_CITY : { ...TEST_CITY, civicDistrictBonus: bonus } } }), { props });

  it("own civic parcels in the district raise non-civic income", () => {
    expect(parcelIncome(civ({ 4: { owner: "a", zone: "industrial" } }), 4)).toBe(13_000);
    expect(parcelIncome(civ({ 4: { owner: "a", zone: "industrial" }, 6: { owner: "a", zone: "civic" } }), 4)).toBe(19_500);
    expect(parcelIncome(civ({ 4: { owner: "a", zone: "industrial" }, 6: { owner: "a", zone: "civic" } }, null), 4)).toBe(13_000);
    expect(parcelIncome(civ({ 4: { owner: "a", zone: "industrial" }, 6: { owner: "b", zone: "civic" } }), 4)).toBe(13_000);
    // two civic parcels (× 2) and the whole district (× 2, mixed so no hub); civic itself still earns 0
    const full = civ({ 4: { owner: "a", zone: "industrial" }, 6: { owner: "a", zone: "civic" }, 7: { owner: "a", zone: "civic" } });
    expect(parcelIncome(full, 4)).toBe(52_000);
    expect(parcelIncome(full, 6)).toBe(0);
  });
});

describe("civic service fees", () => {
  it("a civic parcel earns price × incomeRate × units × district factor, no other modifiers", () => {
    const fees = { ...TEST_CITY, civicDistrictBonus: 0.5, zones: { ...TEST_CITY.zones, civic: { ...TEST_CITY.zones.civic, incomeRate: 0.05 } } };
    const s = (props: Props) => setup(cityGame(2, { balance: { city: fees } }), { props });
    // 130K × 0.05 × 2 units
    expect(parcelIncome(s({ 4: { owner: "a", zone: "civic", level: 1 }, 6: { owner: "a", zone: "civic" } }), 4)).toBe(13_000);
    // whole mixed district: × 2
    expect(parcelIncome(s({ 4: { owner: "a", zone: "civic", level: 1 }, 6: { owner: "a", zone: "civic" }, 7: { owner: "a", zone: "residential" } }), 4)).toBe(26_000);
  });
});

describe("city fortune cards", () => {
  const drawCity = (effect: FortuneCard["effect"], props: Props, cash?: number) =>
    roll(setup(cityGame(2, { deck: card(effect) }), { at: 0, dice: [1, 2], props, cash }));

  it("cityBoom collects a multiple of the city's gross income", () => {
    const { state, events } = drawCity({ type: "cityBoom", multiplier: 2 }, { 1: { owner: "a", zone: "residential" } });
    expect(events).toContainEqual({ type: "cashChanged", playerId: "a", delta: 20_000, reason: "fortune" });
    expect(state.players[0]!.cash).toBe(2_020_000);
  });

  it("smogFine charges per industrial unit, liquidation when short, nothing without industry", () => {
    const props: Props = { 1: { owner: "a", zone: "industrial", level: 1 }, 2: { owner: "a", zone: "industrial" }, 6: { owner: "a", zone: "residential" } };
    expect(drawCity({ type: "smogFine", perUnit: 30_000 }, props).state.players[0]!.cash).toBe(1_910_000);
    expect(drawCity({ type: "smogFine", perUnit: 30_000 }, props, 50_000).state.phase).toMatchObject({ type: "awaitLiquidation", amount: 90_000 });
    const clean = drawCity({ type: "smogFine", perUnit: 30_000 }, { 6: { owner: "a", zone: "residential" } });
    expect(clean.state.players[0]!.cash).toBe(2_000_000);
    expect(types(clean.events)).not.toContain("cashChanged");
  });

  it("festival collects per civic unit", () => {
    const { state } = drawCity({ type: "festival", perUnit: 50_000 }, { 1: { owner: "a", zone: "civic", level: 2 } });
    expect(state.players[0]!.cash).toBe(2_150_000);
  });

  it("city cards are removed from the deck outside city mode", () => {
    const only = roll(setup(game(2, { deck: card({ type: "cityBoom", multiplier: 2 }) }), { at: 0, dice: [1, 2] }));
    expect(types(only.events)).not.toContain("fortuneDrawn");
    const deck: FortuneCard[] = [
      { id: "boom", title: "B", text: "B", effect: { type: "festival", perUnit: 1 } },
      { id: "cash", title: "C", text: "C", effect: { type: "gainCash", amount: 1 } },
    ];
    for (let seed = 1; seed <= 5; seed++) {
      const r = roll(setup(game(2, { deck, seed }), { at: 0, dice: [1, 2] }));
      expect(r.events.find((e) => e.type === "fortuneDrawn")).toMatchObject({ card: { id: "cash" } });
    }
  });
});

describe("rezoning", () => {
  const RZ: CityConfig = { ...TEST_CITY, rezoneCostRate: 0.2 };
  const land = (props: Props, cash?: number, city: CityConfig = RZ) =>
    roll(setup(cityGame(2, { balance: { city } }), { at: 0, dice: [1, 3], props, cash })).state;
  const ind = { owner: "a" as const, zone: "industrial" as const, value: 130_000 };
  const rezones = (s: GameState) => getLegalActions(s).filter((a) => a.type === "rezone");

  it("lists a rezone to each other zone after the builds and before skip", () => {
    const s = land({ 4: ind });
    expect(s.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 1, maxLevel: 3 });
    const legal = getLegalActions(s);
    expect(rezones(s)).toEqual([
      { type: "rezone", playerId: "a", zone: "residential" },
      { type: "rezone", playerId: "a", zone: "commercial" },
      { type: "rezone", playerId: "a", zone: "civic" },
    ]);
    expect(legal.at(-1)).toEqual({ type: "skip", playerId: "a" });
    expect(legal.map((a) => a.type).slice(-4)).toEqual(["rezone", "rezone", "rezone", "skip"]);
  });

  it("pays the bank, changes the zone, emits `rezoned` and keeps building open (once per visit)", () => {
    const s = deepFreeze(land({ 4: ind }, 400_000));
    expect(applyAction(s, { type: "rezone", playerId: "a", zone: "industrial" }).ok).toBe(false);
    expect(applyAction(s, { type: "rezone", playerId: "a", zone: "farm" as never }).ok).toBe(false);
    const { state, events } = act(s, { type: "rezone", playerId: "a", zone: "commercial" });
    expect(events).toEqual([{ type: "rezoned", playerId: "a", tile: 4, from: "industrial", to: "commercial", cost: 26_000 }]);
    expect(state.players[0]!.cash).toBe(374_000);
    expect(state.properties[4]).toEqual({ owner: "a", level: 0, value: 130_000, zone: "commercial" });
    // 374K no longer covers the tower (390K): maxLevel is recomputed.
    expect(state.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 1, maxLevel: 2, rezoned: true });
    expect(rezones(state)).toEqual([]);
    expect(getLegalActions(state)).toContainEqual({ type: "build", playerId: "a", level: 2 });
    const built = act(state, { type: "build", playerId: "a", level: 2 });
    expect(built.state.properties[4]).toMatchObject({ zone: "commercial", level: 2 });
    expect(act(state, { type: "skip", playerId: "a" }).state.current).toBe(1);
  });

  it("opens the phase for a rezone alone when no upgrade is possible (landmark or no cash for a level)", () => {
    const lm = land({ 4: { ...ind, level: 4, value: 650_000 } });
    expect(lm.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 5, maxLevel: 4 });
    expect(getLegalActions(lm).map((a) => a.type)).toEqual(["rezone", "rezone", "rezone", "skip"]);
    const poor = land({ 4: ind }, 30_000);
    expect(poor.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 1, maxLevel: 0 });
    const after = act(poor, { type: "rezone", playerId: "a", zone: "civic" }).state;
    expect(after.phase).toEqual({ type: "awaitBuild", tile: 4, minLevel: 1, maxLevel: 0, rezoned: true });
    expect(getLegalActions(after)).toEqual([{ type: "skip", playerId: "a" }]);
  });

  it("not offered when unaffordable, unzoned, disabled, or on a rival's parcel", () => {
    expect(land({ 4: ind }, 20_000).current).toBe(1);
    expect(rezones(land({ 4: { owner: "a", value: 130_000 } }))).toEqual([]);
    const off = land({ 4: ind }, undefined, TEST_CITY);
    expect(off.phase.type).toBe("awaitBuild");
    expect(rezones(off)).toEqual([]);
    expect(applyAction(off, { type: "rezone", playerId: "a", zone: "civic" }).ok).toBe(false);
    expect(land({ 4: { ...ind, level: 4, value: 650_000 } }, undefined, TEST_CITY).current).toBe(1);
    const rival = land({ 4: { ...ind, owner: "b" } });
    expect(rival.phase.type).toBe("awaitTakeover");
    expect(rezones(rival)).toEqual([]);
  });

  it("is offered right after a takeover", () => {
    const r = land({ 4: { owner: "b", level: 1, value: 195_000, zone: "commercial" } });
    const t = act(r, { type: "takeover", playerId: "a" }).state;
    expect(t.phase).toMatchObject({ type: "awaitBuild", tile: 4 });
    expect(rezones(t)).toHaveLength(3);
  });
});

describe("comeback: city council grant", () => {
  // b ends their turn on the island, so a's turn (round 2) starts.
  const toA = (props: Props, aCash: number, grant = 10_000) => {
    const base = cityGame(2, { balance: { city: { ...TEST_CITY, councilGrantPerRound: grant } } });
    const s = patch(setup(base, { who: 1, at: 5, dice: [1, 2], props }), (d) => void (d.players[0]!.cash = aCash));
    return roll(deepFreeze(s));
  };

  it("pays the strictly poorest player round × councilGrantPerRound, even without parcels", () => {
    const { state, events } = toA({}, 1_000_000);
    expect(state.round).toBe(2);
    expect(events.find((e) => e.type === "cityIncome")).toEqual({
      type: "cityIncome", playerId: "a", gross: 0, upkeep: 0, net: 0, population: 0, happiness: 50, parcels: [], grant: 20_000,
    });
    expect(state.players[0]!.cash).toBe(1_020_000);
  });

  it("adds to the city net, and caps a negative net at the cash after the grant", () => {
    const res = toA({ 1: { owner: "a", zone: "residential" } }, 1_000_000);
    expect(res.events.find((e) => e.type === "cityIncome")).toMatchObject({ net: 9_000, grant: 20_000 });
    expect(res.state.players[0]!.cash).toBe(1_029_000);
    const civic = toA({ 1: { owner: "a", zone: "civic" } }, 400);
    expect(civic.events.find((e) => e.type === "cityIncome")).toMatchObject({ net: -1_000, grant: 20_000 });
    expect(civic.state.players[0]!.cash).toBe(19_400);
  });

  it("nothing for a non-poorest player, on a tie, or when the field is absent", () => {
    expect(types(toA({}, 3_000_000).events)).not.toContain("cityIncome");
    expect(types(toA({}, 2_000_000).events)).not.toContain("cityIncome"); // tie
    expect(types(toA({}, 1_000_000, 0).events)).not.toContain("cityIncome");
    const plain = toA({ 1: { owner: "a", zone: "residential" } }, 3_000_000);
    expect(plain.events.find((e) => e.type === "cityIncome")).not.toHaveProperty("grant");
  });
});

describe("comeback: leader levy", () => {
  const toA = (aCash: number, rate = 0.5, zone: "residential" | "civic" = "residential") => {
    const base = cityGame(2, { balance: { city: { ...TEST_CITY, leaderLevyRate: rate } } });
    const s = patch(setup(base, { who: 1, at: 5, dice: [1, 2], props: { 1: { owner: "a", zone } } }), (d) => void (d.players[0]!.cash = aCash));
    return roll(deepFreeze(s));
  };
  const income = (r: ReturnType<typeof toA>) => r.events.find((e) => e.type === "cityIncome") as Extract<GameEvent, { type: "cityIncome" }>;

  it("the strictly richest player pays round(rate × gross city income), subtracted from net", () => {
    const off = income(toA(3_000_000, 0));
    expect(off).not.toHaveProperty("levy");
    expect(off.gross).toBeGreaterThan(0);
    const res = toA(3_000_000);
    const ev = income(res);
    const levy = Math.round(0.5 * off.gross);
    expect(ev).toMatchObject({ gross: off.gross, upkeep: off.upkeep, levy, net: off.gross - off.upkeep - levy });
    expect(res.state.players[0]!.cash).toBe(3_000_000 + off.gross - off.upkeep - levy);
  });

  it("nothing for a non-leader, on a tie (shared strict-leader rule), or without gross income", () => {
    expect(income(toA(1_000_000))).not.toHaveProperty("levy");
    const s = cityGame(2, { balance: { city: { ...TEST_CITY, leaderLevyRate: 0.5 } } });
    expect(leaderLevyOf(s, "a", 100_000)).toBe(0); // tie at the start
    const rich = patch(s, (d) => void (d.players[0]!.cash += 1));
    expect(leaderLevyOf(rich, "a", 100_000)).toBe(50_000);
    expect(leaderLevyOf(rich, "a", 0)).toBe(0);
  });
});

describe("comeback: tenant relief", () => {
  // a rolls 1+3 onto b's parcel 4 (Harbor Hop, 130K): level-0 residential toll 26K.
  const land = (aCash: number, rate = 0.5, players = 2, mod?: (d: GameState) => void) => {
    const base = cityGame(players, { balance: { city: { ...TEST_CITY, tenantReliefRate: rate } } });
    const s = patch(setup(base, { at: 0, dice: [1, 3], cash: aCash, props: { 4: { owner: "b", zone: "residential" } } }), (d) => mod?.(d));
    return roll(deepFreeze(s)).events.find((e) => e.type === "tollPaid");
  };

  it("cuts a toll paid by the strictly poorest to the strictly richest", () => {
    expect(land(1_000_000)).toMatchObject({ from: "a", to: "b", amount: 13_000 });
  });

  it("full toll otherwise: payer not poorest, owner not richest, or rate absent", () => {
    expect(land(3_000_000)).toMatchObject({ amount: 26_000 });
    expect(land(1_000_000, 0)).toMatchObject({ amount: 26_000 });
    // 3 players: c is richer than the owner b.
    expect(land(1_000_000, 0.5, 3, (d) => void (d.players[2]!.cash = 5_000_000))).toMatchObject({ amount: 26_000 });
    expect(land(1_000_000, 0.5, 3, (d) => void (d.players[2]!.cash = 1_500_000))).toMatchObject({ amount: 13_000 });
  });
});

describe("mayor perks", () => {
  const PERKS: CityConfig["perks"] = {
    planner: { rezoneCostFactor: 0.5, happiness: 10 },
    baron: { pollutionFactor: 0.5 },
    shopkeeper: { incomeFactor: { commercial: 1.5 } },
    patron: { civicDistrictExtra: 1 },
  };
  const PK: CityConfig = { ...TEST_CITY, perks: PERKS, rezoneCostRate: 0.2, civicDistrictBonus: 0.5 };
  const perked = (perks: Partial<Record<PlayerId, PerkId>>, props: Props, city: CityConfig = PK) =>
    patch(setup(cityGame(2, { balance: { city } }), { props }), (d) => {
      for (const p of d.players) if (perks[p.id]) p.perk = perks[p.id];
    });

  it("createGame keeps a perk only when balance.city.perks defines it", () => {
    const players = (perk: PerkId) => [
      { id: "a", name: "A", color: "#000", isBot: false, perk },
      { id: "b", name: "B", color: "#000", isBot: false },
    ];
    const make = (balance: BalanceConfig) => createGame({ seed: 1, map: testMap, balance, fortuneDeck, players: players("baron") });
    expect(make({ ...testBalance, city: PK }).players.map((p) => p.perk)).toEqual(["baron", undefined]);
    expect(make(testBalance).players[0]).not.toHaveProperty("perk");
    expect(make({ ...testBalance, city: TEST_CITY }).players[0]).not.toHaveProperty("perk");
    expect(make({ ...testBalance, city: { ...PK, perks: { planner: {} } } }).players[0]).not.toHaveProperty("perk");
  });

  it("Urban Planner: half-price rezoning and +happiness", () => {
    const ind = { owner: "a" as const, zone: "industrial" as const, value: 130_000 };
    expect(rezoneCost(perked({}, { 4: ind }), 4)).toBe(26_000);
    expect(rezoneCost(perked({ a: "planner" }, { 4: ind }), 4)).toBe(13_000);
    expect(rezoneCost(perked({ b: "planner" }, { 4: ind }), 4)).toBe(26_000);
    const s = deepFreeze(patch(roll(setup(cityGame(2, { balance: { city: PK } }), { at: 0, dice: [1, 3], props: { 4: ind } })).state, (d) => {
      d.players[0]!.perk = "planner";
    }));
    const { events } = act(s, { type: "rezone", playerId: "a", zone: "commercial" });
    expect(events).toEqual([{ type: "rezoned", playerId: "a", tile: 4, from: "industrial", to: "commercial", cost: 13_000 }]);
    const res = perked({ a: "planner" }, { 1: { owner: "a", zone: "residential" } });
    expect(cityStatsOf(res, "a").happiness).toBe(60);
    expect(parcelIncome(res, 1)).toBe(12_000); // 100K × 0.1 × 60/50
  });

  it("Industrial Baron: own pollution and the adjacency penalty it causes are scaled", () => {
    const own = { 1: { owner: "a" as const, zone: "residential" as const }, 2: { owner: "a" as const, zone: "industrial" as const, level: 1 } };
    expect(cityStatsOf(perked({}, own), "a")).toMatchObject({ happiness: 30, pollution: 10 });
    expect(cityStatsOf(perked({ a: "baron" }, own), "a")).toMatchObject({ happiness: 40, pollution: 5 });
    const rival = { 1: { owner: "a" as const, zone: "residential" as const }, 2: { owner: "b" as const, zone: "industrial" as const, level: 1 } };
    expect(cityStatsOf(perked({}, rival), "a").happiness).toBe(40);
    expect(cityStatsOf(perked({ b: "baron" }, rival), "a").happiness).toBe(45);
    expect(cityStatsOf(perked({ a: "baron" }, rival), "a").happiness).toBe(40);
  });

  it("Shopkeeper: own commercial income × factor, nobody else's", () => {
    const props = { 4: { owner: "a" as const, zone: "commercial" as const }, 1: { owner: "b" as const, zone: "commercial" as const } };
    expect(parcelIncome(perked({}, props), 4)).toBe(6_500); // 130K × 0.1 × demand 0.5
    const s = perked({ a: "shopkeeper" }, props);
    expect(parcelIncome(s, 4)).toBe(9_750);
    expect(parcelIncome(s, 1)).toBe(5_000);
    expect(cityStatsOf(s, "a").gross).toBe(9_750);
  });

  it("Civic Patron: own civic parcels count extra toward the civic district bonus", () => {
    const props = { 4: { owner: "a" as const, zone: "industrial" as const }, 6: { owner: "a" as const, zone: "civic" as const } };
    expect(parcelIncome(perked({}, props), 4)).toBe(19_500); // × (1 + 0.5)
    expect(parcelIncome(perked({ a: "patron" }, props), 4)).toBe(26_000); // × (1 + 0.5 × 2)
    expect(parcelIncome(perked({ a: "patron" }, props), 6)).toBe(0);
  });

  it("perks are ignored outside city mode", () => {
    const s = patch(setup(game(2), { props: { 4: { owner: "a" } } }), (d) => {
      d.players[0]!.perk = "shopkeeper";
    });
    expect(parcelIncome(s, 4)).toBe(0);
    expect(rezoneCost(s, 4)).toBeNull();
  });
});
