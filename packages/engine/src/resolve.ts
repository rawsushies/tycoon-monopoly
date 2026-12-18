/** Movement, dice and tile resolution. */
import { canRezone, cityStatsOf, isCityFortune, isCityMode, landmarkAllowed, tollReliefFactor, zoneUnits } from "./city";
import { charge } from "./debt";
import { nextInt, nextRandom } from "./rng";
import { buildCost, canBeTakenOver, maxAffordableLevel, takeoverPrice, tollFor, underdogOf } from "./rules";
import { addCash, cur, emit, findTile, ownedCities, ownedTiles, tileAt, type Ctx } from "./state";
import { continueTurn } from "./turn";
import type { RollBias, TileIndex } from "./types";

/** Guard against pathological maps/decks where fortune movement could chain forever. */
const MAX_RESOLVE_DEPTH = 8;

function d6(ctx: Ctx): number {
  const r = nextInt(ctx.s.rng, 1, 6);
  ctx.s.rng = r.rng;
  return r.value;
}

export function biasMatches(total: number, bias: RollBias): boolean {
  switch (bias) {
    case "odd":
      return total % 2 === 1;
    case "even":
      return total % 2 === 0;
    case "low":
      return total <= 6;
    case "high":
      return total >= 8;
  }
}

export function rollDice(ctx: Ctx, bias?: RollBias): [number, number] {
  let dice: [number, number] = [d6(ctx), d6(ctx)];
  const strength = ctx.s.balance.rollBiasStrength;
  if (bias && strength > 0 && !biasMatches(dice[0] + dice[1], bias)) {
    const r = nextRandom(ctx.s.rng);
    ctx.s.rng = r.rng;
    if (r.value < strength) dice = [d6(ctx), d6(ctx)];
  }
  return dice;
}

function paySalary(ctx: Ctx, landedOnStart: boolean): void {
  const p = cur(ctx);
  const b = ctx.s.balance;
  // The comeback bonus is judged before the salary lands, and paid as a separate cash change.
  const underdog = (b.underdogSalaryMultiplier ?? 1) !== 1 && underdogOf(ctx.s) === p.id;
  p.cash += b.salary;
  emit(ctx, { type: "salaryPaid", playerId: p.id, amount: b.salary });
  if (underdog) addCash(ctx, p, Math.round(b.salary * (b.underdogSalaryMultiplier! - 1)), "underdogSalary");
  if (landedOnStart) {
    addCash(ctx, p, b.startLandingBonus, "startLandingBonus");
    if (b.startLandingFreeUpgrade) startLandingUpgrade(ctx);
  }
}

/**
 * Free one-level upgrade for landing exactly on start: the player's most developed city below the
 * tower (ties → higher land price → lower index). Free, so `value` is unchanged.
 */
function startLandingUpgrade(ctx: Ctx): void {
  const s = ctx.s;
  const p = cur(ctx);
  const cap = s.balance.landmarkLevel - 1;
  let best: TileIndex | null = null;
  for (const t of ownedCities(s, p.id)) {
    const lvl = s.properties[t]!.level;
    if (lvl >= cap) continue;
    if (best === null) {
      best = t;
      continue;
    }
    const bl = s.properties[best]!.level;
    if (lvl > bl || (lvl === bl && price(ctx, t) > price(ctx, best))) best = t;
  }
  if (best === null) return;
  const prop = s.properties[best]!;
  prop.level += 1;
  emit(ctx, { type: "built", playerId: p.id, tile: best, level: prop.level, cost: 0 });
}

/** Walk `steps` (negative = backwards; going backwards over start pays nothing). */
export function moveSteps(ctx: Ctx, steps: number): void {
  const p = cur(ctx);
  const n = ctx.s.map.tiles.length;
  const from = p.position;
  const raw = from + steps;
  const to = ((raw % n) + n) % n;
  const passedStart = steps > 0 && raw >= n;
  p.position = to;
  emit(ctx, { type: "moved", playerId: p.id, from, to, steps, passedStart, teleport: false });
  if (passedStart) paySalary(ctx, to === 0);
}

/**
 * Jump forward to `to`. Start is passed when `to < from` (this matches the jetport rule
 * "target index < jetport index"); salary is only paid when `collectSalary`.
 * Arriving exactly on start also pays the landing bonus, as with dice movement.
 */
