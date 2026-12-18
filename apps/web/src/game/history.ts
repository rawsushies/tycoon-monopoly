import type { GameState, PlayerId } from "@dd/engine";
import { cityStatsOf } from "./city";
import { netWorth } from "./engineAdapter";

/** Net worth (and city population) of every player at the end of a round. */
export interface HistoryPoint {
  round: number;
  worth: Record<PlayerId, number>;
  pop: Record<PlayerId, number>;
}

export function snapshotOf(state: GameState): HistoryPoint {
  const worth: Record<PlayerId, number> = {};
  const pop: Record<PlayerId, number> = {};
  for (const p of state.players) {
    worth[p.id] = p.bankrupt ? 0 : netWorth(state, p.id);
    pop[p.id] = p.bankrupt ? 0 : (cityStatsOf(state, p.id)?.population ?? 0);
  }
  return { round: Math.min(state.round, state.balance.turnLimit), worth, pop };
}

/**
 * Adds the latest state: the point for the current round is overwritten until the round
 * changes, so each round keeps its last value.
 */
export function recordHistory(history: HistoryPoint[], state: GameState): HistoryPoint[] {
  const point = snapshotOf(state);
  const last = history[history.length - 1];
  if (last && last.round === point.round) return [...history.slice(0, -1), point];
  return [...history, point];
}
