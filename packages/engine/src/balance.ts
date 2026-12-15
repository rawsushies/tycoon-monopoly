/** Balance helpers: per-player-count merge and derived multipliers. Pure, no state mutation. */
import type { BalanceConfig, GameState } from "./types";

/**
 * The effective balance for a game with `playerCount` players: `byPlayerCount[playerCount]`
 * shallow-merged over the base config. The result has no `byPlayerCount` (it is already applied).
 */
export function mergeBalance(balance: BalanceConfig, playerCount: number): BalanceConfig {
  const { byPlayerCount, ...base } = balance;
  const override = byPlayerCount?.[playerCount as 2 | 3 | 4];
  return override ? { ...base, ...override } : base;
}

/** Late-game toll multiplier for `round` (1 when `lateTollEscalation` is off or not yet active). */
export function tollEscalation(balance: BalanceConfig, round: number): number {
  const e = balance.lateTollEscalation;
  if (!e || round < e.startRound) return 1;
  return 1 + e.perRound * (round - e.startRound + 1);
}

/** Current toll multiplier for the state's round. */
export function tollEscalationOf(state: GameState): number {
  return tollEscalation(state.balance, state.round);
}
