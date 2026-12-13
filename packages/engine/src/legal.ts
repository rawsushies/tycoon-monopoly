/** Legal-action enumeration. `applyAction` accepts exactly these (see `isLegal`). */
import { buildCost } from "./rules";
import { ownedCities, ownedTiles } from "./state";
import type { Action, GameState, RollBias } from "./types";

export const ROLL_BIASES: readonly RollBias[] = ["odd", "even", "low", "high"];

/**
 * Every legal action for the player who must act now. Empty when the game is over.
 * `roll` is listed without a bias; when `rollBiasStrength > 0` the four biased variants are
 * listed too. (A biased roll is always *accepted*; with strength 0 the bias is simply ignored.)
 */
export function getLegalActions(state: GameState): Action[] {
  const p = state.players[state.current];
  if (!p || p.bankrupt || state.winner) return [];
  const playerId = p.id;
  const phase = state.phase;
  switch (phase.type) {
    case "awaitRoll": {
      const out: Action[] = [{ type: "roll", playerId }];
      if (state.balance.rollBiasStrength > 0) for (const bias of ROLL_BIASES) out.push({ type: "roll", playerId, bias });
      if (p.islandTurns > 0 && p.cash >= state.balance.bail) out.push({ type: "payBail", playerId });
      return out;
    }
    case "awaitBuild": {
      const out: Action[] = [];
      const from = state.properties[phase.tile]?.level ?? -1;
      for (let level = phase.minLevel; level <= phase.maxLevel; level++) {
        if (level > from && buildCost(state, phase.tile, from, level) <= p.cash) out.push({ type: "build", playerId, level });
      }
      out.push({ type: "skip", playerId });
      return out;
    }
    case "awaitTakeover": {
      const out: Action[] = [];
      const prop = state.properties[phase.tile];
      if (prop && prop.owner !== playerId && p.cash >= phase.price) out.push({ type: "takeover", playerId });
      out.push({ type: "skip", playerId });
      return out;
    }
    case "awaitJetTarget":
      return state.map.tiles.flatMap((_, tile) => (tile === p.position ? [] : [{ type: "jet" as const, playerId, tile }]));
    case "awaitGalaTarget":
      return [...ownedCities(state, playerId).map((tile) => ({ type: "gala" as const, playerId, tile })), { type: "skip", playerId }];
    case "awaitLiquidation":
      return [
        ...ownedTiles(state, playerId).map((tile) => ({ type: "sell" as const, playerId, tile })),
        { type: "declareBankruptcy", playerId },
      ];
    case "gameOver":
      return [];
  }
}

/** Whether `action` is one of the legal actions (a roll's bias only needs to be a valid bias). */
export function isLegal(state: GameState, action: Action): boolean {
  if (action.type === "roll" && action.bias !== undefined && !ROLL_BIASES.includes(action.bias)) return false;
  return getLegalActions(state).some((a) => {
    if (a.type !== action.type) return false;
    if (a.type === "build") return a.level === (action as { level?: unknown }).level;
    if (a.type === "jet" || a.type === "gala" || a.type === "sell") return a.tile === (action as { tile?: unknown }).tile;
    return true;
  });
}

