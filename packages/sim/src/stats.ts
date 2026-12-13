/** Pure aggregation of match results into balance statistics (no engine needed). */
import type { BotLevel, PlayerId, WinReason } from "@dd/engine";

export type MatchEndReason = WinReason | "maxSteps";

export interface MatchResult {
  seed: number;
  winner: { seat: number; playerId: PlayerId; level: BotLevel } | null;
  reason: MatchEndReason;
  /** Round counter when the game ended. */
  rounds: number;
  /** Actions applied. */
  steps: number;
  /** Net worth per seat at the end (0 for bankrupt players). */
  finalNetWorths: number[];
  /** Bot level per seat. */
  levels: BotLevel[];
}

export interface SeatStat {
  seat: number;
  wins: number;
  /** Share of all games won from this seat, in %. */
  winPct: number;
}

export interface LevelStat {
  level: BotLevel;
  /** Seat-games played at this level. */
  seats: number;
  wins: number;
  /** wins / seats, in %. A fair share is 100 / players. */
  winPct: number;
}

export interface BatchStats {
  games: number;
  players: number;
  rounds: { avg: number; median: number; min: number; max: number };
  avgSteps: number;
  /** Win reason → % of games. */
  winReasons: Partial<Record<MatchEndReason, number>>;
  seats: SeatStat[];
  /** Only meaningful when levels are mixed; always listed for every level that played. */
  levels: LevelStat[];
  /** Games that hit maxSteps without a winner (should be 0). */
  maxStepsHit: number;
  avgWinnerNetWorth: number;
}

const pct = (n: number, d: number): number => (d === 0 ? 0 : Math.round((1000 * n) / d) / 10);
const round1 = (x: number): number => Math.round(x * 10) / 10;

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function aggregate(results: MatchResult[]): BatchStats {
  const games = results.length;
  const players = Math.max(0, ...results.map((r) => r.levels.length));
  const rounds = results.map((r) => r.rounds);

  const reasonCounts = new Map<MatchEndReason, number>();
  for (const r of results) reasonCounts.set(r.reason, (reasonCounts.get(r.reason) ?? 0) + 1);
  const winReasons: Partial<Record<MatchEndReason, number>> = {};
  for (const [reason, count] of [...reasonCounts].sort((a, b) => b[1] - a[1]))
    winReasons[reason] = pct(count, games);

  const seatWins = Array.from({ length: players }, () => 0);
  const levelSeats = new Map<BotLevel, number>();
  const levelWins = new Map<BotLevel, number>();
  let winnerWorth = 0;
  let winners = 0;
  for (const r of results) {
    for (const level of r.levels) levelSeats.set(level, (levelSeats.get(level) ?? 0) + 1);
    if (!r.winner) continue;
    seatWins[r.winner.seat] = (seatWins[r.winner.seat] ?? 0) + 1;
    levelWins.set(r.winner.level, (levelWins.get(r.winner.level) ?? 0) + 1);
    winnerWorth += r.finalNetWorths[r.winner.seat] ?? 0;
    winners++;
  }

  const order: BotLevel[] = ["easy", "normal", "hard"];
  return {
    games,
    players,
    rounds: {
      avg: games ? round1(rounds.reduce((a, b) => a + b, 0) / games) : 0,
      median: median(rounds),
      min: games ? Math.min(...rounds) : 0,
      max: games ? Math.max(...rounds) : 0,
    },
    avgSteps: games ? round1(results.reduce((a, r) => a + r.steps, 0) / games) : 0,
    winReasons,
    seats: seatWins.map((wins, seat) => ({ seat, wins, winPct: pct(wins, games) })),
    levels: order
      .filter((l) => levelSeats.has(l))
      .map((level) => {
        const seats = levelSeats.get(level) ?? 0;
        const wins = levelWins.get(level) ?? 0;
        return { level, seats, wins, winPct: pct(wins, seats) };
      }),
    maxStepsHit: results.filter((r) => r.reason === "maxSteps").length,
    avgWinnerNetWorth: winners ? Math.round(winnerWorth / winners) : 0,
  };
}
