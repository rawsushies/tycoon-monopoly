import { describe, expect, it } from "vitest";
import { DEFAULT_SETUP, parseSetup, playersFromSetup, resolveSeed } from "./setup";
import { tilePlacement } from "./boardLayout";
import { createMatch, mapById, MAPS } from "./engineAdapter";

describe("setup", () => {
  it("sanitises stored setups", () => {
    expect(parseSetup(null)).toEqual(DEFAULT_SETUP);
    expect(parseSetup({ playerName: "Kiki", bots: ["hard", "nope", "easy"], seed: "42" })).toEqual({
      playerName: "Kiki",
      bots: ["hard", "easy"],
      seed: "42",
      perk: "planner",
    });
  });

  it("keeps a valid perk, defaults junk, and gives perks to players (none for the daily)", () => {
    expect(parseSetup({ playerName: "Kiki", bots: ["easy"], seed: "", perk: "baron" }).perk).toBe("baron");
    expect(parseSetup({ playerName: "Kiki", bots: ["easy"], seed: "", perk: "wizard" }).perk).toBe("planner");
    const setup = { playerName: "Kiki", bots: ["easy", "normal", "hard"] as const, seed: "5", perk: "shopkeeper" as const };
    const players = playersFromSetup({ ...setup, bots: [...setup.bots] }, 5);
    expect(players[0]!.perk).toBe("shopkeeper");
    expect(new Set(players.slice(1).map((p) => p.perk)).size).toBe(3);
    const game = createMatch(5, players);
    expect(game.players.map((p) => p.perk)).toEqual(players.map((p) => p.perk));
    expect(playersFromSetup({ ...setup, bots: [...setup.bots], noPerks: true }, 5).every((p) => p.perk === undefined)).toBe(true);
  });

  it("keeps a chosen map id and drops junk", () => {
    expect(parseSetup({ playerName: "Kiki", bots: ["easy"], seed: "", mapId: "harbor" }).mapId).toBe("harbor");
    expect(parseSetup({ playerName: "Kiki", bots: ["easy"], seed: "", mapId: 7 }).mapId).toBeUndefined();
  });

  it("builds a match on every map, falling back to the first for unknown ids", () => {
    for (const m of MAPS) {
      const game = createMatch(1, playersFromSetup({ playerName: "Kiki", bots: ["easy"], seed: "" }), m.id);
      expect(game.map.id).toBe(m.id);
    }
    expect(mapById("nope").id).toBe(MAPS[0]!.id);
  });

  it("resolves seeds deterministically", () => {
    expect(resolveSeed("42")).toBe(42);
    expect(resolveSeed("banana")).toBe(resolveSeed("banana"));
    expect(resolveSeed("", () => 7)).toBe(7);
  });

  it("puts the human in seat 0", () => {
    const players = playersFromSetup({ playerName: "Kiki", bots: ["easy"], seed: "" });
    expect(players.map((p) => [p.name, p.isBot])).toEqual([
      ["Kiki", false],
      ["Mochi", true],
    ]);
  });
});

describe("tilePlacement", () => {
  it("places corners at the four corners of the ring", () => {
    const corners = [0, 8, 16, 24].map((i) => tilePlacement(i, 8));
    expect(corners.every((c) => c.corner)).toBe(true);
    expect(corners[0]!.x).toBeGreaterThan(0);
    expect(corners[0]!.z).toBeGreaterThan(0);
    expect(corners[2]!.x).toBeLessThan(0);
    expect(corners[2]!.z).toBeLessThan(0);
  });
});
