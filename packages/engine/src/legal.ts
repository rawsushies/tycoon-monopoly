/** Legal-action enumeration. `applyAction` accepts exactly these (see `isLegal`). */
import { canRezone, ZONES } from "./city";
import { buildCost } from "./rules";
import { ownedCities, ownedTiles } from "./state";
import type { Action, GameState, PlayerState, RollBias } from "./types";

export const ROLL_BIASES: readonly RollBias[] = ["odd", "even", "low", "high"];

/**
 * Every legal action for the player who must act now. Empty when the game is over.
 * `roll` is listed without a bias; the four biased variants are listed too when
 * `rollBiasStrength > 0` and the player has a luck charge left (a biased roll spends one).
 */
export function getLegalActions(state: GameState): Action[] {
  const p = state.players[state.current];
  if (!p || p.bankrupt || state.winner) return [];
  const playerId = p.id;
  const phase = state.phase;
  switch (phase.type) {
    case "awaitRoll": {
      const out: Action[] = [{ type: "roll", playerId }];
      if (canUseLuck(state, p)) for (const bias of ROLL_BIASES) out.push({ type: "roll", playerId, bias });
      if (p.islandTurns > 0 && p.cash >= state.balance.bail) out.push({ type: "payBail", playerId });
      return out;
    }
    case "awaitBuild": {
      const out: Action[] = [];
      const from = state.properties[phase.tile]?.level ?? -1;
      for (let level = phase.minLevel; level <= phase.maxLevel; level++) {
        if (level <= from || buildCost(state, phase.tile, from, level) > p.cash) continue;
        if (phase.needsZone) for (const zone of ZONES) out.push({ type: "build", playerId, level, zone });
        else out.push({ type: "build", playerId, level });
      }
      if (!phase.needsZone && !phase.rezoned && canRezone(state, playerId, phase.tile, p.cash)) {
        const current = state.properties[phase.tile]!.zone;
        for (const zone of ZONES) if (zone !== current) out.push({ type: "rezone", playerId, zone });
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

/** Whether `p` may make a biased roll: luck is enabled (`rollBiasStrength > 0`) and a charge is left. */
export function canUseLuck(state: GameState, p: PlayerState): boolean {
  return state.balance.rollBiasStrength > 0 && p.luckCharges > 0;
}

/** Whether `action` is one of the legal actions (biased rolls must match a listed bias). */
export function isLegal(state: GameState, action: Action): boolean {
  return getLegalActions(state).some((a) => {
    if (a.type !== action.type) return false;
    if (a.type === "roll") return a.bias === (action as { bias?: unknown }).bias;
    if (a.type === "build") {
      const b = action as { level?: unknown; zone?: unknown };
      return a.level === b.level && a.zone === b.zone;
    }
    if (a.type === "rezone") return a.zone === (action as { zone?: unknown }).zone;
    if (a.type === "jet" || a.type === "gala" || a.type === "sell") return a.tile === (action as { tile?: unknown }).tile;
    return true;
  });
}

