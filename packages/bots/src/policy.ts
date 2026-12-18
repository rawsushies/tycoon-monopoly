/**
 * Bot decision policies, one handler per phase, branching by level.
 *
 * - easy:   random among "not obviously suicidal" options (small cash reserve).
 * - normal: greedy rules — reserve scaled to the biggest rival toll, set-completing buys/takeovers.
 * - hard:   scores options in money terms with an expected-value lookahead over the next 2d6 roll
 *           (risk of landing on rival tolls vs cash) and monopoly-distance awareness (win / block).
 */
import type { Action, BotLevel, GameState, Phase, PlayerState, TileIndex } from "@dd/engine";
import type { CityStats } from "@dd/engine";
import { applyAction, cityStatsOf, isCityFortune, zoneUnits } from "@dd/engine";
import {
  acquisitionDelta,
  alivePlayers,
  boardInfo,
  buildCostOf,
  cityTollAtLevel,
  diceDistribution,
  futureTollFactor,
  liquidationValue,
  lossOnRelease,
  maxRivalToll,
  maxRivalTollInReach,
  ownerOf,
  priceOf,
  resortsOwnedBy,
  salaryFor,
  setShare,
  takeoverPriceOf,
  takeoverable,
  taxFor,
  tollAt,
  tollFor,
} from "./analysis";
import { chooseRezone, chooseZoneBuild, personalityOf, rivalMetropolisPressure } from "./city";

type ActionOf<T extends Action["type"]> = Extract<Action, { type: T }>;
type PhaseOf<T extends Phase["type"]> = Extract<Phase, { type: T }>;

export interface Ctx {
  state: GameState;
  me: PlayerState;
  level: BotLevel;
  rng: () => number;
  /** Cash the bot tries to keep after voluntary spending. */
  reserve: number;
  /** Money value of one unit of monopoly "potential" (see analysis.potential). */
  unit: number;
}

const ofType =
  <T extends Action["type"]>(type: T) =>
  (a: Action): a is ActionOf<T> =>
    a.type === type;

function pickRandom<T>(items: readonly T[], rng: () => number): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
}

function argMax<T>(items: readonly T[], score: (x: T) => number): T | undefined {
  let best: T | undefined;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const it of items) {
    const s = score(it);
    if (s > bestScore) {
      best = it;
      bestScore = s;
    }
  }
  return best;
}

/** Cash reserve kept after voluntary spending, per level. */
export function reserveFor(state: GameState, me: PlayerState, level: BotLevel): number {
  const start = state.balance.startingCash;
  // City income arrives every turn, so a bot with a running city needs a smaller buffer.
  const k = state.balance.city ? CITY_RESERVE_FACTOR : 1;
  return k * baseReserve(state, me, level, start);
}

const CITY_RESERVE_FACTOR = 0.8;

function baseReserve(state: GameState, me: PlayerState, level: BotLevel, start: number): number {
  switch (level) {
    case "easy":
      return Math.max(0.05 * start, 0.5 * maxRivalTollInReach(state, me.id, me.position));
    case "normal":
      return Math.max(0.1 * start, 0.8 * maxRivalToll(state, me.id));
    case "hard":
      return Math.max(0.08 * start, 0.5 * maxRivalToll(state, me.id));
  }
}

export function makeCtx(state: GameState, level: BotLevel, rng: () => number): Ctx {
  const me = state.players[state.current]!;
  return {
    state,
    me,
    level,
    rng,
    reserve: reserveFor(state, me, level),
    unit: state.balance.startingCash / 400,
  };
}

// ───────────────────────────── Valuation helpers ─────────────────────────────

/** Expected number of rival visits to a given tile over the (capped) rest of the game. */
function expectedVisits(ctx: Ctx): number {
  const { state } = ctx;
  const rivals = alivePlayers(state).length - 1;
  const remaining = Math.max(1, state.balance.turnLimit - state.round + 1);
  return (rivals * Math.min(remaining, 10)) / 7;
}