export function teleport(ctx: Ctx, to: TileIndex, collectSalary: boolean): void {
  const p = cur(ctx);
  const n = ctx.s.map.tiles.length;
  const from = p.position;
  const passedStart = to < from;
  p.position = to;
  emit(ctx, { type: "moved", playerId: p.id, from, to, steps: (to - from + n) % n, passedStart, teleport: true });
  if (passedStart && collectSalary) paySalary(ctx, to === 0);
}

/** Put the current player on the island (moving their token there if needed). Cancels the doubles bonus. */
export function sendToIsland(ctx: Ctx): void {
  const p = cur(ctx);
  const island = findTile(ctx.s, "island");
  if (island !== null && p.position !== island) {
    const n = ctx.s.map.tiles.length;
    emit(ctx, {
      type: "moved",
      playerId: p.id,
      from: p.position,
      to: island,
      steps: (island - p.position + n) % n,
      passedStart: false,
      teleport: true,
    });
    p.position = island;
  }
  p.islandTurns = ctx.s.balance.islandTurns;
  ctx.s.extraRoll = false;
  emit(ctx, { type: "sentToIsland", playerId: p.id });
}

/** Offer to buy an unowned property. Returns false if the land is unaffordable. */
function offerPurchase(ctx: Ctx, tile: TileIndex): boolean {
  const s = ctx.s;
  const def = tileAt(s, tile);
  const cash = cur(ctx).cash;
  if (buildCost(s, tile, -1, 0) > cash) return false;
  const cap = def?.kind === "city" ? s.balance.maxLevelOnPurchase : 0;
  s.phase = { type: "awaitBuild", tile, minLevel: 0, maxLevel: maxAffordableLevel(s, tile, -1, cap, cash) };
  if (isCityMode(s) && def?.kind === "city") s.phase.needsZone = true;
  return true;
}

/** Offer to upgrade the current player's own city (also used after a takeover). Returns false if nothing to offer. */
export function offerUpgrade(ctx: Ctx, tile: TileIndex): boolean {
  const s = ctx.s;
  const prop = s.properties[tile];
  if (!prop || tileAt(s, tile)?.kind !== "city") return false;
  const cash = cur(ctx).cash;
  const landmark = s.balance.landmarkLevel;
  // Below the tower you may build up to the tower; the landmark needs the tower at the start of the visit.
  // City mode: the landmark also needs enough parcels of the district (district development).
  const cap = prop.level < landmark - 1 || !landmarkAllowed(s, tile, prop.owner) ? landmark - 1 : landmark;
  const max = prop.level >= landmark ? prop.level : maxAffordableLevel(s, tile, prop.level, cap, cash);
  // City mode: a rezone alone also opens the phase (no builds: maxLevel = level).
  if (max <= prop.level && !canRezone(s, prop.owner, tile, cash)) return false;
  s.phase = { type: "awaitBuild", tile, minLevel: prop.level + 1, maxLevel: Math.max(max, prop.level) };
  if (isCityMode(s) && !prop.zone) s.phase.needsZone = true;
  return true;
}

function resolveProperty(ctx: Ctx, tile: TileIndex): void {
  const s = ctx.s;
  const p = cur(ctx);
  const prop = s.properties[tile];
  if (!prop) {
    if (!offerPurchase(ctx, tile)) continueTurn(ctx);
    return;
  }
  if (prop.owner === p.id) {
    if (!offerUpgrade(ctx, tile)) continueTurn(ctx);
    return;
  }
  const toll = Math.round(tollFor(s, tile) * tollReliefFactor(s, p.id, prop.owner));
  if (toll > 0 && !charge(ctx, toll, prop.owner, { reason: "toll", tile })) return;
  const price = takeoverPrice(s, tile);
  if (canBeTakenOver(s, tile) && p.cash >= price) {
    s.phase = { type: "awaitTakeover", tile, price };
    return;
  }
  continueTurn(ctx);
}

