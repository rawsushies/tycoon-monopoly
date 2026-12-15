/**
 * Hand-built GameState fixtures for the bot tests. Deliberately independent of the engine's
 * runtime (which may still be a stub): `legalFor` mirrors docs/RULES.md closely enough for tests.
 */
import type { Action, GameState, Phase, PlayerState, PropertyState, TileIndex } from "@dd/engine";
import { fortuneDeck } from "@dd/content";
import { testBalance, testMap } from "@dd/content/testing";
import { buildCostOf, ownedTiles, priceOf } from "./analysis";

export interface FixtureOptions {
  players?: Partial<PlayerState>[];
  /** tile -> [owner index, level] (value derived from build costs unless given). */
  owned?: Record<number, [number, number] | [number, number, number]>;
  phase?: Phase;
  current?: number;
  round?: number;
  galaTile?: TileIndex | null;
  rng?: number;
}

export function makeState(opts: FixtureOptions = {}): GameState {
  const setups = opts.players ?? [{}, {}, {}, {}];
  const players: PlayerState[] = setups.map((p, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    color: "#000",
    isBot: true,
    botLevel: "normal",
    cash: testBalance.startingCash,
    position: 0,
    islandTurns: 0,
    doublesInRow: 0,
    bankrupt: false,
    luckCharges: 0,
    ...p,
  }));
  const base: GameState = {
    map: testMap,
    balance: testBalance,
    fortuneDeck,
    seed: 1,
    rng: opts.rng ?? 12345,
    players,
    properties: {},
    current: opts.current ?? 0,
    round: opts.round ?? 5,
    phase: opts.phase ?? { type: "awaitRoll" },
    galaTile: opts.galaTile ?? null,
    extraRoll: false,
    lastRoll: null,
    winner: null,
  };
  const properties: Record<TileIndex, PropertyState> = {};
  for (const [t, spec] of Object.entries(opts.owned ?? {})) {
    const tile = Number(t);
    const [ownerIdx, level, value] = spec;
    properties[tile] = {
      owner: `p${ownerIdx}`,
      level,
      value: value ?? buildCostOf(base, tile, -1, level),
    };
  }
  return { ...base, properties };
}

/** Rough legal-action enumeration per RULES.md (tests only). */
export function legalFor(state: GameState): Action[] {
  const me = state.players[state.current]!;
  const playerId = me.id;
  const phase = state.phase;
  switch (phase.type) {
    case "awaitRoll": {
      const out: Action[] = [{ type: "roll", playerId }];
      if (me.islandTurns > 0 && me.cash >= state.balance.bail)
        out.push({ type: "payBail", playerId });
      return out;
    }
    case "awaitBuild": {
      const out: Action[] = [];
      for (let l = phase.minLevel; l <= phase.maxLevel; l++)
        out.push({ type: "build", playerId, level: l });
      out.push({ type: "skip", playerId });
      return out;
    }
    case "awaitTakeover":
      return [
        { type: "takeover", playerId },
        { type: "skip", playerId },
      ];
    case "awaitJetTarget":
      return state.map.tiles
        .map((_, t) => t)
        .filter((t) => t !== me.position)
        .map((tile) => ({ type: "jet", playerId, tile }));
    case "awaitGalaTarget": {
      const cities = ownedTiles(state, playerId).filter((t) => state.map.tiles[t]?.kind === "city");
      return [
        ...cities.map((tile): Action => ({ type: "gala", playerId, tile })),
        { type: "skip", playerId },
      ];
    }
    case "awaitLiquidation":
      return [
        ...ownedTiles(state, playerId).map((tile): Action => ({ type: "sell", playerId, tile })),
        { type: "declareBankruptcy", playerId },
      ];
    case "gameOver":
      return [];
  }
}

/** awaitBuild phase for the current player standing on `tile`, as the engine would offer it. */
export function buildPhase(state: GameState, tile: TileIndex): Phase {
  const me = state.players[state.current]!;
  const prop = state.properties[tile];
  const from = prop ? prop.level : -1;
  const kind = state.map.tiles[tile]?.kind;
  const cap =
    kind === "resort" ? 0 : from < 0 ? state.balance.maxLevelOnPurchase : from < 3 ? 3 : 4;
  const minLevel = from < 3 ? from + 1 : 4;
  let maxLevel = minLevel - 1;
  for (let l = minLevel; l <= cap; l++)
    if (buildCostOf(state, tile, from, l) <= me.cash) maxLevel = l;
  return { type: "awaitBuild", tile, minLevel, maxLevel };
}

export { priceOf };
