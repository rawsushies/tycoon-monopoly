/**
 * Dice Dynasty — engine contract.
 *
 * This file is the shared contract between the engine, bots, sim and web UI.
 * Change it only deliberately: every package depends on these shapes.
 *
 * The engine is a pure reducer: `applyAction(state, action) -> { state, events }`.
 * No DOM, no network, no Math.random — all randomness flows through `state.rng`.
 */

export type PlayerId = string;
/** Index into `MapDef.tiles`. */
export type TileIndex = number;

// ───────────────────────────── Content definitions ─────────────────────────────

export type TileDef =
  | { kind: "start"; name: string }
  | { kind: "city"; name: string; group: string; price: number }
  | { kind: "resort"; name: string; price: number }
  | { kind: "fortune"; name: string }
  | { kind: "tax"; name: string }
  | { kind: "island"; name: string }
  | { kind: "jetport"; name: string }
  | { kind: "gala"; name: string };

export type TileKind = TileDef["kind"];

export interface ColorGroupDef {
  id: string;
  name: string;
  /** CSS colour used by the UI. */
  color: string;
}

export interface MapDef {
  id: string;
  name: string;
  /** Tiles per side, corners included in the count of the side they start. 8 => 32 tiles. */
  sideLength: number;
  /**
   * Board tiles in movement order, length = 4 * sideLength.
   * Corners are at indices 0, sideLength, 2*sideLength, 3*sideLength.
   * Side k ("line") = indices k*sideLength+1 .. k*sideLength+sideLength-1 (corners excluded).
   */
  tiles: TileDef[];
  groups: ColorGroupDef[];
}

export interface BalanceConfig {
  startingCash: number;
  /**
   * Extra starting cash per seat after the first (seat i gets startingCash + i * seatCashBonus).
   * Offsets first-mover advantage. Optional; defaults to 0.
   */
  seatCashBonus?: number;
  /** Paid when passing or landing on start. */
  salary: number;
  /** Extra paid when landing exactly on start. */
  startLandingBonus: number;
  /**
   * Cost of each building level as a multiplier of the tile's land price.
   * Index 0 = buying the land, 1 = outpost, 2 = villa, 3 = tower, 4 = landmark.
   * Total cost to reach level L from nothing = price * sum(buildCostMultipliers[0..L]).
   */
  buildCostMultipliers: [number, number, number, number, number];
  /** Toll = price * tollMultipliers[level] (before gala / other modifiers). */
  tollMultipliers: [number, number, number, number, number];
  /** Highest level that can be reached on the turn the land is bought (e.g. 2 = villa). */
  maxLevelOnPurchase: number;
  /** Landmark (level 4) requires the property to already be at level 3 at the start of the visit. */
  landmarkLevel: 4;
  /** Takeover price = takeoverMultiplier * propertyValue (value = total invested). */
  takeoverMultiplier: number;
  /** Selling to the bank returns sellBackRatio * propertyValue. */
  sellBackRatio: number;
  /** Tax tile charges taxRate * total property value (minimum 0), rounded. */
  taxRate: number;
  /** Turns spent on the island when landing there. */
  islandTurns: number;
  bail: number;
  /** Rolling this many doubles in a row sends the player to the island. */
  maxDoublesInRow: number;
  /** Resort toll = price * resortTollMultipliers[numberOfResortsOwnedByOwner - 1]. */
  resortTollMultipliers: number[];
  /** Toll multiplier on the city currently hosting the gala. */
  galaMultiplier: number;
  /** Number of full rounds before the game ends on net worth. A round = every live player had a turn. */
  turnLimit: number;
  /** Complete colour groups needed for a group monopoly win. */
  groupMonopolyCount: number;
  /** Bias strength 0..1 for a roll with a `bias` (Phase 2 control gauge). 0 disables. */
  rollBiasStrength: number;