/** Resolve the tile the current player stands on, ending in an interactive phase or `continueTurn`. */
export function resolveTile(ctx: Ctx, depth = 0): void {
  const s = ctx.s;
  const p = cur(ctx);
  const def = tileAt(s, p.position);
  if (!def || depth > MAX_RESOLVE_DEPTH) return continueTurn(ctx);
  switch (def.kind) {
    case "city":
    case "resort":
      return resolveProperty(ctx, p.position);
    case "fortune":
      return drawFortune(ctx, depth);
    case "tax": {
      let total = 0;
      for (const t of ownedTiles(s, p.id)) total += s.properties[t]!.value;
      const amount = Math.max(0, Math.round(s.balance.taxRate * total));
      if (charge(ctx, amount, null, { reason: "tax" })) continueTurn(ctx);
      return;
    }
    case "island":
      sendToIsland(ctx);
      return continueTurn(ctx);
    case "gala":
      if (ownedCities(s, p.id).length > 0) {
        s.phase = { type: "awaitGalaTarget" };
        return;
      }
      return continueTurn(ctx);
    default: // start (salary handled by movement), jetport (acts next turn)
      return continueTurn(ctx);
  }
}

function drawFortune(ctx: Ctx, depth: number): void {
  const s = ctx.s;
  const p = cur(ctx);
  // City cards only exist in city mode; filtering keeps classic draws identical.
  const deck = isCityMode(s) ? s.fortuneDeck : s.fortuneDeck.filter((c) => !isCityFortune(c.effect));
  if (deck.length === 0) return continueTurn(ctx);
  const r = nextInt(s.rng, 0, deck.length - 1);
  s.rng = r.rng;
  const card = deck[r.value]!;
  emit(ctx, { type: "fortuneDrawn", playerId: p.id, card });
  const e = card.effect;
  const others = s.players.filter((o) => o.id !== p.id && !o.bankrupt);
  switch (e.type) {
    case "gainCash":
      addCash(ctx, p, e.amount, "fortune");
      return continueTurn(ctx);
    case "payCash":
      if (charge(ctx, e.amount, null, { reason: "fortune" })) continueTurn(ctx);
      return;
    case "collectFromEach":
      for (const o of others) {
        const take = Math.min(e.amount, o.cash);
        addCash(ctx, o, -take, "fortune");
        addCash(ctx, p, take, "fortune");
      }
      return continueTurn(ctx);
    case "payEach": {
      const total = e.amount * others.length;
      if (charge(ctx, total, null, { reason: "payEach", recipients: others.map((o) => o.id) })) continueTurn(ctx);
      return;
    }
    case "moveTo":
      if (!tileAt(s, e.tile)) return continueTurn(ctx);
      teleport(ctx, e.tile, e.collectSalary);
      return resolveTile(ctx, depth + 1);
    case "moveSteps":
      moveSteps(ctx, e.steps);
      return resolveTile(ctx, depth + 1);
    case "goToIsland":
      sendToIsland(ctx);
      return continueTurn(ctx);
    case "goToJetport": {
      const jet = findTile(s, "jetport");
      if (jet !== null) {
        // Fly there without salary; the doubles bonus is cancelled so the jet happens next turn.
        teleport(ctx, jet, false);
        s.extraRoll = false;
      }
      return continueTurn(ctx);
    }
    case "freeUpgrade": {
      // Cheapest = lowest land price (ties → lowest tile index); free, so `value` is unchanged.
      const candidates = ownedCities(s, p.id).filter((t) => s.properties[t]!.level < s.balance.landmarkLevel - 1);
      let best: TileIndex | null = null;
      for (const t of candidates) if (best === null || price(ctx, t) < price(ctx, best)) best = t;
      if (best !== null) {
        const prop = s.properties[best]!;
        prop.level += 1;
        emit(ctx, { type: "built", playerId: p.id, tile: best, level: prop.level, cost: 0 });
      }
      return continueTurn(ctx);
    }
    case "cityBoom":
      addCash(ctx, p, Math.round(e.multiplier * cityStatsOf(s, p.id).gross), "fortune");
      return continueTurn(ctx);
    case "smogFine": {
      const fine = Math.round(e.perUnit * zoneUnits(s, p.id, "industrial"));
      if (fine <= 0 || charge(ctx, fine, null, { reason: "fortune" })) continueTurn(ctx);
      return;
    }
    case "festival":
      addCash(ctx, p, Math.round(e.perUnit * zoneUnits(s, p.id, "civic")), "fortune");
      return continueTurn(ctx);
  }
}

function price(ctx: Ctx, tile: TileIndex): number {
  const def = tileAt(ctx.s, tile);
  return def && (def.kind === "city" || def.kind === "resort") ? def.price : Infinity;
}
