# Dice Dynasty — Rules Spec (Phase 2)

The source of truth for `@dd/engine`. Types live in `packages/engine/src/types.ts`.
All numbers come from `BalanceConfig` (`packages/content/src/balance.ts`); never hard-code them.
Every Phase 2 rule below is switched by an optional `BalanceConfig` field; absent = the Phase 1 behaviour
(the frozen test fixtures in `@dd/content/testing` leave them all off).

## Setup
- **Effective balance.** `createGame` merges `balance.byPlayerCount[players.length]` (a partial config) over the base config; `state.balance` is that merged config, without `byPlayerCount`. Everything below reads the merged values (`mergeBalance(balance, n)` is exported).
- 2–4 players start on tile 0. Seat *i* (0-based) starts with `startingCash + i × seatCashBonus` to offset first-mover advantage; `round = 1`, `current = 0`, phase `awaitRoll`.
- Each player starts with `luckCharges = balance.luckCharges ?? 0`.
- `rng = seedToRng(seed)`. The same seed + same actions ⇒ identical states and events (determinism is tested).
- The fortune deck is drawn uniformly at random (with replacement) using the RNG.

## Turn structure
A turn starts with `turnStarted`. The actor is always `players[current]`.

1. **Start of turn**
   - If the player stands on the **jetport** → phase `awaitJetTarget`. `jet {tile}` (any tile except the jetport itself) teleports there (`moved` with `teleport: true`; passing start pays salary if the target index < jetport index), then resolve that tile. No dice this turn (no doubles bonus).
   - Otherwise phase `awaitRoll`.
2. **Roll** — two d6 via RNG. `bias` is optional (**luck charge**): a biased roll is legal only when `rollBiasStrength > 0` and the player has `luckCharges > 0`; it spends one charge (`luckUsed{bias, remaining}`, emitted before `diceRolled`). The engine then re-rolls once (with probability `rollBiasStrength`) when the total doesn't match the bias (odd/even total, low = 2–6, high = 8–12). `getLegalActions` lists the four biased rolls only while a charge is left; otherwise a biased roll is rejected. Biased rolls are also allowed on the island (they still spend the charge).
   - **Doubles**: `doublesInRow++`. If it reaches `maxDoublesInRow` → `sentToIsland`, turn ends (no move).
   - Otherwise move `d1+d2` steps (`moved`). Passing or landing on tile 0 pays `salary` (`salaryPaid`); landing exactly on 0 also pays `startLandingBonus`.
   - **Underdog salary** (`underdogSalaryMultiplier`, 1 = off): if the player is the live player with the strictly lowest net worth (judged just before the salary; ties ⇒ nobody), they also get `round(salary × (multiplier − 1))` as `cashChanged{reason:"underdogSalary"}`.
   - **Start upgrade** (`startLandingFreeUpgrade`): landing exactly on start (by dice, jet or card) also raises one of the player's cities by one level for free (`built` with `cost: 0`, `value` unchanged): the most developed city below the tower (level < 3), ties → higher land price → lower index. Nothing if no city qualifies.
   - These salary rules apply wherever salary is paid (dice, jetport, `moveTo` cards).
   - After the tile resolves, if the roll was doubles (and the player wasn't sent to the island and isn't bankrupt) they roll again (`extraRoll = true`, phase `awaitRoll`, same player). Else the turn ends.
3. **Island** — a player with `islandTurns > 0` in `awaitRoll` may:
   - `payBail` (if cash ≥ `bail`): pay, `islandTurns = 0`, `leftIsland{how:"bail"}`, phase stays `awaitRoll` (then a normal roll).
   - `roll`: doubles ⇒ `leftIsland{how:"doubles"}` and move normally (doubles do **not** grant an extra roll here). Not doubles ⇒ `islandTurns--`; if it hits 0 emit `leftIsland{how:"served"}` (free next turn); the turn ends.
4. **End of turn** — `turnEnded`, `doublesInRow = 0`, advance `current` to the next non-bankrupt player; when wrapping past the last seat, `round++`. Check the turn limit (below).