/** Cost of having to pay `due` with `cash` in hand and `liquid` obtainable by selling. */
function shortfallPenalty(ctx: Ctx, due: number, cash: number, liquid: number): number {
  if (due <= cash) return 0;
  const short = due - cash;
  const r = ctx.state.balance.sellBackRatio;
  if (short <= liquid)
    return (short * (1 - r)) / Math.max(r, 0.05) + 0.02 * ctx.state.balance.startingCash;
  return 5 * ctx.state.balance.startingCash; // bankruptcy
}

/** Unavoidable payment on landing on `t` (rival toll or tax). */
function dueAt(ctx: Ctx, t: TileIndex, extraPropertyValue = 0): number {
  const def = ctx.state.map.tiles[t];
  if (def?.kind === "tax") {
    return (
      taxFor(ctx.state, ctx.me.id) + Math.round(ctx.state.balance.taxRate * extraPropertyValue)
    );
  }
  return tollFor(ctx.state, t, ctx.me.id);
}

/**
 * Expected loss over the next roll from `from`, if the bot holds `cash` and has invested an extra
 * `extraValue` (not yet reflected in the state) in property.
 */
export function nextRollRisk(ctx: Ctx, from: TileIndex, cash: number, extraValue = 0): number {
  const { state } = ctx;
  const n = state.map.tiles.length;
  const dist = diceDistribution();
  const liquid = liquidationValue(state, ctx.me.id) + extraValue * state.balance.sellBackRatio;
  const pay = salaryFor(state, ctx.me.id);
  let risk = 0;
  for (let s = 2; s <= 12; s++) {
    const t = (from + s) % n;
    const salary = from + s >= n ? pay : 0;
    risk +=
      (dist[s] ?? 0) * shortfallPenalty(ctx, dueAt(ctx, t, extraValue), cash + salary, liquid);
  }
  return risk;
}

function reservePenalty(ctx: Ctx, cashAfter: number): number {
  return Math.max(0, ctx.reserve - cashAfter);
}

/** Average cash effect of a fortune card (movement cards valued at 0 except salary / island). */
function fortuneEV(ctx: Ctx): number {
  const city = ctx.state.balance.city !== undefined;
  // City cards only exist in city mode (the engine drops them otherwise).
  const deck = ctx.state.fortuneDeck.filter((c) => city || !isCityFortune(c.effect));
  if (deck.length === 0) return 0;
  const rivals = alivePlayers(ctx.state).length - 1;
  let sum = 0;
  for (const c of deck) {
    const e = c.effect;
    if (e.type === "gainCash") sum += e.amount;
    else if (e.type === "payCash") sum -= e.amount;
    else if (e.type === "collectFromEach") sum += e.amount * rivals;
    else if (e.type === "payEach") sum -= e.amount * rivals;
    else if (e.type === "moveTo" && e.collectSalary) sum += ctx.state.balance.salary;
    else if (e.type === "goToIsland") sum -= 0.5 * ctx.state.balance.salary;
    else if (e.type === "cityBoom") sum += e.multiplier * cityStatsOf(ctx.state, ctx.me.id).gross;
    else if (e.type === "smogFine") sum -= e.perUnit * zoneUnits(ctx.state, ctx.me.id, "industrial");
    else if (e.type === "festival") sum += e.perUnit * zoneUnits(ctx.state, ctx.me.id, "civic");
  }
  return sum / deck.length;
}

