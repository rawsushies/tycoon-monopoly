// STUB — to be replaced by the real implementation. Signatures are the contract.
import type { Action, ApplyResult, GameConfig, GameState, PlayerId, PlayerState, TileIndex } from "./types";

const todo = (name: string): never => {
  throw new Error(`@dd/engine: ${name} not implemented yet`);
};

/** Build initial state; phase = awaitRoll for players[0], round 1. Emits nothing (UI may show gameStarted). */
export function createGame(_config: GameConfig): GameState {
  return todo("createGame");
}

/** Pure reducer. Never mutates `state`. Returns ok:false for illegal actions (wrong player/phase/args, unaffordable). */
export function applyAction(_state: GameState, _action: Action): ApplyResult {
  return todo("applyAction");
}

/** Every legal action for the player who must act now (build actions enumerated per level). Empty when game over. */
export function getLegalActions(_state: GameState): Action[] {
  return todo("getLegalActions");
}

export function currentPlayer(state: GameState): PlayerState {
  return state.players[state.current]!;
}

/** Toll a visitor would pay on `tile` right now (0 if unowned / not a city or resort). */
export function tollFor(_state: GameState, _tile: TileIndex): number {
  return todo("tollFor");
}

/** Cash + sum of property values. */
export function netWorth(_state: GameState, _playerId: PlayerId): number {
  return todo("netWorth");
}

/** Cost to go from `fromLevel` (-1 = unowned) to `toLevel` on `tile`. */
export function buildCost(_state: GameState, _tile: TileIndex, _fromLevel: number, _toLevel: number): number {
  return todo("buildCost");
}

/** Side ("line") 0..3 a tile belongs to, or null for corners. */
export function sideOf(_state: GameState, _tile: TileIndex): number | null {
  return todo("sideOf");
}