  // ── Phase 2 additions (all optional; absent = feature off) ──
  /** Luck charges each player starts with. A `roll` with a `bias` spends one; with 0 charges bias is illegal. */
  luckCharges?: number;
  /** Late-game toll escalation: from `startRound` on, tolls × (1 + perRound × (round − startRound + 1)). */
  lateTollEscalation?: { startRound: number; perRound: number };
  /** Salary multiplier for the live player with the lowest net worth (comeback lever). 1 = off. */
  underdogSalaryMultiplier?: number;
  /** Landing exactly on start also grants a free one-level upgrade on one of your cities (max level 3). */
  startLandingFreeUpgrade?: boolean;
  /**
   * Line monopoly counts only the cities of a side (resorts excluded), so a rival resort no longer
   * blocks the side. Absent/false = Phase 1 rule (every city and resort on the side).
   */
  lineMonopolyCitiesOnly?: boolean;
  /**
   * Line monopoly needs at least this many of the side's line tiles (see `lineMonopolyCitiesOnly`).
   * Absent = all of them. E.g. 5 with resorts counted = "5 of the 6 lots on a side".
   */
  lineMonopolyMinTiles?: number;
  /**
   * Group monopoly also wins when the player's complete colour groups hold at least this many
   * cities in total (e.g. 6 = two 3-city groups). Absent = only `groupMonopolyCount` applies.
   */
  groupMonopolyMinCities?: number;
  /** Resorts can be taken over for `resortTakeoverMultiplier × value`. Absent = resorts can't be taken over. */
  resortTakeoverMultiplier?: number;
  /** City Tycoon economy (zoning, per-turn income, adjacency, districts, metropolis win). Absent = classic rules. */
  city?: CityConfig;
  /** Per-player-count overrides, merged over the base config by `createGame`. */
  byPlayerCount?: Partial<Record<2 | 3 | 4, Partial<Omit<BalanceConfig, "byPlayerCount">>>>;
}

// ── City Tycoon (Phase C) ──

/** Zoning of a city parcel. Chosen when the parcel is bought; kept on takeover. */
export type Zone = "residential" | "commercial" | "industrial" | "civic";

export interface ZoneDef {
  /** Visitor toll multiplier for parcels in this zone. */
  tollMultiplier: number;
  /** Gross income per owner turn = land price × incomeRate × (level + 1), before modifiers. */
  incomeRate: number;
  /** Upkeep per owner turn = invested value × upkeepRate. */
  upkeepRate: number;
  /** Residents per building level (level + 1 counts, so a bare lot counts as 1). */
  population: number;
  /** Jobs per building level (commercial + industrial). Population ÷ jobs drives demand. */
  jobs: number;
  /** Pollution per building level (industrial); lowers happiness of adjacent parcels. */
  pollution: number;
  /** Happiness per building level (civic); raises happiness of adjacent parcels and the owner's city. */
  happiness: number;
}

export interface CityConfig {
  zones: Record<Zone, ZoneDef>;
  /** Owner city happiness starts here (0..100 scale) before civic/pollution. */
  baseHappiness: number;
  /** Happiness change per adjacent civic level / per adjacent industrial pollution point (any owner). */
  adjacencyCivicHappiness: number;
  adjacencyPollutionHappiness: number;
  /** Residential income × clamp(happiness / baseHappiness, happinessFactorMin, happinessFactorMax). */
  happinessFactorMin: number;
  happinessFactorMax: number;
  /** Commercial/industrial income × clamp(population / jobs, demandFactorMin, demandFactorMax) (owner's city). */
  demandFactorMin: number;
  demandFactorMax: number;
  /** Income bonus (fraction) for a commercial parcel per adjacent residential parcel, and industrial per adjacent industrial. */
  commercialNearResidentialBonus: number;
  industrialClusterBonus: number;
  /** Owning every parcel of a district: income and toll × districtMultiplier; all one zone: × hubMultiplier on top. */
  districtMultiplier: number;
  hubMultiplier: number;
  /** Rezoning an own parcel costs invested value × rezoneCostRate. Absent = rezoning disabled. */
  rezoneCostRate?: number;
  /** Win: owner's total population reaches this (checked after every action). Absent/0 = off. */
  metropolisPopulation?: number;
  /** Landmark (level 4) needs ≥ min(this, district size) owned parcels (any owner) in the district. Absent = no gate. */
  landmarkMinDistrictParcels?: number;
  /** Non-civic parcel income × (1 + this × owner's civic parcels in the same district). Absent = 0. */
  civicDistrictBonus?: number;
  /** Comeback: the strictly poorest live player collects round × this at the start of their turn. Absent/0 = off. */
  councilGrantPerRound?: number;
  /** Comeback: tolls paid by the strictly poorest to the strictly richest live player × (1 − this). Absent/0 = off. */
  tenantReliefRate?: number;
  /** Comeback: the strictly richest live player pays this × their gross city income at the start of their turn. Absent/0 = off. */
  leaderLevyRate?: number;
  /** Mayor perks by id (see `PerkDef`, docs/RULES.md "Mayor perks"). A player's perk only exists if defined here. */
  perks?: Partial<Record<PerkId, PerkDef>>;
}

/** Mayor perk a player picks at setup (city mode only). */
export type PerkId = "planner" | "baron" | "shopkeeper" | "patron";

/** Owner-only modifiers of a mayor perk. Every field is optional; absent = neutral. */
export interface PerkDef {
  /** Rezone cost × this. */
  rezoneCostFactor?: number;
  /** Added to the owner's city happiness. */
  happiness?: number;
  /** Pollution of the owner's parcels × this (own city and the adjacency penalty they cause). */
  pollutionFactor?: number;
  /** Gross income of the owner's parcels of a zone × this. */
  incomeFactor?: Partial<Record<Zone, number>>;
  /** Each own civic parcel counts 1 + this toward `civicDistrictBonus`. */
  civicDistrictExtra?: number;
}