## Tile resolution
| Tile | Effect |
|---|---|
| start | Salary handled by movement. Nothing more. |
| city / resort, unowned | Phase `awaitBuild{minLevel:0, maxLevel}`. City: `maxLevel = min(maxLevelOnPurchase, highest affordable)`. Resort: max 0. If the player can't afford the land, skip the phase entirely. |
| own city | If level < 3: `awaitBuild{minLevel: level+1, maxLevel: min(3, affordable)}`. If level == 3: `awaitBuild{minLevel:4, maxLevel:4}` (landmark) if affordable. Level 4 or unaffordable: nothing. Own resort: nothing. |
| rival city/resort | Pay `tollFor(tile)` (`tollPaid`). If short → liquidation (below). After paying, if the tile can be taken over (a **city with level < 4**, or a **resort** when `resortTakeoverMultiplier` is set) and the player can afford the price (`takeoverMultiplier × value`, resorts `resortTakeoverMultiplier × value`) → `awaitTakeover{price}`. |
| fortune | Draw a card (`fortuneDrawn`), apply its effect. Movement effects resolve the destination tile (`moveTo` with `collectSalary` pays when passing start). `freeUpgrade` raises the player's cheapest upgradable city by one level (max 3) for free, else nothing. Payments use liquidation if short. `collectFromEach` takes from players who can pay (never forces bankruptcy; takes min(amount, their cash)). |
| tax | Pay `round(taxRate × sum of own property values)` (`taxPaid`). Liquidation if short. |
| island | `islandTurns = balance.islandTurns`, `sentToIsland`. Doubles bonus is cancelled. |
| jetport | Nothing now; next turn starts in `awaitJetTarget`. |
| gala | If the player owns ≥1 city: `awaitGalaTarget` → `gala{tile}` on one of their cities sets `galaTile` (`galaMoved`), or `skip`. Otherwise nothing. |

### Building
- `build{level}` in `awaitBuild` must satisfy `minLevel ≤ level ≤ maxLevel`. Buying land is level 0.
- Cost from current level `c` (−1 = unowned) to `L` = `price × Σ buildCostMultipliers[c+1..L]`. Added to the property's `value`.
- Emits `propertyBought` (when the land is bought) and one `built` per building level gained (level ≥ 1).

### Tolls
- City: `price × tollMultipliers[level]`, × `galaMultiplier` if it is the `galaTile`. Rounded to an integer.
- Resort: `price × resortTollMultipliers[resortsOwnedByOwner − 1]`.
- **Late escalation** (`lateTollEscalation {startRound, perRound}`): from round `startRound` on, every toll (city and resort, after the gala) is × `1 + perRound × (round − startRound + 1)`. Rounded once, at the end.
- Owner bankrupt/none ⇒ 0.

### Takeover
- `takeover`: pay `price` to the owner, ownership moves (level and value are unchanged), `takenOver`. If the gala is on that tile it stays.
- Then, if the new owner can afford an upgrade, move to `awaitBuild` on that tile as for "own city" (resorts have nothing to build: the turn continues).
- Landmarks (level 4) can never be taken over. Resorts only when `resortTakeoverMultiplier` is set.

### Liquidation & bankruptcy
- When a payment exceeds cash: phase `awaitLiquidation{amount, creditor}`.
  - `sell{tile}` (own property) → bank pays `round(sellBackRatio × value)`, the property is removed (`propertySold`); if it was the gala tile, `galaTile = null`.
  - As soon as cash ≥ amount the debt is paid automatically (`tollPaid`/`taxPaid`/`cashChanged`) and the turn continues where it left off (e.g. a takeover offer after a toll is **not** offered after liquidation; simply continue to the doubles/end-of-turn step).
  - `declareBankruptcy` (always legal in this phase; the engine also does it automatically if the player owns nothing): the player's remaining cash goes to the creditor, all properties return to the bank, `bankrupt = true`, `playerBankrupt`. Their turn ends.
- Bankrupt players are skipped forever.

