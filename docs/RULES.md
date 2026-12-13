# Dice Dynasty — Rules Spec (Phase 1)

The source of truth for `@dd/engine`. Types live in `packages/engine/src/types.ts`.
All numbers come from `BalanceConfig` (`packages/content/src/balance.ts`); never hard-code them.

## Setup
- 2–4 players start on tile 0. Seat *i* (0-based) starts with `startingCash + i × seatCashBonus` to offset first-mover advantage; `round = 1`, `current = 0`, phase `awaitRoll`.
- `rng = seedToRng(seed)`. The same seed + same actions ⇒ identical states and events (determinism is tested).
- The fortune deck is drawn uniformly at random (with replacement) using the RNG.

## Turn structure
A turn starts with `turnStarted`. The actor is always `players[current]`.

1. **Start of turn**
   - If the player stands on the **jetport** → phase `awaitJetTarget`. `jet {tile}` (any tile except the jetport itself) teleports there (`moved` with `teleport: true`; passing start pays salary if the target index < jetport index), then resolve that tile. No dice this turn (no doubles bonus).
   - Otherwise phase `awaitRoll`.
2. **Roll** — two d6 via RNG. `bias` is optional; with `rollBiasStrength > 0` the engine re-rolls once (at that probability) when the total doesn't match the bias (odd/even total, low = 2–6, high = 8–12). With strength 0 the bias is ignored.
   - **Doubles**: `doublesInRow++`. If it reaches `maxDoublesInRow` → `sentToIsland`, turn ends (no move).
   - Otherwise move `d1+d2` steps (`moved`). Passing or landing on tile 0 pays `salary` (`salaryPaid`); landing exactly on 0 also pays `startLandingBonus`.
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
| rival city/resort | Pay `tollFor(tile)` (`tollPaid`). If short → liquidation (below). After paying, if the tile is a **city with level < 4** and the player can afford `takeoverMultiplier × value` → `awaitTakeover{price}`. |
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
- Owner bankrupt/none ⇒ 0.

### Takeover
- `takeover`: pay `price` to the owner, ownership moves (level and value are unchanged), `takenOver`. If the gala is on that tile it stays.
- Then, if the new owner can afford an upgrade, move to `awaitBuild` on that tile as for "own city".
- Landmarks (level 4) can never be taken over.

### Liquidation & bankruptcy
- When a payment exceeds cash: phase `awaitLiquidation{amount, creditor}`.
  - `sell{tile}` (own property) → bank pays `round(sellBackRatio × value)`, the property is removed (`propertySold`); if it was the gala tile, `galaTile = null`.
  - As soon as cash ≥ amount the debt is paid automatically (`tollPaid`/`taxPaid`/`cashChanged`) and the turn continues where it left off (e.g. a takeover offer after a toll is **not** offered after liquidation; simply continue to the doubles/end-of-turn step).
  - `declareBankruptcy` (always legal in this phase; the engine also does it automatically if the player owns nothing): the player's remaining cash goes to the creditor, all properties return to the bank, `bankrupt = true`, `playerBankrupt`. Their turn ends.
- Bankrupt players are skipped forever.

## Win conditions
Checked after every action that changes ownership or bankruptcy, and at end of round:
1. **bankruptcy** — only one non-bankrupt player remains.
2. **groupMonopoly** — a player owns every city of `groupMonopolyCount` different colour groups.
3. **lineMonopoly** — a player owns every city/resort tile on one side (corners and non-property tiles excluded).
4. **resortMonopoly** — a player owns every resort on the map.
5. **turnLimit** — after round `turnLimit` finishes, the highest `netWorth` wins (tie → lowest seat index).

On a win: `winner` set, phase `gameOver`, `gameOver` event. No further actions are legal.

## Determinism & purity
- `applyAction` never mutates its input (tests deep-freeze states).
- No `Date`, no `Math.random`.
