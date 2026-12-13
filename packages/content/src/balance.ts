import type { BalanceConfig } from "@dd/engine";

/**
 * All tunable numbers. Change via the sim report, not by gut feel.
 *
 * Tuned 2026-12-13 with `pnpm sim` (1000 normal-bot games per player count):
 *   4p: median 26 rounds; bankruptcy 43% / turn limit 35% / monopolies 23%; seats 25/23/25/27
 *   3p: median 25 rounds; bankruptcy 51% / turn limit 32% / monopolies 17%; seats 34/33/34
 *   2p: median 22 rounds; bankruptcy 58% / turn limit 29% / monopolies 14%; seats 49/51
 * (before: ~77% of 4p games hit the turn limit and seat 1 won 32% vs seat 4 at 19%)
 */
export const defaultBalance: BalanceConfig = {
  startingCash: 1_500_000,
  seatCashBonus: 200_000,
  salary: 200_000,
  startLandingBonus: 200_000,
  buildCostMultipliers: [1, 0.5, 1, 1.5, 2],
  tollMultipliers: [0.45, 1.35, 3.15, 5.85, 9.0],
  maxLevelOnPurchase: 2,
  landmarkLevel: 4,
  takeoverMultiplier: 2,
  sellBackRatio: 0.5,
  taxRate: 0.1,
  islandTurns: 3,
  bail: 200_000,
  maxDoublesInRow: 3,
  resortTollMultipliers: [0.5, 1.0, 2.0, 4.0],
  galaMultiplier: 2,
  turnLimit: 30,
  groupMonopolyCount: 3,
  rollBiasStrength: 0,
};
