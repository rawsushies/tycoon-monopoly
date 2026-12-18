import type { BalanceConfig, CityConfig } from "@dd/engine";

/** City Tycoon economy (shared by every player count; see `byPlayerCount` for the metropolis target). */
const CITY: CityConfig = {
  zones: {
    residential: { tollMultiplier: 1, incomeRate: 0.025, upkeepRate: 0.005, population: 10, jobs: 0, pollution: 0, happiness: 0 },
    commercial: { tollMultiplier: 1.25, incomeRate: 0.045, upkeepRate: 0.005, population: 0, jobs: 8, pollution: 0, happiness: 0 },
    industrial: { tollMultiplier: 0.95, incomeRate: 0.05, upkeepRate: 0.008, population: 0, jobs: 12, pollution: 2, happiness: 0 },
    civic: { tollMultiplier: 1, incomeRate: 0.01, upkeepRate: 0.004, population: 0, jobs: 0, pollution: 0, happiness: 6 },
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
  metropolisPopulation: 275,
  // District development: the landmark needs 2 parcels of the district (or all of a smaller one).
  landmarkMinDistrictParcels: 2,
  // Rezoning an own parcel costs 25% of its invested value.
  rezoneCostRate: 0.25,
  // Civic services: each own civic parcel doubles (× 1 + 1.0) the income of the district's other parcels.
  civicDistrictBonus: 1.0,
  // Comeback: the strictly poorest live player gets a council grant of 10K × round at the start of each turn.
  // (Tenant relief exists too — `tenantReliefRate` — but is off: it flattened 4p bankruptcies below 10%.)
  councilGrantPerRound: 10_000,
  // Comeback: the strictly richest live player pays half of their gross city income as a leader levy.
  leaderLevyRate: 0.5,
  // Mayor perks (one per player, picked at setup; display text in perks.ts). 4p, 2000 normal games, seeds 1..2000,
  // bots take their personality's perk (4 seats, 4 perks, rotated): win % ±1.9 (no-perk baseline in brackets)
  // patron 25.2 (24.2) · shopkeeper 25.0 (24.8) · baron 24.2 (24.5) · planner 25.7 (26.6). maxSteps hits 0.
  perks: {
    planner: { rezoneCostFactor: 0.5, happiness: 5 },
    baron: { pollutionFactor: 0.5 },
    shopkeeper: { incomeFactor: { commercial: 1.15 } },
    patron: { civicDistrictExtra: 0.5 },
  },
};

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
 * City Tycoon pass 3, 2026-12-18 — 4000 all-normal games per player count, seeds 1..4000
 * (before = pass 2 at commit b8b59e9; after = landmark gate 2, civic district bonus 1.0, city fortune cards,
 * bot personalities rotated by seed, res income 0.025 (2p 0.021), ind toll 0.95, metropolis 240/260/275,
 * seat bonus 600K/425K/350K). Win % ±1.0–1.5 pp:
 *                          2p before → after    3p before → after    4p before → after
 *   turns median            33 → 34               51 → 50               63 → 62
 *   bankruptcy              41.7 → 35.3           24.5 → 24.6           21.9 → 18.9
 *   group monopoly          16.1 → 18.3           22.4 → 22.4           22.1 → 26.6
 *   line monopoly           13.1 → 13.8           15.2 → 14.5           14.5 → 15.2
 *   metropolis              10.5 → 13.6           11.7 → 13.8           14.7 → 13.1
 *   turn limit               9.1 → 9.6            15.3 → 13.4           15.6 → 15.2
 *   resort monopoly          9.5 → 9.5            10.9 → 11.3           11.2 → 11.0
 *   seat spread (pp)         5.8 → 1.7             7.5 → 1.3             7.3 → 0.7
 *   zone mix R/C/I/civic    75/21/2/1 → 42/12/35/11   51/16/32/1 → 44/13/32/11   52/18/29/2 → 41/12/36/11
 *   landmarks / game        1.30 → 0.53           1.99 → 0.73           2.60 → 0.93
 * Open: 2p bankruptcy 35% (classic 2p is ~37%); mayor personality ~2 pp under fair. maxSteps hits 0.
 *
 * City Tycoon pass 4, 2026-12-18 — 4000 all-normal games, seeds 1..4000 (before = pass 3 above). Changes:
 * rezoning (25% of value), civic service fees (civic earns its incomeRate), civic toll 0.7 → 1,
 * landmark gate counts owned parcels of any owner, hard bots value city income in builds/takeovers:
 *                          2p                    3p                    4p
 *   turns median            34                    49                    62
 *   bankruptcy              37.2                  25.6                  21.0
 *   group monopoly          17.0                  21.7                  24.1
 *   line monopoly           13.4                  14.5                  14.0
 *   metropolis              13.7                  14.5                  14.1
 *   turn limit               9.1                  12.7                  15.9
 *   resort monopoly          9.6                  11.1                  11.0
 *   seat spread (pp)         0.0                   0.6                   0.7
 *   zone mix R/C/I/civic    42/11/32/16           44/12/28/16           41/11/33/16
 *   landmarks / game (games) 0.89 (51%)           1.33 (67%)            1.79 (76%)
 *   round-10 leader wins    70.5                  69.7                  72.3
 *   city net / turn e/m/l   52K/122K/200K         53K/126K/205K         53K/132K/223K
 * Exploit search (4p, 2000 games, one rotating seat forced to one zone, never rezoning; fair 25%):
 *   residential 23.5 · commercial 27.8 · industrial 25.6 · civic 18.3 (civic was 10.0 before fees + toll 1).
 * Bot ladder (4p, 2000 games, rotated): hard vs 3 normal 35.2% ±2.1; easy vs 3 normal 6.9% ±1.1.
 * Open: 2p bankruptcy 37% (2p cash +300K tried: 36%); round-10 leader ~70% at every income level tried
 * (upkeep ×2, income −25%, district ×1.3, underdog ×4, takeover ×1.25 all within ±1.5 pp) — it tracks
 * the shorter city games, not city income: late income stays below the salary (no snowball).
 *
 * City Tycoon pass 5, 2026-12-18 — comeback rules, 4000 all-normal games, seeds 1..4000 (before = pass 4).
 * Chosen: city council grant 10K × round to the strictly poorest (councilGrantPerRound). Tenant relief
 * (tenantReliefRate) implemented but off. Candidates (2p / 4p): r10-leader · bankruptcy
 *   grant 10K        64.9 / 69.7 · 25.7 / 14.0      grant 20K        61.5 / 67.0 · 19.0 / 9.4
 *   relief 0.25      66.4 / 69.5 · 24.1 / 14.1      relief 0.5       61.1 / 68.0 · 11.6 / 7.1
 *   grant 20K + relief 0.25  58.1 / 64.8 · 10.7 / 4.5 (4p bankruptcy < 10% floor: over-flattened)
 *                          2p before → after    3p before → after    4p before → after
 *   turns median            34 → 34               49 → 51               62 → 64
 *   bankruptcy              37.2 → 25.7           25.6 → 17.6           21.0 → 14.0
 *   group monopoly          17.0 → 20.3           21.7 → 22.2           24.1 → 26.6
 *   line monopoly           13.4 → 15.7           14.5 → 15.3           14.0 → 14.5
 *   metropolis              13.7 → 18.6           14.5 → 17.0           14.1 → 14.7
 *   turn limit               9.1 → 8.7            12.7 → 15.8           15.9 → 18.8
 *   resort monopoly          9.6 → 11.1           11.1 → 12.2           11.0 → 11.5
 *   seat spread (pp)         0.0 → 2.2             0.6 → 1.9             0.7 → 1.8
 *   round-10 leader wins    70.5 → 64.9           69.7 → 67.1           72.3 → 69.7
 * Bot ladder after (4p, 2000, rotated): hard vs 3 normal 36.5% ±2.1 (was 35.2).
 * Harbor Bay (4p, 2000): bankruptcy 13.2 · group 17.2 · line 20.8 · metropolis 18.0 · turn limit 20.5 ·
 *   resort 10.4; r10 leader 70.9; hard vs normal 35.8%; personalities 23.9–26.0%. maxSteps 0 everywhere.
 * Open: 3p/4p round-10 leader still > 65% (only reachable with grant ≥ 20K + relief, which drops 4p
 *   bankruptcy below the 10% floor).
 *
 * City Tycoon pass 6, 2026-12-18 — per-player-count comeback, 4000 all-normal games, seeds 1..4000 (before = pass 5).
 * Chosen: 3p tenantReliefRate 0.2 (grant 10K unchanged); 2p/4p unchanged. 3p relief sweep (r10 / bankruptcy):
 *   0 67.1 / 17.6 · 0.15 65.7 / 13.6 · 0.2 65.0 / 11.9 · 0.3 62.8 / 9.4 (below floor).
 *   4p (r10 / bankruptcy): base 69.7 / 14.0 · relief 0.15 68.8 / 10.6 · 0.3 67.9 / 6.9 · grant 15K 67.9 / 11.3 ·
 *   grant 15K + relief 0.15 66.8 / 8.4 · grant 20K + relief 0.1 66.6 / 7.6 — none reaches 65% with bankruptcy >= 10%.
 *                          2p                    3p                    4p
 *   rounds / turns median   17 / 34               20 / 53               20 / 64
 *   bankruptcy              25.7                  11.9                  14.0
 *   group monopoly          20.3                  24.2                  26.6
 *   line monopoly           15.7                  14.7                  14.5
 *   metropolis              18.6                  18.1                  14.7
 *   turn limit               8.7                  18.5                  18.8
 *   resort monopoly         11.1                  12.6                  11.5
 *   seat spread (pp)         2.2                   1.4                   1.8
 *   round-10 leader wins    64.9                  65.0                  69.7
 *   zone mix R/C/I/civic    42/11/31/15           45/12/28/15           41/11/32/15
 *   landmarks / game        1.14                  1.73                  2.16
 * Open: 4p round-10 leader stays ~70% (best compromise kept: no relief); maxSteps hits 0.
 * City Tycoon pass 7, 2026-12-18 — leader levy (taxes size, not poverty), seed 1, all-normal, 4000 games
 * (before = pass 6). Chosen: leaderLevyRate 0.5 for every player count (strict leader pays 50% of gross city income).
 * 4p sweep (r10 leader / bankruptcy): base 69.7 / 14.0 · levy 0.4 66.5 / 14.7 · levy 0.5 64.4 / 14.6 ·
 *   property tax 1% of leader's parcel value 67.9 / 13.8 · big-city upkeep ×(1 + 0.5 × parcels) 67.9 / 15.9.
 *                          2p                    3p                    4p
 *   turns median            35                    55                    65
 *   bankruptcy              26.8                  11.0                  14.6
 *   group / line monopoly   18.8 / 14.0           22.8 / 15.1           23.9 / 15.2
 *   metropolis              17.4                  16.2                  14.0
 *   turn limit / resort     11.8 / 11.3           22.1 / 12.8           20.2 / 12.1
 *   seat spread (pp)         1.4                   1.0                   0.8
 *   round-10 leader wins    61.8                  60.9                  64.4
 * Bot ladder (4p, 2000, rotated): hard vs 3 normal 34.5%. maxSteps 0.
 * (The all-maps table below predates the levy.)
 * All maps, final check 2026-12-18 (4000 games each, seed 1; win %; maxSteps 0 everywhere):
 *   map / players     turns  bankr  group  line  metro  resort  limit  seat-spread  zone R/I %
 *   sunny-metro 2p      34   25.7   20.3  15.7   18.6   11.1    8.7    2.2        43/31
 *   sunny-metro 3p      53   11.9   24.2  14.7   18.1   12.6   18.5    1.4        45/28
 *   sunny-metro 4p      64   14.0   26.6  14.5   14.7   11.5   18.8    1.8        41/32
 *   harbor-bay 2p       35   24.9   14.8  17.9   22.4    9.2   10.8    1.9        45/26
 *   harbor-bay 3p       55   10.7   17.2  19.9   22.2    9.6   20.4    0.4        47/23
 *   harbor-bay 4p       66   13.3   18.1  21.1   17.4   10.5   19.6    1.8        45/25
 *   maple-hollow 2p     34   28.2   15.9  17.2   22.6    7.6    8.6    1.2        47/29
 *   maple-hollow 3p     53   12.3   20.7  18.7   22.1    8.8   17.5    0.7        48/28
 *   maple-hollow 4p     65   14.2   23.4  17.9   17.0    8.2   19.3    0.9        45/30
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
  // A level-3 parcel (4 units) earns ~0.1 × land price per turn before modifiers — well under a salary.
  // The metropolis target is lower for fewer players (shorter games): see byPlayerCount.
  city: CITY,
  // P-2/P-9: first-mover compensation scales with the number of seats.
  byPlayerCount: {
    // City income compounds a cash lead, so 2p needs a bigger first-mover compensation than classic.
    // 2p: shorter games, so a lower metropolis target; cheaper housing income keeps residential ≤ 45%.
    2: {
      seatCashBonus: 600_000,
      city: {
        ...CITY,
        metropolisPopulation: 240,
        zones: { ...CITY.zones, residential: { ...CITY.zones.residential, incomeRate: 0.021 } },
      },
    },
    // 3p: tenant relief 0.2 (rent-paying poorest player pays less) brings the round-10 leader to ~65%.
    3: { seatCashBonus: 425_000, city: { ...CITY, metropolisPopulation: 260, tenantReliefRate: 0.2 } },
    4: { seatCashBonus: 350_000 },
  },
};
