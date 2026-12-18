import { describe, expect, it } from "vitest";
import type { GameEvent, GameState } from "@dd/engine";
import { adjacencyNotes, cityStatsOf, isCityMode, parcelIncome, zoneForecasts } from "./city";
import { createMatch, legalActions } from "./engineAdapter";
import { fxListForEvent } from "./fx";
import { describeEvent } from "./describe";
import { winReasonText, winReasonTitle } from "./labels";
import { playersFromSetup } from "./setup";
import { suggestZone } from "../hud/panels/BuildPanel";

const base = (): GameState => createMatch(3, playersFromSetup({ playerName: "Ada", bots: ["normal"], seed: "" }));

describe("city presentation helpers", () => {
  it("reads city stats and parcel income from the engine in city mode", () => {
    const g = base();
    expect(isCityMode(g)).toBe(true);
    const p0 = g.players[0]!.id;
    const s: GameState = { ...g, properties: { 1: { owner: p0, level: 1, value: 250_000, zone: "residential" } } };
    expect(cityStatsOf(s, p0)?.population).toBeGreaterThan(0);
    expect(parcelIncome(s, 1)).toBeGreaterThan(0);
  });

  it("describes neighbour effects and full districts", () => {
    const g = base();
    const p0 = g.players[0]!.id;
    const s: GameState = {
      ...g,
      properties: {
        1: { owner: p0, level: 0, value: 100_000, zone: "residential" },
        2: { owner: p0, level: 1, value: 200_000, zone: "civic" },
      },
    };
    const notes = adjacencyNotes(s, 1).map((n) => n.text);
    expect(notes.some((t) => t.startsWith("Park next door"))).toBe(true);
    expect(notes.some((t) => t.startsWith("Full district"))).toBe(true);
  });

  it("suggests industrial next to own works, else homes on an empty city", () => {
    const g = base();
    const p0 = g.players[0]!.id;
    expect(suggestZone(g, p0, 2)).toBe("residential");
    const s: GameState = { ...g, properties: { 1: { owner: p0, level: 0, value: 100_000, zone: "industrial" } } };
    expect(suggestZone(s, p0, 2)).toBe("industrial");
  });

  it("fans city income out into one floating label per earning parcel", () => {
    const e: GameEvent = { type: "cityIncome", playerId: "p0", gross: 30, upkeep: 5, net: 25, population: 10, happiness: 50, parcels: [{ tile: 1, income: 20 }, { tile: 2, income: 0 }, { tile: 4, income: 10 }] };
    const fx = fxListForEvent(e, (n) => String(n));
    expect(fx.map((f) => [f.kind, f.tile, f.label])).toEqual([["income", 1, "+20"], ["income", 4, "+10"]]);
    const grant = fxListForEvent({ ...e, parcels: [], grant: 60 }, (n) => String(n));
    expect(grant).toEqual([{ kind: "income", tile: "player", playerId: "p0", label: "Council grant +60", delay: 0 }]);
    expect(fxListForEvent({ type: "zoned", playerId: "p0", tile: 3, zone: "civic" }, String)).toEqual([{ kind: "zone", tile: 3, zone: "civic" }]);
  });

  it("labels the metropolis win and city events", () => {
    expect(winReasonTitle("metropolis")).toBe("Metropolis");
    expect(winReasonText("metropolis")).toMatch(/metropolis/i);
    const g = base();
    expect(describeEvent({ type: "zoned", playerId: g.players[0]!.id, tile: 1, zone: "commercial" }, g)).toMatch(/Commercial/);
  });

  it("forecasts each zone's income and population change with the engine, without touching the state", () => {
    const g = base();
    const p0 = g.players[0]!.id;
    const s: GameState = { ...g, current: 0, phase: { type: "awaitBuild", tile: 1, minLevel: 0, maxLevel: 0, needsZone: true } };
    const legal = legalActions(s);
    const fc = zoneForecasts(s, p0, legal);
    expect(Object.keys(fc).sort()).toEqual(["civic", "commercial", "industrial", "residential"]);
    expect(fc.residential!.population).toBeGreaterThan(0);
    expect(fc.commercial!.population).toBe(0);
    expect(fc.industrial!.income).toBeGreaterThan(0);
    expect(s.properties[1]).toBeUndefined();
    expect(zoneForecasts(s, p0, [])).toEqual({});
  });
});