## Win conditions
Checked after every action that changes ownership or bankruptcy, and at end of round. The acting player is checked first, then the others in seat order; per player the order is group → line → resort (only the first is reported):
1. **bankruptcy** — only one non-bankrupt player remains.
2. **groupMonopoly** — a player owns every city of `groupMonopolyCount` different colour groups, **or** (when `groupMonopolyMinCities` is set) their complete colour groups hold at least `groupMonopolyMinCities` cities in total (e.g. 5 = a 2-city group plus a 3-city group).
3. **lineMonopoly** — a player owns at least `lineMonopolyMinTiles` (absent = all) of a side's line tiles. Line tiles are every city/resort on the side (corners and non-property tiles excluded), or only its cities when `lineMonopolyCitiesOnly` is set. `lineTiles(state)` is exported for the HUD.
4. **resortMonopoly** — a player owns every resort on the map.
5. **turnLimit** — after round `turnLimit` finishes, the highest `netWorth` wins (tie → lowest seat index).

On a win: `winner` set, phase `gameOver`, `gameOver` event. No further actions are legal.

## Determinism & purity
- `applyAction` never mutates its input (tests deep-freeze states).
- No `Date`, no `Math.random`.

## Phase 2 balance report

Tuned 2026-12-15 against research proposals P-1…P-6 (`docs/research/REFERENCES.md` §8). All numbers:
**2000 all-normal bot games per player count, seeds 1..2000**, `pnpm sim -- --games 2000 --compare`.
"±" is the 95% CI half-width in percentage points. "Before" = the Phase 1 rules + balance at commit `75624aa`,
measured with the same (new) sim harness and seeds. Reproduce a variant against the shipping config with
`pnpm sim -- --games 2000 --compare --set key=value [--set 2.key=value …]`.

### What changed (all in `defaultBalance`)
| Proposal | Rule / field | Shipping value |
|---|---|---|
| P-1 landmarks | `maxLevelOnPurchase` | 2 → **3** (tower on the purchase visit) |
| P-1 (B) | `startLandingFreeUpgrade` | **on** |
| P-2 per player count | `byPlayerCount` | `seatCashBonus` 2p **450K**, 3p **350K**, 4p **275K** (was 200K for all) |
| P-3 win paths | `groupMonopolyMinCities` | **5** (3 groups, or complete groups worth ≥ 5 cities) |
| P-3 | `lineMonopolyMinTiles` | **5** (5 of the 6 lots on a side) |
| P-3 / P-7 | `resortTakeoverMultiplier` | **2.5** (resorts can be taken over, so they no longer block lines forever) |
| P-4 pacing | `turnLimit` | 30 → **27**; `lateTollEscalation` **{startRound 20, perRound 0.05}** (×1.05 … ×1.40) |
| P-5 comeback | `underdogSalaryMultiplier` | **3** (strictly poorest live player) |
| P-6 luck | `luckCharges` / `rollBiasStrength` | **3** / **0.5** |
| economy | `salary` 200K → **300K**, `takeoverMultiplier` 2 → **1.5** | |