/** Rough money value of ending a move on tile `t` (immediate effects + opportunities). */
export function landingValue(ctx: Ctx, t: TileIndex, cash = ctx.me.cash): number {
  const { state, me } = ctx;
  const b = state.balance;
  const def = state.map.tiles[t];
  if (!def) return 0;
  switch (def.kind) {
    case "start": {
      // Salary itself is added by the caller when passing/landing on start.
      const upgrade = b.startLandingFreeUpgrade ? freeUpgradeValue(ctx) : 0;
      return b.startLandingBonus + upgrade;
    }
    case "fortune":
      return fortuneEV(ctx);
    case "tax":
      return -shortfallAware(ctx, taxFor(state, me.id), cash);
    case "island":
      return -0.5 * b.salary;
    case "jetport":
      return 0.1 * b.salary;
    case "gala":
      return Object.entries(state.properties).some(
        ([t, p]) => p.owner === me.id && state.map.tiles[Number(t)]?.kind === "city",
      )
        ? 0.2 * b.salary
        : 0;
    case "city":
    case "resort": {
      const owner = ownerOf(state, t);
      if (owner === null) {
        if (cash - def.price < 0.5 * ctx.reserve) return 0;
        const d = acquisitionDelta(state, me.id, t);
        return 0.25 * def.price + (d.selfGain + d.blockGain) * ctx.unit;
      }
      if (owner === me.id) {
        const prop = state.properties[t]!;
        if (def.kind !== "city" || prop.level >= b.landmarkLevel) return 0;
        const cost = buildCostOf(state, t, prop.level, prop.level + 1);
        return cash - cost >= ctx.reserve ? 0.15 * def.price : 0;
      }
      const toll = tollAt(state, t);
      let v = -shortfallAware(ctx, toll, cash);
      if (takeoverable(state, t)) {
        const price = takeoverPriceOf(state, t);
        if (cash - toll >= price) {
          const d = acquisitionDelta(state, me.id, t);
          if (d.wins || d.completesSet) v += 0.5 * (d.selfGain + d.blockGain) * ctx.unit;
        }
      }
      return v;
    }
  }
}

/** Money value of a free one-level upgrade on the bot's best city below the tower. */
function freeUpgradeValue(ctx: Ctx): number {
  const { state, me } = ctx;
  const cap = state.balance.landmarkLevel - 1;
  let best = 0;
  for (const [k, prop] of Object.entries(state.properties)) {
    const t = Number(k);
    if (prop.owner !== me.id || prop.level >= cap || state.map.tiles[t]?.kind !== "city") continue;
    best = Math.max(best, buildCostOf(state, t, prop.level, prop.level + 1));
  }
  return best;
}

/** A payment, plus the extra pain of liquidating if it exceeds cash. */
function shortfallAware(ctx: Ctx, due: number, cash: number): number {
  return due + shortfallPenalty(ctx, due, cash, liquidationValue(ctx.state, ctx.me.id));
}

/** Value (landing value + salary) of moving each total 2..12 from `from` (index = total). */
export function stepValues(ctx: Ctx, from: TileIndex, cash = ctx.me.cash): number[] {
  const n = ctx.state.map.tiles.length;
  const pay = salaryFor(ctx.state, ctx.me.id);
  const out = Array.from({ length: 13 }, () => 0);
  for (let s = 2; s <= 12; s++) {
    const salary = from + s >= n ? pay : 0;
    out[s] = landingValue(ctx, (from + s) % n, cash + salary) + salary;
  }
  return out;
}

const dot = (dist: number[], values: number[]): number =>
  dist.reduce((sum, p, s) => (p === 0 ? sum : sum + p * (values[s] ?? 0)), 0);

/** Expected landing value of one roll from `from` with the given distribution. */
export function rollEV(ctx: Ctx, from: TileIndex, dist: number[], cash = ctx.me.cash): number {
  return dot(dist, stepValues(ctx, from, cash));
}

// ───────────────────────────── Phase handlers ─────────────────────────────

function decideRoll(ctx: Ctx, legal: Action[]): Action | undefined {
  const { state, me, level, rng } = ctx;
  const rolls = legal.filter(ofType("roll"));
  const bail = legal.find(ofType("payBail"));
  const b = state.balance;

  if (bail && me.cash >= b.bail) {
    const after = me.cash - b.bail;
    const pay =
      level === "easy"
        ? after >= ctx.reserve && rng() < 0.5
        : level === "normal"
          ? after >= 1.5 * ctx.reserve && state.round <= b.turnLimit * 0.6
          : // Paying bail turns a 1/6 chance of moving into a certain move.
            after >= ctx.reserve &&
            (5 / 6) * rollEV(ctx, me.position, diceDistribution(), after) > b.bail;
    if (pay) return bail;
  }

  if (rolls.length <= 1) return rolls[0] ?? bail;
  return decideLuck(ctx, rolls) ?? rolls.find((r) => !r.bias) ?? rolls[0];
}

