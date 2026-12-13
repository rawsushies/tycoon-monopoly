/** Headless bot-vs-bot matches on the real engine. */
import { chooseAction, makeRng } from "@dd/bots";
import { defaultBalance, fortuneDeck as defaultDeck, sunnyMetro } from "@dd/content";
import type { BalanceConfig, BotLevel, FortuneCard, MapDef, PlayerSetup } from "@dd/engine";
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
}

export const DEFAULT_MAX_STEPS = 20_000;
const COLORS = ["#ff6b6b", "#4dabf7", "#51cf66", "#fcc419"];

export function seatLevels(players: number, levels: BotLevel[] = []): BotLevel[] {
  const src = levels.length > 0 ? levels : (["normal"] as BotLevel[]);
  return Array.from({ length: players }, (_, i) => src[i % src.length]!);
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
  while (!state.winner && steps < maxSteps) {
    const legal = getLegalActions(state);
    if (legal.length === 0)
      throw new Error(
        `sim: no legal actions (seed ${opts.seed}, step ${steps}, phase ${state.phase.type})`,
      );
    const level = levels[state.current] ?? "normal";
    const action = chooseAction(state, legal, { level, rng });
    const res = applyAction(state, action);
    if (!res.ok) {
      throw new Error(
        `sim: illegal bot action ${JSON.stringify(action)} (seed ${opts.seed}, step ${steps}): ${res.error}`,
      );
    }
    state = res.state;
    steps++;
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
    finalNetWorths: state.players.map((p) => (p.bankrupt ? 0 : netWorth(state, p.id))),
    levels,
  };
}