### Results (all-normal bots)
| Metric | 2p before → after | 3p before → after | 4p before → after | Target |
|---|---|---|---|---|
| Turns median (p90) | 43 (60) → **41 (54)** | 64 (83) → **58 (77)** | 78 (100) → **71 (93)** | 4p ≤ 70 |
| Rounds median | 22 → 21 | 25 → 23 | 26 → 23 | |
| Bankruptcy | 60.2 → **37.1** ±2.1 | 48.1 → **28.0** ±2.0 | 42.2 → **24.5** ±1.9 | 8–50 |
| Turn limit | 27.8 → **23.6** ±1.9 | 34.5 → **28.4** ±2.0 | 35.3 → **29.0** ±2.0 | 4p 20–35 |
| Group monopoly | 3.0 → **17.2** ±1.7 | 6.3 → **17.6** ±1.7 | 9.7 → **21.6** ±1.8 | 8–50 |
| Line monopoly | 1.5 → **13.0** ±1.5 | 1.9 → **15.4** ±1.6 | 2.0 → **13.6** ±1.5 | 8–15 |
| Resort monopoly | 7.5 → **9.3** ±1.3 | 9.4 → **10.6** ±1.3 | 10.9 → **11.4** ±1.4 | 8–50 |
| Seat win % (±2.1) | 49.0/51.0 → **50.9/49.1** | 33.2/33.0/33.9 → **34.4/31.5/34.1** | 25.7/23.9/24.5/26.0 → **24.8/25.3/25.4/24.6** | spread ≤ 3 pp |
| Games with a landmark | 11.1 → **64.8** ±2.1 | 21.6 → **77.5** ±1.8 | 35.7 → **82.6** ±1.7 | 4p ≥ 60 |
| Landmarks / game | 0.12 → **1.11** | 0.24 → **1.48** | 0.43 → **1.83** | 4p ≥ 1 |
| Takeovers / game | 0.09 → 0.67 | 0.21 → 1.26 | 0.39 → 1.92 | |
| Luck charges used / game | 0 → 2.3 | 0 → 4.2 | 0 → 6.2 (of 12) | |
| Lead changes (avg) | 1.9 → 3.0 | 2.5 → 3.1 | 3.0 → 3.2 | |
| Round-10 leader wins | 74.3 → **64.2** ±2.3 | 71.9 → **64.5** ±2.1 | 70.2 → **63.9** ±2.1 | ≤ 65 |
| Turn-limit margin (median) | 54.9 → 47.5% | 54.3 → 50.0% | 53.1 → 49.9% | |
| Turn-limit games within 10% | 7.9 → 11.9% | 7.7 → 10.0% | 8.6 → 12.4% | |

Every win condition now sits inside 8–50% at **every** player count (2p included), each with a CI that
clears the bounds except line monopoly at 3p (15.4 ±1.6, at the top edge of its 8–15 band). The one
missed target is the 4p median of **71 turns** (target ≤ 70): shorter caps (25–26 rounds) did not move the
median and pushed the turn-limit share past 35%; stronger escalation shortened nothing and inflated
bankruptcies. The 3p seat spread (2.9 pp) is inside the target but the middle seat is consistently ~2 pp
low; a linear `seatCashBonus` cannot fix a middle-seat dip.

### Skill ladder (bots, shipping balance, 2000 games, levels rotated across seats)
| Line-up | Before | After |
|---|---|---|
| 3p easy / normal / hard | 15.1 / 38.2 / 46.8 | **15.1 / 36.3 / 48.7** (±2.2) |
| 4p hard + 3 normal | hard 33.5 | hard **34.2** ±2.1 |
| 4p easy + 3 normal | easy 10.2 (research, n=10k) | easy **10.1** ±1.3 |
| 2p hard vs easy | hard 66.7 (research) | hard **71.3** ±2.0 |
| 2p hard vs normal | hard 54.4 (research) | hard **57.2** ±2.2 |

Ordering easy < normal < hard holds everywhere, and the gap widened slightly: luck charges reward the
hard bot's timing (it spends a charge when the best bias beats the plain roll by more than the charge's
keep-value, which shrinks as rounds run out per charge left), while easy spends at random.

### Experiments that were rejected (n = 1000 per column, same seeds)
- `lineMonopolyCitiesOnly` (all 5 cities, resort excluded): line only 4–7%. With `groupMonopolyCount: 2`
  any line is also a group monopoly on this map (every side is exactly one 2-city + one 3-city group), so
  line drops to 0% — the reason for the "≥ 5 cities of complete groups" + "5 of 6 lots" pair.
- `lineMonopolyCitiesOnly` + `lineMonopolyMinTiles: 4`: line 37–55% (dominant).
- `groupMonopolyCount: 2` for 3p/4p: group 37–42%, line 0%.
- `groupMonopolyMinCities: 6`: group 7–12%, the gap between count 3 and min 5.
- Lower base tolls + early escalation (start 10–12): bankruptcy 62–68%, the opposite of the goal.
- Underdog ×1.5/×2 alone: round-10 leader still 67–71%; ×3 is what reaches ≤ 65%. Lowering
  `seatCashBonus` made seat 1 dominant (up to 35% in 4p): Phase 2 rules widen the first-mover edge, hence
  the larger per-count bonuses.