/**
 * Whether (and how) to spend a luck charge. A charge is scarce, so the bot only spends it when the
 * best bias beats the plain roll by more than the charge is worth keeping:
 * - easy:   spends at random now and then (no planning).
 * - normal: spends only on big swings — dodging a ruinous toll zone or reaching a winning tile.
 * - hard:   same EV comparison, but the charge's keep-value shrinks as the game runs out of rounds
 *           relative to the charges left, so it uses them all before the end.
 * Never spent on the island (escaping only works with doubles, which no bias targets).
 */
function decideLuck(ctx: Ctx, rolls: ActionOf<"roll">[]): ActionOf<"roll"> | undefined {
  const { state, me, level, rng } = ctx;
  const biased = rolls.filter((r) => r.bias);
  if (biased.length === 0 || me.islandTurns > 0) return undefined;
  if (level === "easy") return rng() < 0.08 ? pickRandom(biased, rng) : undefined;
  const strength = state.balance.rollBiasStrength;
  const values = stepValues(ctx, me.position);
  const plainEV = dot(diceDistribution(), values);
  let best: ActionOf<"roll"> | undefined;
  let bestEV = Number.NEGATIVE_INFINITY;
  for (const r of biased) {
    const ev = dot(diceDistribution(r.bias, strength), values);
    if (ev > bestEV) {
      best = r;
      bestEV = ev;
    }
  }
  const gain = bestEV - plainEV;
  return best && gain > luckKeepValue(ctx) ? best : undefined;
}

/** Money value of keeping one luck charge for later (see decideLuck). */
export function luckKeepValue(ctx: Ctx): number {
  const { state, me, level } = ctx;
  const start = state.balance.startingCash;
  if (level === "normal") return LUCK_NORMAL_THRESHOLD * start;
  const roundsLeft = Math.max(0, state.balance.turnLimit - state.round);
  const charges = Math.max(1, me.luckCharges);
  const pressure = Math.min(1, roundsLeft / (LUCK_HARD_ROUNDS_PER_CHARGE * charges));
  return Math.max(0.01 * start, LUCK_HARD_THRESHOLD * start * pressure);
}

/** Tuned with the sim (docs/RULES.md "Phase 2 balance report"). */
const LUCK_NORMAL_THRESHOLD = 0.2;
const LUCK_HARD_THRESHOLD = 0.08;
const LUCK_HARD_ROUNDS_PER_CHARGE = 6;

/** City mode: the level is chosen zone-agnostically, then the zone among that level's builds. */
function decideBuild(ctx: Ctx, phase: PhaseOf<"awaitBuild">, legal: Action[]): Action | undefined {
  // City mode: rezone first (the phase stays open), then build with the remaining cash.
  const rezones = legal.filter(ofType("rezone"));
  if (rezones.length > 0) {
    const pick = chooseRezone(ctx.state, rezones, ctx.level, ctx.reserve);
    if (pick) return pick;
    legal = legal.filter((a) => a.type !== "rezone");
  }
  const builds = legal.filter(ofType("build"));
  if (!builds.some((b) => b.zone)) return decideBuildLevel(ctx, phase, legal);
  const seen = new Set<number>();
  let reps = builds.filter((b) => (seen.has(b.level) ? false : (seen.add(b.level), true)));
  // Hard: each level is represented by the zone it would pick, so the city lookahead is exact.
  if (ctx.level === "hard")
    reps = reps.map(
      (r) =>
        chooseZoneBuild(ctx.state, phase.tile, builds.filter((b) => b.level === r.level), "hard", ctx.rng) ?? r,
    );
  const rest = legal.filter((a) => a.type !== "build");
  const pick = decideBuildLevel(ctx, phase, [...reps, ...rest]);
  if (!pick || pick.type !== "build") return pick;
  if (ctx.level === "hard") return pick;
  const sameLevel = builds.filter((b) => b.level === pick.level);
  return chooseZoneBuild(ctx.state, phase.tile, sameLevel, ctx.level, ctx.rng) ?? pick;
}

