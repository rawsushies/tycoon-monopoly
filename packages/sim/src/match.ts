/** Headless bot-vs-bot matches on the real engine. */
import { botPerkFor, chooseAction, makeRng, personalityOf } from "@dd/bots";
import { defaultBalance, fortuneDeck as defaultDeck, sunnyMetro } from "@dd/content";
import type { BalanceConfig, BotLevel, FortuneCard, GameState, MapDef, PlayerSetup, Zone } from "@dd/engine";
import { applyAction, createGame, getLegalActions, netWorth } from "@dd/engine";
import type { MatchResult } from "./stats";

export interface MatchOptions {
  seed: number;
  players: number;
  /** Level per seat; shorter lists are cycled. Defaults to all "normal". */
  levels?: BotLevel[];
  map?: MapDef;
  balance?: BalanceConfig;
  fortuneDeck?: FortuneCard[];
  /** Safety valve against non-terminating games. */
  maxSteps?: number;
  /** Exploit search: this seat always zones `zone` (and never rezones); otherwise a normal bot of its level. */
  forceZone?: { seat: number; zone: Zone };
  /** City mode: bots take no mayor perk (default: each takes its personality's perk, as in the web client). */
  noPerks?: boolean;
}

/** Rounds per stage for `incomeByStage` (early 1–9, mid 10–18, late 19+). */
export const INCOME_STAGE_ROUNDS = 9;

export const DEFAULT_MAX_STEPS = 20_000;
const COLORS = ["#ff6b6b", "#4dabf7", "#51cf66", "#fcc419"];

export function seatLevels(players: number, levels: BotLevel[] = []): BotLevel[] {
  const src = levels.length > 0 ? levels : (["normal"] as BotLevel[]);
  return Array.from({ length: players }, (_, i) => src[i % src.length]!);
}

/** Seat with the highest net worth among live players (ties → lowest seat). */
export function leaderSeat(state: GameState): number {
  let best = -1;
  let bestWorth = Number.NEGATIVE_INFINITY;
  state.players.forEach((p, seat) => {
    if (p.bankrupt) return;
    const w = netWorth(state, p.id);
    if (w > bestWorth) {
      best = seat;
      bestWorth = w;
    }
  });
  return best;
}

export function runMatch(opts: MatchOptions): MatchResult {
  const levels = seatLevels(opts.players, opts.levels);
  const maxSteps = opts.maxSteps ?? DEFAULT_MAX_STEPS;
  const players: PlayerSetup[] = levels.map((level, i) => ({
    id: `p${i}`,
    name: `Bot ${i + 1} (${level})`,
    color: COLORS[i % COLORS.length]!,
    isBot: true,
    botLevel: level,
    ...(opts.noPerks ? {} : { perk: botPerkFor(opts.seed, i) }),
  }));
  let state = createGame({
    seed: opts.seed,
    map: opts.map ?? sunnyMetro,
    balance: opts.balance ?? defaultBalance,
    fortuneDeck: opts.fortuneDeck ?? defaultDeck,
    players,
  });
  // Bots get their own stream so their randomness never perturbs the engine's dice.
  const rng = makeRng((opts.seed * 2654435761) ^ 0x5bd1e995);

  let steps = 0;
  // createGame emits no turnStarted for the very first turn.
  let turns = 1;
  let landmarks = 0;
  let takeovers = 0;
  let luckUsed = 0;
  let incomeNet = 0;
  let incomeTurns = 0;
  let rezones = 0;
  const stages = [0, 1, 2].map(() => ({ net: 0, turns: 0 }));
  const forced = opts.forceZone;
  const leaders: number[] = [];
  while (!state.winner && steps < maxSteps) {
    const legal = getLegalActions(state);
    if (legal.length === 0)
      throw new Error(
        `sim: no legal actions (seed ${opts.seed}, step ${steps}, phase ${state.phase.type})`,
      );
    const level = levels[state.current] ?? "normal";
    const isForced = forced !== undefined && forced.seat === state.current;
    const options = isForced ? legal.filter((a) => a.type !== "rezone") : legal;
    let action = chooseAction(state, options, { level, rng });
    if (isForced && action.type === "build" && action.zone) action = { ...action, zone: forced.zone };
    const res = applyAction(state, action);
    if (!res.ok) {
      throw new Error(
        `sim: illegal bot action ${JSON.stringify(action)} (seed ${opts.seed}, step ${steps}): ${res.error}`,
      );
    }
    const prevRound = state.round;
    state = res.state;
    steps++;
    for (const e of res.events) {
      if (e.type === "turnStarted") turns++;
      else if (e.type === "built" && e.level === state.balance.landmarkLevel) landmarks++;
      else if (e.type === "takenOver") takeovers++;
      else if (e.type === "luckUsed") luckUsed++;
      else if (e.type === "rezoned") rezones++;
      else if (e.type === "cityIncome") {
        incomeNet += e.net;
        incomeTurns++;
        const st = stages[Math.min(2, Math.floor((state.round - 1) / INCOME_STAGE_ROUNDS))]!;
        st.net += e.net;
        st.turns++;
      }
    }
    // Leader at the end of each completed round (the turn-limit round is covered by the winner).
    if (state.round > prevRound) leaders.push(leaderSeat(state));
  }

  const winnerSeat = state.winner
    ? state.players.findIndex((p) => p.id === state.winner!.playerId)
    : -1;
  return {
    seed: opts.seed,
    winner: state.winner
      ? { seat: winnerSeat, playerId: state.winner.playerId, level: levels[winnerSeat]! }
      : null,
    reason: state.winner ? state.winner.reason : "maxSteps",
    rounds: state.round,
    steps,
    turns,
    landmarks,
    takeovers,
    luckUsed,
    leaders,
    finalNetWorths: state.players.map((p) => (p.bankrupt ? 0 : netWorth(state, p.id))),
    levels,
    ...(forced ? { forcedSeat: forced.seat } : {}),
    ...(state.balance.city ? { city: { ...cityOutcome(state, incomeNet, incomeTurns), incomeByStage: stages, rezones } } : {}),
  };
}

/** Final population per seat and zone mix, computed from the state and `balance.city`. */
function cityOutcome(state: GameState, incomeNet: number, incomeTurns: number): NonNullable<MatchResult["city"]> {
  const cfg = state.balance.city!;
  const zones: Record<Zone, number> = { residential: 0, commercial: 0, industrial: 0, civic: 0 };
  const population = state.players.map(() => 0);
  for (const p of Object.values(state.properties)) {
    const seat = state.players.findIndex((pl) => pl.id === p.owner);
    if (seat < 0 || state.players[seat]!.bankrupt || !p.zone) continue;
    zones[p.zone]++;
    population[seat]! += (p.level + 1) * cfg.zones[p.zone].population;
  }
  const personalities = state.players.map((p) => personalityOf(state, p.id));
  return { population, zones, incomeNet, incomeTurns, personalities };
}
