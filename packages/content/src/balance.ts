import type { BalanceConfig } from "@dd/engine";

/** All tunable numbers. Change via the sim report, not by gut feel. */
export const defaultBalance: BalanceConfig = {
  startingCash: 2_000_000,
  salary: 300_000,
  startLandingBonus: 200_000,
  buildCostMultipliers: [1, 0.5, 1, 1.5, 2],
  tollMultipliers: [0.2, 0.6, 1.4, 2.6, 4.0],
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