function decideBuildLevel(
  ctx: Ctx,
  phase: PhaseOf<"awaitBuild">,
  legal: Action[],
): Action | undefined {
  const { state, me, level, rng } = ctx;
  const tile = phase.tile;
  const skip = legal.find(ofType("skip"));
  const prop = state.properties[tile];
  const from = prop && prop.owner === me.id ? prop.level : -1;
  const options = legal
    .filter(ofType("build"))
    .map((a) => ({ a, cost: buildCostOf(state, tile, from, a.level) }))
    .filter((o) => o.cost <= me.cash)
    .sort((x, y) => x.a.level - y.a.level);
  if (options.length === 0) return skip;

  if (level === "easy") {
    const safe = options.filter((o) => me.cash - o.cost >= ctx.reserve).map((o) => o.a);
    return pickRandom<Action>(skip ? [...safe, skip] : safe, rng) ?? skip;
  }

  const delta = from < 0 ? acquisitionDelta(state, me.id, tile) : null;
  if (delta?.wins) return options[0]!.a;

  if (level === "normal") {
    const strategic = delta
      ? delta.completesSet || delta.selfGain + delta.blockGain >= 60
      : setShare(state, me.id, tile) >= 0.5;
    const eff = ctx.reserve * (strategic ? 0.6 : 1);
    const affordable = options.filter((o) => me.cash - o.cost >= eff);
    return affordable[affordable.length - 1]?.a ?? skip;
  }

  // hard: money-denominated score per option.
  const def = state.map.tiles[tile];
  const visits = expectedVisits(ctx);
  const tollOwnedNow = from >= 0 ? tollAt(state, tile) : 0;
  const tollAfter = (lvl: number): number => {
    if (def?.kind === "resort") {
      const mults = state.balance.resortTollMultipliers;
      const count = resortsOwnedBy(state, me.id) + 1;
      const m = mults[Math.min(count, mults.length) - 1] ?? 0;
      // every resort I own charges the new rate
      return Math.round(priceOf(state.map, tile) * m * count) - resortIncomeNow(ctx);
    }
    return cityTollAtLevel(state, tile, lvl) - tollOwnedNow;
  };
  const strategicMoney = delta ? (delta.selfGain + delta.blockGain) * ctx.unit : 0;
  const before = state.balance.city ? cityStatsOf(state, me.id) : null;
  // City mode: the per-turn city income (and metropolis progress) the build adds over the horizon.
  const cityGain = (a: Action): number => {
    if (!before) return 0;
    const res = applyAction(state, a);
    if (!res.ok) return 0;
    return cityValue(ctx, before, cityStatsOf(res.state, me.id));
  };
  // Future tolls rise with late escalation; value the income at the average upcoming rate.
  const late = futureTollFactor(state, 10) / Math.max(1e-9, futureTollFactor(state, 1));
  const pos = me.position;
  const skipScore = -nextRollRisk(ctx, pos, me.cash) - reservePenalty(ctx, me.cash);
  const score = (o: (typeof options)[number]): number => {
    const after = me.cash - o.cost;
    return (
      strategicMoney +
      cityGain(o.a) +
      tollAfter(o.a.level) * late * visits * 0.5 -
      nextRollRisk(ctx, pos, after, o.cost) -
      reservePenalty(ctx, after)
    );
  };
  const best = argMax(options, score);
  if (!best) return skip;
  return score(best) >= skipScore || !skip ? best.a : skip;
}

/** Turns of city income left for the bot (rounds to the limit, capped). */
function cityHorizon(ctx: Ctx): number {
  return Math.max(1, Math.min(CITY_HORIZON_CAP, ctx.state.balance.turnLimit - ctx.state.round + 1));
}
const CITY_HORIZON_CAP = 15;

