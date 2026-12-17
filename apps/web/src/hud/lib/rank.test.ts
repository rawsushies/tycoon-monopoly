import { describe, expect, it } from "vitest";
import { rankPlayers, worthFraction } from "./rank";

describe("rankPlayers", () => {
  it("sorts by worth and sinks bankrupt players", () => {
    const order = rankPlayers([
      { id: "a", worth: 100, bankrupt: false },
      { id: "b", worth: 300, bankrupt: false },
      { id: "c", worth: 900, bankrupt: true },
      { id: "d", worth: 200, bankrupt: false },
    ]);
    expect(order).toEqual(["b", "d", "a", "c"]);
  });
  it("keeps the previous order on ties, then seat order", () => {
    const tied = [
      { id: "a", worth: 5, bankrupt: false },
      { id: "b", worth: 5, bankrupt: false },
    ];
    expect(rankPlayers(tied)).toEqual(["a", "b"]);
    expect(rankPlayers(tied, ["b", "a"])).toEqual(["b", "a"]);
  });
});

describe("worthFraction", () => {
  it("is relative to the leader with a visible floor", () => {
    expect(worthFraction(50, 100)).toBe(0.5);
    expect(worthFraction(1, 1000)).toBe(0.06);
    expect(worthFraction(0, 100)).toBe(0);
    expect(worthFraction(10, 0)).toBe(0);
  });
});
