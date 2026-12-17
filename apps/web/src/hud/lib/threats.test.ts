import { describe, expect, it } from "vitest";
import type { GameState, PropertyState } from "@dd/engine";
import { defaultBalance } from "@dd/content";
import { testBalance } from "@dd/content/testing";
import { makeFixture } from "../../dev/fixtures";
import { detectThreats, newThreats } from "./threats";

const prop = (owner: string, level = 0): PropertyState => ({ owner, level, value: 100_000 });

function cityIndexes(state: GameState, group: string): number[] {
  return state.map.tiles.flatMap((t, i) => (t.kind === "city" && t.group === group ? [i] : []));
}

/** Classic rules (full side, 3 groups, no resort takeovers) from the frozen test balance. */
function emptyState(): GameState {
  const base = makeFixture("roll");
  return { ...base, balance: testBalance, properties: {} };
}

/** Shipping Phase 2 rules (5 of 6 lots on a side, groups by city count, resort takeovers). */
function phase2State(): GameState {
  const base = makeFixture("roll");
  const { byPlayerCount: _ignored, ...balance } = defaultBalance;
  return { ...base, balance, properties: {} };
}

describe("detectThreats", () => {
  it("finds nothing on an empty board", () => {
    expect(detectThreats(emptyState())).toEqual([]);
  });

  it("flags a line that is one tile from complete", () => {
    const s = emptyState();
    const L = s.map.sideLength;
    const line = Array.from({ length: L - 1 }, (_, i) => i + 1).filter((i) => ["city", "resort"].includes(s.map.tiles[i]?.kind ?? ""));
    const props: Record<number, PropertyState> = {};
    line.slice(0, -1).forEach((t) => (props[t] = prop("p1")));
    const threats = detectThreats({ ...s, properties: props });
    const t = threats.find((x) => x.reason === "lineMonopoly");
    expect(t?.playerId).toBe("p1");
    expect(t?.missingTile).toBe(line[line.length - 1]);
  });

  it("ignores a missing tile that is a rival landmark", () => {
    const s = emptyState();
    const L = s.map.sideLength;
    const line = Array.from({ length: L - 1 }, (_, i) => i + 1).filter((i) => ["city", "resort"].includes(s.map.tiles[i]?.kind ?? ""));
    const props: Record<number, PropertyState> = {};
    line.slice(0, -1).forEach((t) => (props[t] = prop("p1")));
    props[line[line.length - 1]!] = prop("p2", 4);
    expect(detectThreats({ ...s, properties: props }).filter((x) => x.reason === "lineMonopoly")).toEqual([]);
  });

  it("flags the last resort", () => {
    const s = emptyState();
    const resorts = s.map.tiles.flatMap((t, i) => (t.kind === "resort" ? [i] : []));
    const props: Record<number, PropertyState> = {};
    resorts.slice(1).forEach((t) => (props[t] = prop("p2")));
    const t = detectThreats({ ...s, properties: props }).find((x) => x.reason === "resortMonopoly");
    expect(t).toMatchObject({ playerId: "p2", missingTile: resorts[0], noun: "resort" });
  });

  it("only warns about a group when the player already holds the other groups", () => {
    const s = emptyState();
    const groups = s.map.groups.map((g) => g.id);
    const first = cityIndexes(s, groups[0]!);
    const props: Record<number, PropertyState> = {};
    first.slice(1).forEach((t) => (props[t] = prop("p1")));
    // Needs 3 complete groups: 0 complete + one almost is not a threat yet.
    expect(detectThreats({ ...s, properties: props }).filter((x) => x.reason === "groupMonopoly")).toEqual([]);
    // Two complete groups plus a nearly complete third is.
    for (const g of [groups[1]!, groups[2]!]) cityIndexes(s, g).forEach((t) => (props[t] = prop("p1")));
    const found = detectThreats({ ...s, properties: props }).find((x) => x.reason === "groupMonopoly");
    expect(found).toMatchObject({ playerId: "p1", missingTile: first[0], noun: "city" });
  });

  it("uses the shipping rules: 4 of 6 lots on a side is a line threat", () => {
    const s = phase2State();
    const line = Array.from({ length: s.map.sideLength - 1 }, (_, i) => i + 1).filter((i) =>
      ["city", "resort"].includes(s.map.tiles[i]?.kind ?? ""),
    );
    const props: Record<number, PropertyState> = {};
    line.slice(0, 4).forEach((t) => (props[t] = prop("p1")));
    const t = detectThreats({ ...s, properties: props }).find((x) => x.reason === "lineMonopoly");
    expect(t).toMatchObject({ playerId: "p1", noun: "tile" });
    expect(line.slice(4)).toContain(t?.missingTile);
  });

  it("uses the shipping rules: a rival resort can still be taken over, so it is a threat", () => {
    const s = phase2State();
    const resorts = s.map.tiles.flatMap((t, i) => (t.kind === "resort" ? [i] : []));
    const props: Record<number, PropertyState> = {};
    resorts.slice(1).forEach((t) => (props[t] = prop("p2")));
    props[resorts[0]!] = prop("p3");
    const t = detectThreats({ ...s, properties: props }).find((x) => x.reason === "resortMonopoly" && x.playerId === "p2");
    expect(t?.missingTile).toBe(resorts[0]);
  });

  it("returns no threats once the game is over", () => {
    const s = makeFixture("over");
    expect(detectThreats(s)).toEqual([]);
  });
});

describe("newThreats", () => {
  it("returns only unseen keys", () => {
    const a = { playerId: "p1", reason: "lineMonopoly", missingTile: 3, noun: "tile", key: "p1:lineMonopoly:3" } as const;
    const b = { ...a, missingTile: 5, key: "p1:lineMonopoly:5" };
    expect(newThreats([a], [a, b])).toEqual([b]);
  });
});