/** Money value of moving the bot's city from `before` to `after` (net income over the horizon, metropolis progress). */
function cityValue(ctx: Ctx, before: CityStats, after: CityStats): number {
  const city = ctx.state.balance.city;
  if (!city) return 0;
  let v = (after.net - before.net) * cityHorizon(ctx);
  const mp = city.metropolisPopulation ?? 0;
  if (mp) {
    const start = ctx.state.balance.startingCash;
    if (after.population >= mp) v += 10 * start;
    else v += ((after.population - before.population) / mp) * start * (0.5 + 2 * (after.population / mp));
  }
  return v;
}

function resortIncomeNow(ctx: Ctx): number {
  const { state, me } = ctx;
  return boardInfo(state.map)
    .resorts.filter((t) => ownerOf(state, t) === me.id)
    .reduce((sum, t) => sum + tollAt(state, t), 0);
}

function decideTakeover(
  ctx: Ctx,
  phase: PhaseOf<"awaitTakeover">,
  legal: Action[],
): Action | undefined {
  const { state, me, level, rng } = ctx;
  const take = legal.find(ofType("takeover"));
  const skip = legal.find(ofType("skip"));
  if (!take || me.cash < phase.price) return skip ?? take;
  const after = me.cash - phase.price;

  if (level === "easy") return after >= ctx.reserve && rng() < 0.3 ? take : (skip ?? take);

  const d = acquisitionDelta(state, me.id, phase.tile);
  if (d.wins) return take;

  if (state.balance.city) {
    const pers = personalityOf(state, me.id);
    const prop = state.properties[phase.tile];
    const mp = state.balance.city.metropolisPopulation ?? 0;
    // Block a rival racing for metropolis by grabbing their residential parcels.
    if (mp && prop?.zone === "residential" && rivalMetropolisPressure(state, me.id) >= 0.6)
      if (after >= 0.5 * ctx.reserve) return take;
    // Sharks buy rival parcels whenever it leaves a safe cushion.
    if (pers === "shark" && after >= 1.2 * ctx.reserve) return take;
  }

  if (level === "normal") {
    if ((d.completesSet || d.blockGain >= 50) && after >= 0.5 * ctx.reserve) return take;
    const rich = Math.max(2 * ctx.reserve, 0.5 * state.balance.startingCash);
    if (after >= rich && setShare(state, me.id, phase.tile) >= 0.5) return take;
    return skip ?? take;
  }

  // hard
  const value =
    state.properties[phase.tile]?.value ?? phase.price / state.balance.takeoverMultiplier;
  const toll = tollAt(state, phase.tile);
  const visits = expectedVisits(ctx);
  const rivals = Math.max(1, alivePlayers(state).length - 1);
  // City mode: income we gain plus income (and metropolis progress) the rival loses.
  let cityDelta = 0;
  const prop = state.properties[phase.tile];
  if (state.balance.city && prop) {
    const res = applyAction(state, take);
    if (res.ok) {
      cityDelta += cityValue(ctx, cityStatsOf(state, me.id), cityStatsOf(res.state, me.id));
      cityDelta += 0.5 * cityValue(ctx, cityStatsOf(res.state, prop.owner), cityStatsOf(state, prop.owner));
    }
  }
  const takeScore =
    cityDelta +
    (d.selfGain + d.blockGain) * ctx.unit +
    toll * (visits + visits / rivals) * 0.25 -
    (phase.price - value) * 2 - // cash handed to a rival counts against us twice
    nextRollRisk(ctx, phase.tile, after, value) -
    reservePenalty(ctx, after);
  const skipScore = -nextRollRisk(ctx, phase.tile, me.cash) - reservePenalty(ctx, me.cash);
  return takeScore > skipScore ? take : (skip ?? take);
}

