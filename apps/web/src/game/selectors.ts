import type { Action, ActionType, GameState, PlayerState } from "@dd/engine";
import { legalActions } from "./engineAdapter";

export interface TurnInfo {
  actor: PlayerState | undefined;
  humanTurn: boolean;
  legal: Action[];
}

export function turnInfo(game: GameState): TurnInfo {
  const actor = game.players[game.current];
  const humanTurn = !!actor && !actor.isBot && game.phase.type !== "gameOver";
  return { actor, humanTurn, legal: humanTurn ? legalActions(game) : [] };
}

export function findLegal<T extends ActionType>(
  legal: Action[],
  type: T,
  match?: (a: Extract<Action, { type: T }>) => boolean,
): Extract<Action, { type: T }> | undefined {
  return legal.find(
    (a): a is Extract<Action, { type: T }> => a.type === type && (!match || match(a as Extract<Action, { type: T }>)),
  );
}

/** Tiles the human may click right now (jet / gala target picking), or null when not picking. */
export function pickableTiles(game: GameState, legal: Action[]): Set<number> | null {
  if (game.phase.type !== "awaitJetTarget" && game.phase.type !== "awaitGalaTarget") return null;
  const tiles = new Set<number>();
  for (const a of legal) if (a.type === "jet" || a.type === "gala") tiles.add(a.tile);
  return tiles;
}
