import { describe, expect, it } from "vitest";
import { harborBay, mapleHollow, maps, sunnyMetro } from "./maps";

describe.each(maps.map((m) => [m.id, m] as const))("map %s", (_id, map) => {
  const tiles = map.tiles;
  const L = map.sideLength;

  it("has 4 sides of sideLength tiles with the engine corners", () => {
    expect(tiles).toHaveLength(4 * L);
    expect([0, L, 2 * L, 3 * L].map((i) => tiles[i]!.kind)).toEqual(["start", "island", "gala", "jetport"]);
    // The fortune deck's "Express to Payday" moves to tile 0, so start must be there.
    expect(tiles.filter((t) => ["start", "island", "gala", "jetport"].includes(t.kind))).toHaveLength(4);
  });

  it("every side has 6 lots (cities + resorts), so line monopolies are comparable", () => {
    for (let side = 0; side < 4; side++) {
      const lots = tiles.slice(side * L + 1, (side + 1) * L).filter((t) => t.kind === "city" || t.kind === "resort");
      expect(lots).toHaveLength(6);
    }
  });

  it("districts: every city has a declared group, every group has 2–4 cities, colours and names unique", () => {
    const ids = map.groups.map((g) => g.id);
    for (const t of tiles) if (t.kind === "city") expect(ids).toContain(t.group);
    for (const g of map.groups) {
      const n = tiles.filter((t) => t.kind === "city" && t.group === g.id).length;
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(4);
    }
    expect(new Set(map.groups.map((g) => g.color.toLowerCase())).size).toBe(map.groups.length);
    const names = tiles.filter((t) => t.kind === "city" || t.kind === "resort").map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    expect(tiles.filter((t) => t.kind === "resort")).toHaveLength(4);
  });
});

describe("map catalogue", () => {
  it("has unique ids, sunny metro first (the default)", () => {
    expect(maps[0]).toBe(sunnyMetro);
    expect(new Set(maps.map((m) => m.id)).size).toBe(maps.length);
  });

  it("Harbor Bay is a different layout with its own place names", () => {
    expect(harborBay.tiles.map((t) => t.kind)).not.toEqual(sunnyMetro.tiles.map((t) => t.kind));
    const sunnyNames = new Set(sunnyMetro.tiles.filter((t) => t.kind === "city" || t.kind === "resort").map((t) => t.name));
    expect(harborBay.tiles.filter((t) => (t.kind === "city" || t.kind === "resort") && sunnyNames.has(t.name))).toEqual([]);
    expect(harborBay.groups.map((g) => g.id).filter((id) => sunnyMetro.groups.some((g) => g.id === id))).toEqual([]);
  });

  it("Maple Hollow has its own names and one 4-parcel district", () => {
    const others = new Set([...sunnyMetro.tiles, ...harborBay.tiles].filter((t) => t.kind === "city" || t.kind === "resort").map((t) => t.name));
    expect(mapleHollow.tiles.filter((t) => (t.kind === "city" || t.kind === "resort") && others.has(t.name))).toEqual([]);
    const sizes = mapleHollow.groups.map((g) => mapleHollow.tiles.filter((t) => t.kind === "city" && t.group === g.id).length);
    expect(sizes.filter((n) => n === 4)).toHaveLength(1);
    expect(sizes.filter((n) => n === 2).length).toBeGreaterThanOrEqual(6);
  });
});
