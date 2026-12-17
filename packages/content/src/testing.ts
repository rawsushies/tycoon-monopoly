import type { BalanceConfig, MapDef } from "@dd/engine";
import { sunnyMetro } from "./maps";

/**
 * FROZEN fixtures for rule/bot unit tests. Do not tune these: they decouple exact-number
 * assertions in tests from `defaultBalance`, which changes whenever the game is rebalanced.
 */
export const testBalance: BalanceConfig = Object.freeze({
  startingCash: 2_000_000,
  seatCashBonus: 0,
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
  // Phase 2 rules: explicitly off/neutral (the other optional Phase 2 fields are simply absent).
  luckCharges: 0,
  underdogSalaryMultiplier: 1,
  startLandingFreeUpgrade: false,
}) as BalanceConfig;

/** The launch map with resorts at their original 200K test price. */
export const testMap: MapDef = {
  ...sunnyMetro,
  tiles: sunnyMetro.tiles.map((t) => (t.kind === "resort" ? { ...t, price: 200_000 } : t)),
};