export type FortuneEffect =
  | { type: "gainCash"; amount: number }
  | { type: "payCash"; amount: number }
  | { type: "collectFromEach"; amount: number }
  | { type: "payEach"; amount: number }
  | { type: "moveTo"; tile: TileIndex; collectSalary: boolean }
  | { type: "moveSteps"; steps: number }
  | { type: "goToIsland" }
  | { type: "goToJetport" }
  | { type: "freeUpgrade" }
  /** City mode only: collect `multiplier` × your city gross income. */
  | { type: "cityBoom"; multiplier: number }
  /** City mode only: pay `perUnit` × your industrial units (liquidation if short). */
  | { type: "smogFine"; perUnit: number }
  /** City mode only: collect `perUnit` × your civic units. */
  | { type: "festival"; perUnit: number };

export interface FortuneCard {
  id: string;
  title: string;
  text: string;
  effect: FortuneEffect;
}

// ───────────────────────────── Runtime state ─────────────────────────────

export type BotLevel = "easy" | "normal" | "hard";

export interface PlayerSetup {
  id: PlayerId;
  name: string;
  /** CSS colour for the token. */
  color: string;
  isBot: boolean;
  botLevel?: BotLevel;
  /** City mode: the player's mayor perk (dropped by `createGame` unless `balance.city.perks` defines it). */
  perk?: PerkId;
}

export interface PlayerState extends PlayerSetup {
  cash: number;
  position: TileIndex;
  /** Turns remaining on the island; 0 = free. */
  islandTurns: number;
  doublesInRow: number;
  bankrupt: boolean;
  /** Remaining luck charges (see BalanceConfig.luckCharges). */
  luckCharges: number;
}

export interface PropertyState {
  owner: PlayerId;
  /** 0 = land only, 1 outpost, 2 villa, 3 tower, 4 landmark. Resorts stay at 0. */
  level: number;
  /** Total cash invested (land + buildings); basis for takeover / sell / net worth. */
  value: number;
  /** City parcels in city mode only. */
  zone?: Zone;
}

/** Why a player owes money (see `awaitLiquidation`). */
export type DebtReason = "toll" | "tax" | "fortune" | "payEach";

export type WinReason = "bankruptcy" | "groupMonopoly" | "lineMonopoly" | "resortMonopoly" | "turnLimit" | "metropolis";

export type Phase =
  /** Current player must roll. If on the island, they may also `payBail`. */
  | { type: "awaitRoll" }
  /** Landed on an empty city/resort, or own city: may `build` up to `maxLevel`, or `skip`. */
  | {
      type: "awaitBuild";
      tile: TileIndex;
      minLevel: number;
      maxLevel: number;
      /** City mode: the parcel is unzoned, so every `build` must carry a `zone`. */
      needsZone?: boolean;
      /** City mode: the player already rezoned this parcel during this visit (one rezone per visit). */
      rezoned?: boolean;
    }
  /** Just paid toll on a rival's city: may `takeover` for `price`, or `skip`. */
  | { type: "awaitTakeover"; tile: TileIndex; price: number }
  /** Standing on the jetport at the start of a turn: must `jet` to a tile (instead of rolling). */
  | { type: "awaitJetTarget" }
  /** Landed on the gala tile and owns at least one city: must pick one with `gala`, or `skip`. */
  | { type: "awaitGalaTarget" }
  /** Owes `amount` (to `creditor`, or the bank if null) but lacks cash: `sell` properties or `declareBankruptcy`. */
  | {
      type: "awaitLiquidation";
      amount: number;
      creditor: PlayerId | null;
      /** (Optional, engine-internal) what the debt is for, so the right event is emitted once paid. */
      reason?: DebtReason;
      /** (Optional) tile the toll is owed on, when `reason` is "toll". */
      tile?: TileIndex;
      /** (Optional) players who each receive an equal share, when `reason` is "payEach". */
      recipients?: PlayerId[];
    }
  | { type: "gameOver" };

export interface GameState {
  map: MapDef;
  balance: BalanceConfig;
  fortuneDeck: FortuneCard[];
  seed: number;
  /** Current RNG state (mulberry32). Advance only via rng.ts helpers. */
  rng: number;
  players: PlayerState[];
  /** Keyed by tile index; present only for owned tiles. */
  properties: Record<TileIndex, PropertyState>;
  /** Index into `players` of whoever must act now. */
  current: number;
  /** 1-based round counter. */
  round: number;
  phase: Phase;
  /** Tile hosting the gala (toll multiplied), or null. */
  galaTile: TileIndex | null;
  /** Whether the current player has a bonus roll pending from doubles. */
  extraRoll: boolean;
  /** Last dice rolled, for UI display. */
  lastRoll: [number, number] | null;
  winner: { playerId: PlayerId; reason: WinReason } | null;
}

