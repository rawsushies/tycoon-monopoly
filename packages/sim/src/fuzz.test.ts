/** Property/fuzz test: random-legal and bot-driven city games on both maps, with frozen states. */
import { chooseAction, makeRng } from "@dd/bots";
import { defaultBalance, fortuneDeck, harborBay, sunnyMetro } from "@dd/content";
import type { Action, GameEvent, GameState, MapDef } from "@dd/engine";
import { applyAction, createGame, getLegalActions, isCityMode } from "@dd/engine";
import { describe, expect, it } from "vitest";

const deepFreeze = <T>(o: T): T => {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
};

function start(map: MapDef, players: number, seed: number): GameState {
  return deepFreeze(
    createGame({
      seed,
      map,
      balance: defaultBalance,
      fortuneDeck,
      players: Array.from({ length: players }, (_, i) => ({
        id: `p${i}`, name: `P${i}`, color: "#000", isBot: true, botLevel: (["easy", "normal", "hard"] as const)[i % 3],
      })),
    }),
  );
}

function checkInvariants(s: GameState): void {
  const city = isCityMode(s);
  for (const p of s.players) {
    expect(Number.isInteger(p.cash) && p.cash >= 0, `cash ${p.id}=${p.cash}`).toBe(true);
    if (p.bankrupt) expect(Object.values(s.properties).some((x) => x.owner === p.id)).toBe(false);
  }
  for (const [k, prop] of Object.entries(s.properties)) {
    const def = s.map.tiles[Number(k)]!;
    expect(def.kind === "city" || def.kind === "resort").toBe(true);
    expect(s.players.some((p) => p.id === prop.owner && !p.bankrupt)).toBe(true);
    if (def.kind === "resort") expect(prop.zone).toBeUndefined();
    else if (city) expect(prop.zone, `parcel ${k} unzoned`).toBeDefined();
    expect(prop.level).toBeGreaterThanOrEqual(0);
    expect(prop.level).toBeLessThanOrEqual(s.balance.landmarkLevel);
    expect(Number.isInteger(prop.value)).toBe(true);
  }
  if (s.phase.type === "awaitBuild") {
    const prop = s.properties[s.phase.tile];
    const def = s.map.tiles[s.phase.tile]!;
    expect(def.kind === "city" || def.kind === "resort").toBe(true);
    if (s.phase.needsZone) expect(city && def.kind === "city" && (!prop || !prop.zone)).toBe(true);
    expect(s.phase.maxLevel).toBeGreaterThanOrEqual(prop ? prop.level : -1);
  }
  if (!s.winner) expect(getLegalActions(s).length).toBeGreaterThan(0);
  else expect(getLegalActions(s)).toEqual([]);
}

function play(map: MapDef, players: number, seed: number, mode: "random" | "bot", log: Action[]): GameState {
  let s = start(map, players, seed);
  const rng = makeRng(seed * 7919 + 13);
  for (let step = 0; step < 6000 && !s.winner; step++) {
    const legal = getLegalActions(s);
    // Every legal action must be accepted by the reducer (legal vs apply agreement), sampled.
    if (step % 5 === 0) {
      for (const a of legal) {
        const r = applyAction(s, a);
        expect(r.ok, `${a.type} rejected: ${r.ok ? "" : r.error}`).toBe(true);
      }
    }
    const a = mode === "random" ? legal[Math.floor(rng() * legal.length)]! : chooseAction(s, legal, { rng });
    expect(legal).toContain(a);
    log.push(a);
    const r = applyAction(s, a);
    if (!r.ok) throw new Error(r.error);
    const ev: GameEvent[] = r.events;
    for (const e of ev) if (e.type === "cityIncome") expect(Number.isInteger(e.net)).toBe(true);
    s = deepFreeze(r.state);
    checkInvariants(s);
  }
  return s;
}

describe("city fuzz", () => {
  for (const [name, map] of [["sunnyMetro", sunnyMetro], ["harborBay", harborBay]] as const) {
    for (const mode of ["random", "bot"] as const) {
      it(`${name} ${mode}: invariants and determinism`, () => {
        for (let seed = 1; seed <= 12; seed++) {
          const players = 2 + (seed % 3);
          const log: Action[] = [];
          const end = play(map, players, seed, mode, log);
          // Replay the exact action list: identical final state.
          let s = start(map, players, seed);
          for (const a of log) {
            const r = applyAction(s, a);
            if (!r.ok) throw new Error(r.error);
            s = r.state;
          }
          expect(s).toEqual(end);
        }
      }, 120_000);
    }
  }
});