### Open issues
- Bots are not humans: humans will take over more, and may game the underdog rule (staying poorest on
  purpose is costly but possible). Re-measure with live telemetry in Phase 5.
- Underdog ×3 salary is a strong rubber band; if it feels unfair in playtests, ×2.5 costs ~2 pp on the
  round-10 metric (≈ 66–68%).
- 4p median turns 71 vs target 70 (see above).

## City Tycoon rules (Phase C, active when `balance.city` is set)

Contract: `CityConfig`, `Zone`, `CityStats` in `packages/engine/src/types.ts`. Classic rules apply unchanged when `balance.city` is absent (the frozen test fixtures).

- **Parcels and districts.** City tiles are parcels. A colour group is a district.
- **Zoning.** Landing on an unowned parcel (or an own parcel without a zone) opens `awaitBuild` with `needsZone: true`. Every `build` then carries a `zone`: residential, commercial, industrial or civic; `getLegalActions` lists each affordable level × the four zones (in that order). Without `needsZone` a `build` must carry no zone. The `zoned` event fires before the `propertyBought`/`built` events. The zone is kept on takeover and cleared when the parcel is sold back to the bank. Resorts have no zone.
- **Rent.** City toll = the classic toll × `zones[zone].tollMultiplier`, then × `districtMultiplier` when the owner holds the whole district, then × `hubMultiplier` when that district is also all one zone.
- **Per-turn economy.** At the start of each turn of a live player, right after `turnStarted` and before rolling (including turns spent on the island or on the jetport), the engine settles that player's city and emits `cityIncome` (only if they own at least one zoned parcel). `cash += net`; a negative net is capped at the player's cash and never causes debt; the event's `net` is the amount actually applied.
  - **Units.** Each parcel counts `level + 1` units.
  - **Population, jobs, pollution, civic.** Population = Σ residential units × `population`. Jobs = Σ commercial and industrial units × `jobs`. Pollution and civic happiness are the units × `pollution` / `happiness`.
  - **City happiness.** `baseHappiness` + Σ own civic happiness − Σ own pollution, plus adjacency effects.
  - **Adjacency.** Parcels next to each other on the board (tile index ± 1, wrapping; a non-city tile in between breaks adjacency), any owner, affect each other. Only zoned parcels count. A residential parcel gains `adjacencyCivicHappiness` per neighbouring civic unit and loses `adjacencyPollutionHappiness` per neighbouring pollution point. Each of these is added to the owner's city happiness.
  - **Gross income per parcel.** land price × `incomeRate` × units × modifiers:
    - residential × clamp(happiness / base, happinessFactorMin, happinessFactorMax)
    - commercial × clamp(population / jobs, demand bounds) × (1 + `commercialNearResidentialBonus` × adjacent residential parcels)
    - industrial (steady: ignores demand) × (1 + `industrialClusterBonus` × adjacent industrial parcels)
    - civic (steady service fees: no demand, adjacency or civic-district modifier; `incomeRate` 0 = earns nothing)
    - × (1 + `civicDistrictBonus` × civic parcels the owner holds in the same district) for residential, commercial and industrial parcels (civic services; `civicDistrictBonus` absent = 0)
    - × district / hub multipliers as for rent
  - Each parcel's income is rounded; gross = Σ parcel incomes. Demand is 1 when the city has no jobs.
  - **Upkeep.** Σ value × `upkeepRate` of the parcel's zone, rounded once. Net = gross − upkeep. Resorts have no income or upkeep.
