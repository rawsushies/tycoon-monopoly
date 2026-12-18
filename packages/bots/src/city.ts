/**
 * City Tycoon bot logic: personalities and zone choice.
 *
 * Zone choice simulates every legal zoned build with the engine (`applyAction` on an immutable
 * state) and compares the resulting city (`cityStatsOf`) against the current one. If the engine's
 * city helpers are missing, a plain heuristic is used so the bots never throw.
 */
import * as engine from "@dd/engine";
import type {
  Action,
  CityConfig,
  CityStats,
  GameState,
  PerkId,
  PlayerId,
  TileIndex,
  Zone,
} from "@dd/engine";
import { boardInfo, ownerOf, priceOf } from "./analysis";

export const ZONES: readonly Zone[] = ["residential", "commercial", "industrial", "civic"];

export type Personality = "mayor" | "merchant" | "industrialist" | "shark";
export const PERSONALITIES: readonly Personality[] = [
  "mayor",
  "merchant",
  "industrialist",
  "shark",
];

/** Zone preference per personality, roughly -1..1. */
const ZONE_BIAS: Record<Personality, Record<Zone, number>> = {
  mayor: { residential: 0.7, commercial: 0.3, industrial: -0.6, civic: 0.8 },
  merchant: { residential: 0.4, commercial: 1, industrial: -0.2, civic: 0.1 },
  industrialist: { residential: 0.1, commercial: 0.4, industrial: 1, civic: -0.3 },
  shark: { residential: 0.4, commercial: 0.5, industrial: 0.3, civic: 0 },
};

/**
 * Deterministic personality by seat (position in `state.players`), rotated by the game seed so
 * that no seat is tied to one personality across games (seat fairness is measured per seat).
 */
export function personalityOf(state: GameState, playerId: PlayerId): Personality {
  const seat = Math.max(
    0,
    state.players.findIndex((p) => p.id === playerId),
  );
  return personalityForSeat(state.seed, seat);
}

/** Personality of `seat` in a game with `seed` (the same rotation as `personalityOf`). */
export function personalityForSeat(seed: number, seat: number): Personality {
  const offset = Math.abs(Math.trunc(seed)) % PERSONALITIES.length;
  return PERSONALITIES[(seat + offset) % PERSONALITIES.length]!;
}

/** Mayor perk each personality takes (matches its zone preference). */
export const PERSONALITY_PERK: Record<Personality, PerkId> = {
  mayor: "patron",
  merchant: "shopkeeper",
  industrialist: "baron",
  shark: "planner",
};

/** The perk a bot in `seat` takes at setup in a game with `seed` (deterministic). */
export function botPerkFor(seed: number, seat: number): PerkId {
  return PERSONALITY_PERK[personalityForSeat(seed, seat)];
}

export function cityOf(state: GameState): CityConfig | undefined {
  return state.balance.city;
}

/** Engine city stats. */
export function cityStats(state: GameState, id: PlayerId): CityStats {
  return engine.cityStatsOf(state, id);
}

/** Zones of the owner's other parcels in the tile's district, and how many of its parcels are free. */
function districtPlan(state: GameState, me: PlayerId, tile: TileIndex) {
  const def = state.map.tiles[tile];
  const mine: Partial<Record<Zone, number>> = {};
  let free = 0;
  let rivals = 0;
  let size = 0;
  if (def?.kind === "city") {
    for (const t of boardInfo(state.map).groups.get(def.group) ?? []) {
      size++;
      if (t === tile) continue;
      const o = ownerOf(state, t);
      if (o === null) free++;
      else if (o === me) {
        const z = state.properties[t]?.zone;
        if (z) mine[z] = (mine[z] ?? 0) + 1;
      } else rivals++;
    }
  }
  return { mine, free, rivals, size };
}

