import type { BalanceConfig } from "@dd/engine";

/**
 * All tunable numbers. Change via the sim report, not by gut feel
 * (`pnpm sim -- --games 2000 --compare [--set key=value ...]`).
 *
 * Phase 2 tuning, 2026-12-15 — 2000 all-normal bot games per player count, seeds 1..2000
 * (±x = 95% CI half-width in pp; full table + method in docs/RULES.md "Phase 2 balance report"):
 *
 *                          2p before → after    3p before → after    4p before → after
 *   turns median            43 → 41               64 → 58               78 → 71
 *   bankruptcy (±2)         60.2 → 37.1           48.1 → 28.0           42.2 → 24.5
 *   turn limit (±2)         27.8 → 23.6           34.5 → 28.4           35.3 → 29.0
 *   group monopoly (±1.7)    3.0 → 17.2            6.3 → 17.6            9.7 → 21.6
 *   line monopoly (±1.5)     1.5 → 13.0            1.9 → 15.4            2.0 → 13.6
 *   resort monopoly (±1.3)   7.5 → 9.3             9.4 → 10.6           10.9 → 11.4
 *   seat spread (pp)         2.0 → 1.8             0.9 → 2.9             2.1 → 0.8
 *   games with a landmark   11.1 → 64.8           21.6 → 77.5           35.7 → 82.6
 *   landmarks / game        0.12 → 1.11           0.24 → 1.48           0.43 → 1.83
 *   takeovers / game        0.09 → 0.67           0.21 → 1.26           0.39 → 1.92
 *   round-10 leader wins    74.3 → 64.2           71.9 → 64.5           70.2 → 63.9
 *   lead changes (avg)      1.9 → 3.0             2.5 → 3.1             3.0 → 3.2
 *   turn-limit margin (med) 54.9 → 47.5           54.3 → 50.0           53.1 → 49.9
 *   luck charges used/game  0 → 2.3               0 → 4.2               0 → 6.2
 * ("before" = the Phase 1 rules and balance at commit 75624aa, same seeds and harness.)
 *
 * City Tycoon pass 2, 2026-12-18 — 600 4p games, seed 1 (industrial ignores demand; ind 0.05/poll 2,
 * com 0.045/toll 1.25, civic 0.01/happy 6). Re-run at ≥ 4,000 per player count before calling it final:
 *   4p: median turns 62, group 24.7%, bankruptcy 18.7%, turn limit 17.7%, line 14.8%, metropolis 13.7%,
 *   resort 10.5%; zone mix R 51 / C 18 / I 30 / civic 2%. maxSteps hits 0.
 */
export const defaultBalance: BalanceConfig = {
  startingCash: 1_500_000,
  // Per-player-count values below; this base is only used for player counts without an override.
  seatCashBonus: 300_000,
  salary: 300_000,
  startLandingBonus: 200_000,
  buildCostMultipliers: [1, 0.5, 1, 1.5, 2],
  tollMultipliers: [0.45, 1.35, 3.15, 5.85, 9.0],
  // P-1: tower on the purchase visit, so a landmark needs just one more visit.
  maxLevelOnPurchase: 3,
  landmarkLevel: 4,
  takeoverMultiplier: 1.5,
  sellBackRatio: 0.5,
  taxRate: 0.1,
  islandTurns: 3,
  bail: 200_000,
  maxDoublesInRow: 3,
  resortTollMultipliers: [0.5, 1.0, 2.0, 4.0],
  galaMultiplier: 2,
  // P-4/P-11: a 27-round cap (not the genre's 30) plus a gentle late escalation.
  turnLimit: 27,
  groupMonopolyCount: 3,
  // P-6: steerable luck as scarce charges.
  rollBiasStrength: 0.5,
  luckCharges: 3,
  lateTollEscalation: { startRound: 20, perRound: 0.05 },
  // P-5: the strictly poorest live player collects triple salary.
  underdogSalaryMultiplier: 3,
  // P-1 (B): landing exactly on start also upgrades one of your cities.
  startLandingFreeUpgrade: true,
  // P-3: group monopoly = 3 groups, or complete groups worth ≥ 5 cities (a 2-city + a 3-city group);
  // line monopoly = 5 of the 6 lots on one side; resorts can be taken over (so lines aren't blocked forever).
  groupMonopolyMinCities: 5,
  lineMonopolyMinTiles: 5,
  resortTakeoverMultiplier: 2.5,
  // City Tycoon (Phase C): zoning, per-turn city income/upkeep, districts and the metropolis win.
  // A level-3 parcel (4 units) earns ~0.12 × land price per turn before modifiers — well under a salary.
  city: {
    zones: {
      residential: { tollMultiplier: 1, incomeRate: 0.03, upkeepRate: 0.005, population: 10, jobs: 0, pollution: 0, happiness: 0 },
      commercial: { tollMultiplier: 1.25, incomeRate: 0.045, upkeepRate: 0.005, population: 0, jobs: 8, pollution: 0, happiness: 0 },
      industrial: { tollMultiplier: 0.85, incomeRate: 0.05, upkeepRate: 0.008, population: 0, jobs: 12, pollution: 2, happiness: 0 },
      civic: { tollMultiplier: 0.7, incomeRate: 0.01, upkeepRate: 0.004, population: 0, jobs: 0, pollution: 0, happiness: 6 },
    },
    baseHappiness: 50,
    adjacencyCivicHappiness: 2,
    adjacencyPollutionHappiness: 2,
    happinessFactorMin: 0.6,
    happinessFactorMax: 1.4,
    demandFactorMin: 0.6,
    demandFactorMax: 1.4,
    commercialNearResidentialBonus: 0.15,
    industrialClusterBonus: 0.15,
    districtMultiplier: 1.5,
    hubMultiplier: 1.25,
    metropolisPopulation: 300,
  },
  // P-2/P-9: first-mover compensation scales with the number of seats.
  byPlayerCount: {
    2: { seatCashBonus: 450_000 },
    3: { seatCashBonus: 350_000 },
    4: { seatCashBonus: 275_000 },
  },
};