- **Rezoning.** When `rezoneCostRate` is set, an `awaitBuild` on the player's own **zoned** parcel (landing on it, or right after taking it over) also lists `rezone {zone}` for each of the three other zones, if cash ≥ the cost = round(parcel value × `rezoneCostRate`). If no upgrade is affordable but a rezone is, the phase still opens with `maxLevel = level` (no builds; `rezone`/`skip` only). `rezone` pays the bank, changes the zone (level and value unchanged), emits `rezoned {from, to, cost}` and keeps `awaitBuild` with `rezoned: true` and `maxLevel` recomputed for the remaining cash (never below `level`); no second rezone in the same visit, while `build`/`skip` stay legal. Unzoned parcels (`needsZone`) and resorts can't be rezoned. Absent = no rezoning.
- **District development (landmarks).** When `landmarkMinDistrictParcels` is set, an upgrade offer on an own parcel caps at the tower (level 3) unless at least min(`landmarkMinDistrictParcels`, district size) parcels of that district are owned — by anyone, the parcel itself included (a developed neighbourhood); then the landmark (level 4) is offered as usual. Absent = no gate.
- **City fortune cards.** These effects only exist in city mode: outside it they are removed from the deck before the draw (so classic draws are unchanged). All amounts are rounded.
  - `cityBoom {multiplier}`: collect `multiplier` × your current city gross income (as in `cityStatsOf`) from the bank.
  - `smogFine {perUnit}`: pay `perUnit` × your industrial units to the bank (like `payCash`: liquidation, then bankruptcy, if short). Nothing happens with no industrial units.
  - `festival {perUnit}`: collect `perUnit` × your civic units from the bank.
- **Mayor perks.** Each player may bring one perk (`PlayerSetup.perk`: `planner`, `baron`, `shopkeeper` or `patron`); absent = none. A perk only exists when `balance.city.perks[perk]` is defined: `createGame` drops it from the player otherwise (classic games and the frozen fixtures never have one). Perks are fixed for the game and only change the owner's own numbers (`PerkDef`, every field optional, absent = neutral):
  - `rezoneCostFactor`: the owner's rezone cost = round(value × `rezoneCostRate` × factor).
  - `happiness`: added to the owner's city happiness.
  - `pollutionFactor`: pollution of the owner's parcels × factor, both in the owner's city pollution and in the adjacency penalty those parcels give neighbouring residential parcels (any owner).
  - `incomeFactor[zone]`: gross income of the owner's parcels of that zone × factor (before rounding, after every other modifier).
  - `civicDistrictExtra`: each own civic parcel counts 1 + this toward `civicDistrictBonus`.
  - Content perks: Urban Planner (`planner`), Industrial Baron (`baron`), Shopkeeper (`shopkeeper`), Civic Patron (`patron`); numbers in `defaultBalance.city.perks`. Bots take the perk of their personality (mayor → patron, merchant → shopkeeper, industrialist → baron, shark → planner). The Daily City uses no perks (same board for everyone).
- **Metropolis victory.** A player whose population reaches `metropolisPopulation` wins with reason `metropolis`. This is checked with the other win checks (after builds, takeovers, bankruptcies) and again at the end of every action (so free upgrades count); the existing win paths still apply and take precedence for the same player.
- **Comeback rules (city).** Both judge "poorest" / "richest" by net worth over live players, strictly (a tie means nobody); the underdog is the same player as for the underdog salary.
  - **City council grant** (`councilGrantPerRound`). At the start of a turn (in the city settlement, before the city net is applied), if the current player is the strictly poorest live player, the bank pays them round(`councilGrantPerRound` × current round). It is reported as `grant` on that turn's `cityIncome` event, which is then emitted even if the player owns no zoned parcel (gross, upkeep and net 0, no parcels). Cash change for the turn = `grant` + `net`; a negative net is capped at the cash after the grant. Absent/0 = no grant.
  - **Leader levy** (`leaderLevyRate`). At the start of a turn (in the city settlement), if the current player is the strictly richest live player (judged before the turn's grant and city net) and has gross city income > 0, they pay round(gross × `leaderLevyRate`) to the bank. It is reported as `levy` on that turn's `cityIncome` event and is already subtracted from `net` (net = gross − upkeep − levy, a negative net capped at cash as usual). Absent/0 = off.
  - **Tenant relief** (`tenantReliefRate`). A toll paid by the strictly poorest live player to the strictly richest live player is reduced to round(toll × (1 − `tenantReliefRate`)). Judged when the toll is charged. Other tolls, takeovers and taxes are unchanged. Absent/0 = off.
- **Net worth.** Unchanged (cash + invested value).
