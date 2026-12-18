/**
 * Dice Dynasty rules engine — public entry points. See docs/RULES.md.
 * Implementation is split across: state (draft helpers), rules (costs/tolls), resolve (dice,
 * movement, tiles, fortune), debt (liquidation/bankruptcy), turn (sequencing), win, legal.
 */
import { mergeBalance } from "./balance";
import { bankrupt, sellProperty } from "./debt";
import { isLegal } from "./legal";
import { moveSteps, offerUpgrade, resolveTile, rollDice, sendToIsland, teleport } from "./resolve";
import { buildCost, levelCost, maxAffordableLevel } from "./rules";
import { rezoneCost } from "./city";
import { addCash, cloneState, cur, emit, playerById, tileAt, type Ctx } from "./state";
import { continueTurn } from "./turn";
import type { Action, ApplyResult, GameConfig, GameState, Phase, PlayerState, RollBias, Zone } from "./types";
import { checkMetropolis, checkWin } from "./win";
import { seedToRng } from "./rng";

export { getLegalActions } from "./legal";
export { buildCost, canBeTakenOver, leaderOf, netWorth, sideOf, takeoverPrice, tollFor, underdogOf } from "./rules";
export { mergeBalance, tollEscalation, tollEscalationOf } from "./balance";
export { lineTiles, monopolyOf } from "./win";
export { adjacentParcels, cityStatsOf, perkOf, councilGrantOf, leaderLevyOf, tollReliefFactor, isCityFortune, isCityMode, landmarkAllowed, parcelIncome, rezoneCost, zoneUnits, ZONES } from "./city";

/**
 * Build initial state; phase = awaitRoll for players[0], round 1. Emits nothing (UI may show gameStarted).
 * `state.balance` is the effective config: `config.balance.byPlayerCount[players.length]` merged over
 * the base (see `mergeBalance`). Each player starts with `balance.luckCharges ?? 0` luck charges.
 * Throws on an invalid config (not 2–4 players, duplicate ids, wrong tile count) — configs are
 * programmer input, unlike actions.
 */
export function createGame(config: GameConfig): GameState {
  const { players, map } = config;
  if (players.length < 2 || players.length > 4) throw new Error("@dd/engine: a game needs 2–4 players");
  if (new Set(players.map((p) => p.id)).size !== players.length) throw new Error("@dd/engine: duplicate player ids");
  if (map.tiles.length !== 4 * map.sideLength) throw new Error("@dd/engine: map must have 4 * sideLength tiles");
  const balance = mergeBalance(config.balance, players.length);
  return {
    map,
    balance,
    fortuneDeck: config.fortuneDeck,
    seed: config.seed,
    rng: seedToRng(config.seed),
    players: players.map(({ perk, ...setup }, seat) => ({
      ...setup,
      // A perk only exists when the city config defines it (classic games never carry one).
      ...(perk && balance.city?.perks?.[perk] ? { perk } : {}),
      cash: balance.startingCash + seat * (balance.seatCashBonus ?? 0),
      position: 0,
      islandTurns: 0,
      doublesInRow: 0,
      bankrupt: false,
      luckCharges: Math.max(0, Math.floor(balance.luckCharges ?? 0)),
    })),
    properties: {},
    current: 0,
    round: 1,
    phase: { type: "awaitRoll" },
    galaTile: null,
    extraRoll: false,
    lastRoll: null,
    winner: null,
  };
}

function validate(state: GameState, action: Action): string | null {
  if (!action || typeof action !== "object" || typeof action.type !== "string") return "malformed action";
  if (state.winner || state.phase.type === "gameOver") return "game is over";
  const actor = state.players[state.current];
  if (!actor || action.playerId !== actor.id) return `not ${String(action.playerId)}'s turn`;
  if (!isLegal(state, action)) return `illegal action "${action.type}" in phase "${state.phase.type}"`;
  return null;
}

/** Pure reducer. Never mutates `state`. Returns ok:false for illegal actions (wrong player/phase/args, unaffordable). */
export function applyAction(state: GameState, action: Action): ApplyResult {
  try {
    const error = validate(state, action);
    if (error) return { ok: false, error };
    const ctx: Ctx = { s: cloneState(state), events: [] };
    handle(ctx, action);
    // City mode: free upgrades (start landing, fortune) can also complete a metropolis.
    checkMetropolis(ctx);
    return { ok: true, state: ctx.s, events: ctx.events };
  } catch (e) {
    // Should be unreachable for any input; never let a malformed state escape as a throw.
    return { ok: false, error: `internal error: ${e instanceof Error ? e.message : String(e)}` };
  }
}

