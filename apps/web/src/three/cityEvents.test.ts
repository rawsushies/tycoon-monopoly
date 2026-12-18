import { describe, expect, it } from "vitest";
import type { FortuneCard, GameState, PropertyState } from "@dd/engine";
import { createMatch } from "../game/engineAdapter";
import { playersFromSetup } from "../game/setup";
import { cityShowFor, ghostsOf, metropolisBeacon, parcelsOf, tallestParcel } from "./cityEventsModel";

const base = (): GameState => createMatch(3, playersFromSetup({ playerName: "Ada", bots: ["normal"], seed: "" }));
const cityTiles = (g: GameState) => g.map.tiles.flatMap((t, i) => (t.kind === "city" ? [i] : []));
const card = (id: string, effect: FortuneCard["effect"]): FortuneCard => ({ id, title: id, text: "", effect });

describe("city event shows", () => {
  it("maps city cards to their 3D show", () => {
    expect(cityShowFor(card("boom-town", { type: "cityBoom", multiplier: 2 }))).toBe("boom");
    expect(cityShowFor(card("tourist-wave", { type: "cityBoom", multiplier: 1 }))).toBe("tour");
    expect(cityShowFor(card("smog-audit", { type: "smogFine", perUnit: 1 }))).toBe("smog");
    expect(cityShowFor(card("street-fair", { type: "festival", perUnit: 1 }))).toBe("fair");
    expect(cityShowFor(card("x", { type: "gainCash", amount: 1 }))).toBeNull();
  });

  it("finds a player's parcels by zone and crowns the tallest", () => {
    const g = base();
    const [a, b] = g.players.map((p) => p.id);
    const [t0, t1, t2] = cityTiles(g);
    const props: Record<number, PropertyState> = {
      [t0!]: { owner: a!, level: 1, value: 100, zone: "industrial" },
      [t1!]: { owner: a!, level: 3, value: 300, zone: "civic" },
      [t2!]: { owner: b!, level: 4, value: 900, zone: "civic" },
    };
    expect(parcelsOf(g, props, a!)).toEqual([t0, t1]);
    expect(parcelsOf(g, props, a!, "industrial")).toEqual([t0]);
    expect(tallestParcel(g, props, a!)).toBe(t1);
    expect(ghostsOf(g, props, b!)).toEqual([{ tile: t2, level: 4, zone: "civic", landmark: true }]);
  });

  it("lights a beacon only near the metropolis target", () => {
    const g = base();
    const a = g.players[0]!.id;
    const tiles = cityTiles(g);
    const none: Record<number, PropertyState> = { [tiles[0]!]: { owner: a, level: 1, value: 100, zone: "residential" } };
    expect(metropolisBeacon(g, none, {})).toBeNull();
    const lots: Record<number, PropertyState> = {};
    for (const t of tiles) lots[t] = { owner: a, level: 4, value: 900, zone: "residential" };
    const b = metropolisBeacon(g, lots, {});
    expect(b?.owner).toBe(a);
    expect(b!.progress).toBeGreaterThanOrEqual(0.8);
    expect(metropolisBeacon(g, lots, { [a]: true })).toBeNull();
  });
});
