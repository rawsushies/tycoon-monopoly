import { describe, expect, it } from "vitest";
import type { GameEvent } from "@dd/engine";
import { makeFixture } from "../../dev/fixtures";
import { emptyStats, isBigToll, landmarksOwned, recordEvent, totalLandmarks } from "./stats";

const toll = (amount: number): GameEvent => ({ type: "tollPaid", from: "p0", to: "p1", tile: 4, amount });

describe("recordEvent", () => {
  it("keeps only the biggest toll", () => {
    let s = emptyStats();
    s = recordEvent(s, toll(100), 4);
    s = recordEvent(s, toll(500), 4);
    s = recordEvent(s, toll(200), 4);
    expect(s.biggestToll?.amount).toBe(500);
  });
  it("counts landmarks and takeovers per player", () => {
    let s = emptyStats();
    s = recordEvent(s, { type: "built", playerId: "p2", tile: 3, level: 3, cost: 1 }, 4);
    expect(s.landmarksBuilt).toEqual({});
    s = recordEvent(s, { type: "built", playerId: "p2", tile: 3, level: 4, cost: 1 }, 4);
    s = recordEvent(s, { type: "takenOver", playerId: "p1", from: "p2", tile: 3, price: 1 }, 4);
    expect(s.landmarksBuilt).toEqual({ p2: 1 });
    expect(s.takeovers).toEqual({ p1: 1 });
  });
});

describe("board counts", () => {
  it("counts landmarks from state", () => {
    const state = makeFixture("roll");
    expect(totalLandmarks(state)).toBe(1);
    expect(landmarksOwned(state, "p2")).toBe(1);
    expect(landmarksOwned(state, "p0")).toBe(0);
  });
  it("big tolls scale with starting cash", () => {
    const state = makeFixture("roll");
    expect(isBigToll(100_000, state)).toBe(false);
    expect(isBigToll(400_000, state)).toBe(true);
  });
});