/** Money-scale score of one candidate zoned build (higher is better). */
export function scoreZoneBuild(
  state: GameState,
  action: Extract<Action, { type: "build" }>,
  tile: TileIndex,
): number {
  const city = state.balance.city;
  const zone = action.zone;
  if (!city || !zone) return 0;
  const me = action.playerId;
  const start = state.balance.startingCash;
  const pers = personalityOf(state, me);
  const horizon = Math.max(4, Math.min(14, state.balance.turnLimit - state.round + 1));
  const rivals = Math.max(1, state.players.filter((p) => !p.bankrupt).length - 1);

  let score = ZONE_BIAS[pers][zone] * start * 0.06;

  const before = cityStats(state, me);
  const res = engine.applyAction(state, action);
  if (res.ok) {
    const after = cityStats(res.state, me);
    score += (after.net - before.net) * horizon;
    // Happiness below the base slows residential income; reward recovering, punish sliding.
    const hDelta = after.happiness - before.happiness;
    score += hDelta * (after.happiness < city.baseHappiness ? 0.004 : 0.002) * start;
    if (city.metropolisPopulation) {
      const mp = city.metropolisPopulation;
      const progress = after.population / mp;
      const w = pers === "mayor" ? 2 : 0.5;
      score += ((after.population - before.population) / mp) * start * w * (1 + 3 * progress);
    }
    if (after.districts.length > before.districts.length) score += 0.1 * start;
  } else {
    score += ZONE_BIAS[pers][zone] * start * 0.01;
  }

  // Toll potential: visitors pay the zone's multiplier.
  score +=
    priceOf(state.map, tile) *
    city.zones[zone].tollMultiplier *
    0.04 *
    rivals *
    (pers === "shark" || pers === "merchant" ? 1.4 : 1);

  // District coherence: matching zones feed the hub bonus, mixed ones forfeit it.
  const plan = districtPlan(state, me, tile);
  if (plan.rivals === 0 && plan.size > 1) {
    const same = plan.mine[zone] ?? 0;
    const other = Object.entries(plan.mine).reduce((s, [z, n]) => (z === zone ? s : s + n), 0);
    score += (same * 0.05 - other * 0.04) * start * (1 + plan.free * 0.2);
  }
  // Civic services: a civic parcel lifts the income of the parcels we may still add to the district.
  if (zone === "civic" && city.civicDistrictBonus && plan.rivals === 0) {
    score += plan.free * priceOf(state.map, tile) * 0.04 * 2 * city.civicDistrictBonus * horizon * 0.5;
  }
  return score;
}

/**
 * Pick the zone for a `build` at `level` among the legal zoned builds.
 * easy: weighted-random by personality; normal: personality-biased best; hard: full lookahead.
 */
export function chooseZoneBuild(
  state: GameState,
  tile: TileIndex,
  candidates: Extract<Action, { type: "build" }>[],
  level: "easy" | "normal" | "hard",
  rng: () => number,
): Extract<Action, { type: "build" }> | undefined {
  if (candidates.length === 0) return undefined;
  const me = candidates[0]!.playerId;
  const pers = personalityOf(state, me);
  if (level === "easy") {
    const w = candidates.map((c) =>
      Math.max(0.1, 1 + (ZONE_BIAS[pers][c.zone ?? "residential"] ?? 0)),
    );
    let r = rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < candidates.length; i++) {
      r -= w[i]!;
      if (r <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }
  let best: (typeof candidates)[number] | undefined;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const c of candidates) {
    const s =
      scoreZoneBuild(state, c, tile) +
      (level === "normal" ? rng() * 0.01 * state.balance.startingCash : 0);
    if (s > bestScore) {
      best = c;
      bestScore = s;
    }
  }
  return best;
}

/** Highest population among rivals, as a share of the metropolis target (0 when the win is off). */
export function rivalMetropolisPressure(state: GameState, me: PlayerId): number {
  const mp = state.balance.city?.metropolisPopulation;
  if (!mp) return 0;
  let best = 0;
  for (const p of state.players) {
    if (p.bankrupt || p.id === me) continue;
    best = Math.max(best, cityStats(state, p.id).population / mp);
  }
  return best;
}

/**
 * Whether to rezone the parcel of the current awaitBuild, and to which zone. Simulates each legal
 * rezone with the engine and compares the city over the remaining horizon (net income, metropolis
 * progress, hub completion) with the cost. Easy never rezones; hard uses the full remaining game.
 * Returns undefined to keep the zone.
 */
export function chooseRezone(
  state: GameState,
  candidates: Extract<Action, { type: "rezone" }>[],
  level: "easy" | "normal" | "hard",
  reserve: number,
): Extract<Action, { type: "rezone" }> | undefined {
  const city = state.balance.city;
  if (!city || level === "easy" || candidates.length === 0 || state.phase.type !== "awaitBuild")
    return undefined;
  const me = candidates[0]!.playerId;
  const cash = state.players.find((p) => p.id === me)?.cash ?? 0;
  const left = Math.max(0, state.balance.turnLimit - state.round + 1);
  const horizon = level === "hard" ? left : Math.min(10, left);
  if (horizon < 3) return undefined;
  const start = state.balance.startingCash;
  const before = cityStats(state, me);
  const mp = city.metropolisPopulation ?? 0;
  let best: Extract<Action, { type: "rezone" }> | undefined;
  let bestGain = 0;
  for (const c of candidates) {
    const res = engine.applyAction(state, c);
    if (!res.ok) continue;
    const ev = res.events.find((e) => e.type === "rezoned");
    const cost = ev && ev.type === "rezoned" ? ev.cost : 0;
    if (cash - cost < reserve) continue;
    const after = cityStats(res.state, me);
    let gain = (after.net - before.net) * horizon - cost;
    if (mp) {
      const progress = after.population / mp;
      gain += ((after.population - before.population) / mp) * start * 0.5 * (1 + 3 * progress);
      if (after.population >= mp) gain += 10 * start;
    }
    // Margin: only clear wins (the build decision after it is made on the remaining cash).
    if (gain > Math.max(bestGain, cost * (level === "hard" ? 0.5 : 1))) {
      best = c;
      bestGain = gain;
    }
  }
  return best;
}
