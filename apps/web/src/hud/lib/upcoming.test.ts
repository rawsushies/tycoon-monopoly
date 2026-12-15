import { describe, expect, it } from "vitest";
import { makeFixture } from "../../dev/fixtures";
import { upcomingTiles } from "./upcoming";

describe("upcomingTiles", () => {
  const state = makeFixture("roll");

  it("returns the next six tiles in order and wraps around the board", () => {
    const next = upcomingTiles(state, 29, "p0");
    expect(next.map((t) => t.index)).toEqual([30, 31, 0, 1, 2, 3]);
    expect(next.map((t) => t.steps)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("classifies ownership relative to the viewer and reports tolls", () => {
    const next = upcomingTiles(state, 0, "p0");
    const mine = next.find((t) => t.index === 1);
    expect(mine?.relation).toBe("mine");
    expect(mine?.toll).toBeNull();
    const rival = next.find((t) => t.index === 4);
    expect(rival?.relation).toBe("rival");
    expect(rival?.ownerId).toBe("p1");
    expect(rival?.toll).toBeGreaterThan(0);
    const free = next.find((t) => t.index === 3);
    expect(["free", "none"]).toContain(free?.relation);
  });

  it("shows a land price for unowned properties", () => {
    const empty = { ...state, properties: {} };
    const free = upcomingTiles(empty, 0, "p0").filter((t) => t.relation === "free");
    expect(free.length).toBeGreaterThan(0);
    for (const t of free) expect(t.price).toBeGreaterThan(0);
  });
});
