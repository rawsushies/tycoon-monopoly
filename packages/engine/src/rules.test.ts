import { fortuneDeck } from "@dd/content";
import { testBalance, testMap } from "@dd/content/testing";
import { describe, expect, it } from "vitest";
import { buildCost, createGame, currentPlayer, netWorth, sideOf, tollFor } from "./engine";
import { game, patch } from "./testkit";

describe("createGame", () => {
  it("sets up players on start with starting cash", () => {
    const s = game(3, { seed: 42 });
    expect(s.players.map((p) => [p.position, p.cash, p.bankrupt])).toEqual([
      [0, 2_000_000, false],
      [0, 2_000_000, false],
      [0, 2_000_000, false],
    ]);
    expect(s).toMatchObject({ round: 1, current: 0, phase: { type: "awaitRoll" }, rng: 42, galaTile: null, winner: null });
    expect(currentPlayer(s).id).toBe("a");
  });

  it("rejects invalid configs", () => {
    const base = { seed: 1, map: testMap, balance: testBalance, fortuneDeck };
    const pl = (id: string) => ({ id, name: id, color: "#000", isBot: true });
    expect(() => createGame({ ...base, players: [pl("a")] })).toThrow();
    expect(() => createGame({ ...base, players: ["a", "b", "c", "d", "e"].map(pl) })).toThrow();
    expect(() => createGame({ ...base, players: [pl("a"), pl("a")] })).toThrow();
    expect(() => createGame({ ...base, map: { ...testMap, sideLength: 7 }, players: [pl("a"), pl("b")] })).toThrow();
  });
});

describe("sideOf", () => {
  const s = game();
  it("maps tiles to sides and corners to null", () => {
    expect([0, 8, 16, 24].map((t) => sideOf(s, t))).toEqual([null, null, null, null]);
    expect([1, 7, 9, 15, 17, 23, 25, 31].map((t) => sideOf(s, t))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(sideOf(s, 32)).toBeNull();
    expect(sideOf(s, -1)).toBeNull();
  });
});

describe("buildCost", () => {
  const s = game();
  it("sums multipliers from the current level", () => {
    expect(buildCost(s, 1, -1, 0)).toBe(100_000);
    expect(buildCost(s, 1, -1, 2)).toBe(250_000);
    expect(buildCost(s, 1, 1, 3)).toBe(250_000);
    expect(buildCost(s, 1, 3, 4)).toBe(200_000);
    expect(buildCost(s, 1, 2, 2)).toBe(0);
    expect(buildCost(s, 5, -1, 0)).toBe(200_000);
  });
  it("is Infinity for invalid requests", () => {
    expect(buildCost(s, 0, -1, 0)).toBe(Infinity);
    expect(buildCost(s, 5, -1, 1)).toBe(Infinity);
    expect(buildCost(s, 1, -1, 5)).toBe(Infinity);
    expect(buildCost(s, 1, -2, 0)).toBe(Infinity);
    expect(buildCost(s, 99, -1, 0)).toBe(Infinity);
  });
});

describe("tollFor", () => {
  it("city toll by level, doubled by the gala", () => {
    let s = patch(game(), (d) => {
      d.properties[4] = { owner: "b", level: 1, value: 195_000 };
    });
    expect(tollFor(s, 4)).toBe(78_000);
    s = patch(s, (d) => {
      d.galaTile = 4;
    });
    expect(tollFor(s, 4)).toBe(156_000);
  });
  it("resort toll scales with the owner's resort count", () => {
    let s = patch(game(), (d) => {
      d.properties[5] = { owner: "b", level: 0, value: 200_000 };
    });
    expect(tollFor(s, 5)).toBe(100_000);
    s = patch(s, (d) => {
      d.properties[13] = { owner: "b", level: 0, value: 200_000 };
      d.properties[21] = { owner: "b", level: 0, value: 200_000 };
      d.properties[29] = { owner: "b", level: 0, value: 200_000 };
    });
    expect(tollFor(s, 5)).toBe(800_000);
    // More resorts than multipliers (custom balance) uses the last multiplier.
    const short = patch(s, (d) => {
      d.balance = { ...d.balance, resortTollMultipliers: [0.5] };
    });
    expect(tollFor(short, 5)).toBe(100_000);
  });
  it("is 0 for unowned, non-property, or bankrupt-owned tiles", () => {
    const s = patch(game(), (d) => {
      d.properties[4] = { owner: "b", level: 1, value: 195_000 };
      d.properties[3] = { owner: "b", level: 0, value: 0 }; // corrupt: fortune tile
      d.players[1]!.bankrupt = true;
    });
    expect(tollFor(s, 1)).toBe(0);
    expect(tollFor(s, 4)).toBe(0);
    expect(tollFor(s, 3)).toBe(0);
    expect(tollFor(s, 99)).toBe(0);
  });
});

describe("netWorth", () => {
  it("is cash plus property values", () => {
    const s = patch(game(), (d) => {
      d.properties[4] = { owner: "a", level: 1, value: 195_000 };
      d.properties[5] = { owner: "b", level: 0, value: 200_000 };
    });
    expect(netWorth(s, "a")).toBe(2_195_000);
    expect(netWorth(s, "b")).toBe(2_200_000);
    expect(netWorth(s, "zzz")).toBe(0);
  });
});
