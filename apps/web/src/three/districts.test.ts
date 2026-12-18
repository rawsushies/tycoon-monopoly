import { describe, expect, it } from "vitest";
import type { GameState, PropertyState, Zone } from "@dd/engine";
import { createMatch } from "../game/engineAdapter";
import { playersFromSetup } from "../game/setup";
import { ownedDistricts } from "./districtsModel";
import { lotSideFor } from "./tileModels";

const base = (): GameState => createMatch(3, playersFromSetup({ playerName: "Ada", bots: ["normal"], seed: "" }));

function districtTiles(g: GameState, group: string): number[] {
  return g.map.tiles.flatMap((t, i) => (t.kind === "city" && t.group === group ? [i] : []));
}

const own = (owner: string, zone?: Zone): PropertyState => ({ owner, level: 1, value: 100_000, ...(zone ? { zone } : {}) });

describe("district banners", () => {
  it("shows nothing until one player owns every parcel of a district", () => {
    const g = base();
    const [p0, p1] = g.players.map((p) => p.id);
    const tiles = districtTiles(g, g.map.groups[0]!.id);
    const props: Record<number, PropertyState> = {};
    tiles.forEach((t, i) => (props[t] = own(i === 0 ? p1! : p0!, "residential")));
    expect(ownedDistricts(g, props)).toEqual([]);
  });

  it("marks a full district, and a hub when every parcel shares one zone", () => {
    const g = base();
    const p0 = g.players[0]!.id;
    const tiles = districtTiles(g, g.map.groups[0]!.id);
    const mixed: Record<number, PropertyState> = {};
    tiles.forEach((t, i) => (mixed[t] = own(p0, i === 0 ? "civic" : "residential")));
    const [d] = ownedDistricts(g, mixed);
    expect(d).toMatchObject({ owner: p0, hub: null, color: g.players[0]!.color });
    expect(d!.w).toBeGreaterThan(0);

    const hub: Record<number, PropertyState> = {};
    tiles.forEach((t) => (hub[t] = own(p0, "commercial")));
    expect(ownedDistricts(g, hub)[0]?.hub).toBe("commercial");
  });
});

describe("parcel lots", () => {
  it("builds on the outer half of side-column parcels and the back half elsewhere", () => {
    expect(lotSideFor("city", 0, false)).toBe("back");
    expect(lotSideFor("city", 2, false)).toBe("back");
    expect(lotSideFor("city", 1, false)).toBe("left");
    expect(lotSideFor("city", 3, false)).toBe("right");
    expect(lotSideFor("resort", 1, false)).toBe("back");
    expect(lotSideFor("city", 1, true)).toBe("back");
  });
});