// ───────────────────────────── Actions ─────────────────────────────

export type RollBias = "odd" | "even" | "low" | "high";

export type Action =
  | { type: "roll"; playerId: PlayerId; bias?: RollBias }
  /** Buy and/or build up to `level` on the tile from the awaitBuild phase. */
  | { type: "build"; playerId: PlayerId; level: number; zone?: Zone }
  | { type: "takeover"; playerId: PlayerId }
  /** City mode, awaitBuild on your own zoned parcel: change its zone for `rezoneCost` (see CityConfig.rezoneCostRate). */
  | { type: "rezone"; playerId: PlayerId; zone: Zone }
  | { type: "skip"; playerId: PlayerId }
  | { type: "jet"; playerId: PlayerId; tile: TileIndex }
  | { type: "gala"; playerId: PlayerId; tile: TileIndex }
  | { type: "payBail"; playerId: PlayerId }
  | { type: "sell"; playerId: PlayerId; tile: TileIndex }
  | { type: "declareBankruptcy"; playerId: PlayerId };

export type ActionType = Action["type"];

// ───────────────────────────── Events (for UI animation & logs) ─────────────────────────────

export type GameEvent =
  | { type: "gameStarted"; players: PlayerId[] }
  | { type: "turnStarted"; playerId: PlayerId; round: number }
  | { type: "diceRolled"; playerId: PlayerId; dice: [number, number]; doubles: boolean }
  | { type: "moved"; playerId: PlayerId; from: TileIndex; to: TileIndex; steps: number; passedStart: boolean; teleport: boolean }
  | { type: "salaryPaid"; playerId: PlayerId; amount: number }
  | { type: "propertyBought"; playerId: PlayerId; tile: TileIndex; cost: number }
  | { type: "built"; playerId: PlayerId; tile: TileIndex; level: number; cost: number }
  | { type: "tollPaid"; from: PlayerId; to: PlayerId; tile: TileIndex; amount: number }
  | { type: "takenOver"; playerId: PlayerId; from: PlayerId; tile: TileIndex; price: number }
  | { type: "taxPaid"; playerId: PlayerId; amount: number }
  | { type: "fortuneDrawn"; playerId: PlayerId; card: FortuneCard }
  | { type: "cashChanged"; playerId: PlayerId; delta: number; reason: string }
  | { type: "sentToIsland"; playerId: PlayerId }
  | { type: "leftIsland"; playerId: PlayerId; how: "doubles" | "bail" | "served" }
  | { type: "galaMoved"; playerId: PlayerId; tile: TileIndex }
  | { type: "propertySold"; playerId: PlayerId; tile: TileIndex; amount: number }
  | { type: "playerBankrupt"; playerId: PlayerId; creditor: PlayerId | null }
  | { type: "turnEnded"; playerId: PlayerId }
  | { type: "luckUsed"; playerId: PlayerId; bias: RollBias; remaining: number }
  | { type: "zoned"; playerId: PlayerId; tile: TileIndex; zone: Zone }
  | { type: "rezoned"; playerId: PlayerId; tile: TileIndex; from: Zone; to: Zone; cost: number }
  /** City mode: per-turn city economy settled at the start of the owner's turn (net may be negative). */
  | {
      type: "cityIncome";
      playerId: PlayerId;
      gross: number;
      upkeep: number;
      net: number;
      population: number;
      happiness: number;
      /** Per-parcel gross income, for floating labels. */
      parcels: { tile: TileIndex; income: number }[];
      /** City council grant paid this turn (comeback; already in cash, not part of `net`). */
      grant?: number;
      /** Leader levy paid this turn (comeback; already subtracted from `net`). */
      levy?: number;
    }
  | { type: "gameOver"; winner: PlayerId; reason: WinReason };

/** Aggregated city stats for one player (see `cityStatsOf`). */
export interface CityStats {
  population: number;
  jobs: number;
  /** 0..100-ish. */
  happiness: number;
  pollution: number;
  /** population ÷ jobs clamped by demandFactorMin/Max (1 when no jobs). */
  demand: number;
  gross: number;
  upkeep: number;
  net: number;
  zones: Record<Zone, number>;
  /** District ids fully owned by the player. */
  districts: string[];
  /** Gross income per owned parcel. */
  parcels: { tile: TileIndex; income: number }[];
}

// ───────────────────────────── API shapes ─────────────────────────────

export interface GameConfig {
  seed: number;
  map: MapDef;
  balance: BalanceConfig;
  fortuneDeck: FortuneCard[];
  players: PlayerSetup[];
}

export type ApplyResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: string };