function handle(ctx: Ctx, action: Action): void {
  const s = ctx.s;
  const p = cur(ctx);
  const phase = s.phase;
  switch (action.type) {
    case "roll":
      return handleRoll(ctx, action.bias);
    case "payBail":
      addCash(ctx, p, -s.balance.bail, "bail");
      p.islandTurns = 0;
      emit(ctx, { type: "leftIsland", playerId: p.id, how: "bail" });
      s.phase = { type: "awaitRoll" };
      return;
    case "build":
      if (phase.type === "awaitBuild") handleBuild(ctx, phase.tile, action.level, phase.needsZone ? action.zone : undefined);
      return;
    case "rezone":
      if (phase.type === "awaitBuild") handleRezone(ctx, phase.tile, action.zone);
      return;
    case "takeover":
      if (phase.type === "awaitTakeover") handleTakeover(ctx, phase.tile, phase.price);
      return;
    case "skip":
      return continueTurn(ctx);
    case "jet":
      // Jet turns get no dice and therefore no doubles bonus.
      s.extraRoll = false;
      teleport(ctx, action.tile, true);
      return resolveTile(ctx);
    case "gala":
      s.galaTile = action.tile;
      emit(ctx, { type: "galaMoved", playerId: p.id, tile: action.tile });
      return continueTurn(ctx);
    case "sell":
      return sellProperty(ctx, action.tile);
    case "declareBankruptcy":
      return bankrupt(ctx, phase.type === "awaitLiquidation" ? phase.creditor : null);
  }
}

function handleRoll(ctx: Ctx, bias?: RollBias): void {
  const s = ctx.s;
  const p: PlayerState = cur(ctx);
  if (bias !== undefined) {
    // Legality guarantees a charge is available (see getLegalActions).
    p.luckCharges -= 1;
    emit(ctx, { type: "luckUsed", playerId: p.id, bias, remaining: p.luckCharges });
  }
  const dice = rollDice(ctx, bias);
  const doubles = dice[0] === dice[1];
  s.lastRoll = dice;
  emit(ctx, { type: "diceRolled", playerId: p.id, dice, doubles });

  if (p.islandTurns > 0) {
    s.extraRoll = false;
    if (doubles) {
      // Escape and move normally, but island doubles never grant an extra roll.
      p.islandTurns = 0;
      emit(ctx, { type: "leftIsland", playerId: p.id, how: "doubles" });
      moveSteps(ctx, dice[0] + dice[1]);
      return resolveTile(ctx);
    }
    p.islandTurns--;
    if (p.islandTurns === 0) emit(ctx, { type: "leftIsland", playerId: p.id, how: "served" });
    return continueTurn(ctx);
  }

  if (doubles) {
    p.doublesInRow++;
    if (p.doublesInRow >= s.balance.maxDoublesInRow) {
      sendToIsland(ctx);
      return continueTurn(ctx);
    }
  }
  s.extraRoll = doubles;
  moveSteps(ctx, dice[0] + dice[1]);
  resolveTile(ctx);
}

function handleBuild(ctx: Ctx, tile: number, level: number, zone?: Zone): void {
  const s = ctx.s;
  const p = cur(ctx);
  const def = tileAt(s, tile)!;
  const price = def.kind === "city" || def.kind === "resort" ? def.price : 0;
  const existing = s.properties[tile];
  const from = existing?.level ?? -1;
  const total = buildCost(s, tile, from, level);
  p.cash -= total;
  const prop = existing ?? { owner: p.id, level: 0, value: 0 };
  s.properties[tile] = prop;
  if (zone) {
    prop.zone = zone;
    emit(ctx, { type: "zoned", playerId: p.id, tile, zone });
  }
  for (let l = from + 1; l <= level; l++) {
    const cost = levelCost(s, price, l);
    prop.value += cost;
    if (l === 0) emit(ctx, { type: "propertyBought", playerId: p.id, tile, cost });
    else emit(ctx, { type: "built", playerId: p.id, tile, level: l, cost });
  }
  prop.level = level;
  if (checkWin(ctx)) return;
  continueTurn(ctx);
}

function handleRezone(ctx: Ctx, tile: number, zone: Zone): void {
  const s = ctx.s;
  const p = cur(ctx);
  const prop = s.properties[tile]!;
  const from = prop.zone!;
  const cost = rezoneCost(s, tile)!;
  p.cash -= cost;
  prop.zone = zone;
  emit(ctx, { type: "rezoned", playerId: p.id, tile, from, to: zone, cost });
  const phase = s.phase as Extract<Phase, { type: "awaitBuild" }>;
  // Cash only went down, so the old maxLevel is still the cap; never below the current level.
  const maxLevel = Math.max(prop.level, maxAffordableLevel(s, tile, prop.level, phase.maxLevel, p.cash));
  s.phase = { ...phase, maxLevel, rezoned: true };
}

function handleTakeover(ctx: Ctx, tile: number, price: number): void {
  const s = ctx.s;
  const p = cur(ctx);
  const prop = s.properties[tile]!;
  const from = playerById(s, prop.owner)!;
  p.cash -= price;
  from.cash += price;
  prop.owner = p.id; // level, value and gala stay with the tile
  emit(ctx, { type: "takenOver", playerId: p.id, from: from.id, tile, price });
  if (checkWin(ctx)) return;
  if (!offerUpgrade(ctx, tile)) continueTurn(ctx);
}

export function currentPlayer(state: GameState): PlayerState {
  return state.players[state.current]!;
}