function decideJet(ctx: Ctx, legal: Action[]): Action | undefined {
  const { state, me, level, rng } = ctx;
  const jets = legal.filter(ofType("jet"));
  if (jets.length === 0) return legal[0];
  const pay = salaryFor(state, me.id);
  const salaryAt = (t: TileIndex): number => (t < me.position ? pay : 0);

  if (level === "easy") {
    const safe = jets.filter((j) => tollFor(state, j.tile, me.id) <= 0.5 * me.cash);
    return pickRandom(safe.length > 0 ? safe : jets, rng);
  }
  const base = diceDistribution();
  return argMax(jets, (j) => {
    const cash = me.cash + salaryAt(j.tile);
    let v = landingValue(ctx, j.tile, cash) + salaryAt(j.tile);
    if (level === "hard")
      v += 0.5 * rollEV(ctx, j.tile, base, cash) - 0.5 * nextRollRisk(ctx, j.tile, cash);
    return v;
  });
}

function decideGala(ctx: Ctx, legal: Action[]): Action | undefined {
  const { state, me, level, rng } = ctx;
  const galas = legal.filter(ofType("gala"));
  if (galas.length === 0) return legal.find(ofType("skip")) ?? legal[0];
  if (level === "easy") return pickRandom(galas, rng);
  const baseToll = (t: TileIndex): number =>
    cityTollAtLevel({ ...state, galaTile: null }, t, state.properties[t]?.level ?? 0);
  if (level === "normal") return argMax(galas, (g) => baseToll(g.tile));
  // hard: weight by the chance rivals land there on their next roll.
  const n = state.map.tiles.length;
  const dist = diceDistribution();
  const hitChance = (t: TileIndex): number =>
    alivePlayers(state)
      .filter((p) => p.id !== me.id && p.islandTurns === 0)
      .reduce((sum, p) => sum + (dist[(t - p.position + n) % n] ?? 0), 0);
  return argMax(galas, (g) => baseToll(g.tile) * (0.25 + hitChance(g.tile)));
}

function decideLiquidation(
  ctx: Ctx,
  phase: PhaseOf<"awaitLiquidation">,
  legal: Action[],
): Action | undefined {
  const { state, me, level, rng } = ctx;
  const sells = legal.filter(ofType("sell"));
  const bankrupt = legal.find(ofType("declareBankruptcy"));
  if (sells.length === 0) return bankrupt ?? legal[0];
  if (level === "easy") return pickRandom(sells, rng);

  const r = state.balance.sellBackRatio;
  const visits = expectedVisits(ctx);
  const proceeds = (t: TileIndex): number => Math.round(r * (state.properties[t]?.value ?? 0));
  const keepScore = (t: TileIndex): number => {
    const value = state.properties[t]?.value ?? 0;
    const base = value + lossOnRelease(state, me.id, t) * ctx.unit;
    return level === "hard" ? base + tollAt(state, t) * visits * 0.25 : base;
  };
  const ranked = [...sells].sort((a, b) => keepScore(a.tile) - keepScore(b.tile));
  if (level === "normal") return ranked[0];

  // hard: if one sale covers the debt and hurts less than the greedy sequence, sell just that.
  const short = phase.amount - me.cash;
  let greedyCost = 0;
  let raised = 0;
  for (const s of ranked) {
    if (raised >= short) break;
    raised += proceeds(s.tile);
    greedyCost += keepScore(s.tile);
  }
  const single = ranked.find((s) => proceeds(s.tile) >= short);
  if (single && keepScore(single.tile) <= greedyCost) return single;
  return ranked[0];
}

/** Choose an action for the current phase; may return undefined if nothing sensible was found. */
export function decide(ctx: Ctx, legal: Action[]): Action | undefined {
  const phase = ctx.state.phase;
  switch (phase.type) {
    case "awaitRoll":
      return decideRoll(ctx, legal);
    case "awaitBuild":
      return decideBuild(ctx, phase, legal);
    case "awaitTakeover":
      return decideTakeover(ctx, phase, legal);
    case "awaitJetTarget":
      return decideJet(ctx, legal);
    case "awaitGalaTarget":
      return decideGala(ctx, legal);
    case "awaitLiquidation":
      return decideLiquidation(ctx, phase, legal);
    case "gameOver":
      return undefined;
  }
}
