/** Pure aggregation of match results into balance statistics (no engine needed). */
import type { BotLevel, PlayerId, WinReason, Zone } from "@dd/engine";

export type MatchEndReason = WinReason | "maxSteps";

export interface MatchResult {
  seed: number;
  winner: { seat: number; playerId: PlayerId; level: BotLevel } | null;
  reason: MatchEndReason;
  /** Round counter when the game ended. */
  rounds: number;
  /** Actions applied. */
  steps: number;
  /** Turns played (every `turnStarted`, plus the first turn). */
  turns: number;
  /** Landmarks built (level-4 `built` events). */
  landmarks: number;
  /** Takeovers (`takenOver` events). */
  takeovers: number;
  /** Luck charges spent (`luckUsed` events). */
  luckUsed: number;
  /** Seat leading on net worth at the end of each completed round (index 0 = after round 1). */
  leaders: number[];
  /** Net worth per seat at the end (0 for bankrupt players). */
  finalNetWorths: number[];
  /** Bot level per seat. */
  levels: BotLevel[];
  /** Exploit search: seat forced to one zone (see MatchOptions.forceZone). */
  forcedSeat?: number;
  /** City mode only: */
  city?: {
    /** Final population per seat (0 for bankrupt players). */
    population: number[];
    /** Parcels per zone owned by live players at the end. */
    zones: Record<Zone, number>;
    /** Sum of `cityIncome.net` and number of settlements (for avg income per turn). */
    incomeNet: number;
    incomeTurns: number;
    /** Bot personality per seat (optional). */
    personalities?: string[];
    /** Net income and settlements in the early / mid / late stage (rounds 1–9, 10–18, 19+). */
    incomeByStage?: { net: number; turns: number }[];
    /** `rezoned` events. */
    rezones?: number;
  };
}

/** A proportion in % with its 95% confidence half-width in percentage points. */
export interface Rate {
  pct: number;
  /** 95% CI half-width (normal approximation), in pp. */
  ci: number;
  /** Sample size behind the rate. */
  n: number;
}

export interface SeatStat {
  seat: number;
  wins: number;
  /** Share of all games won from this seat, in %. */
  winPct: number;
  /** 95% CI half-width of winPct, in pp. */
  ci: number;
}

export interface LevelStat {
  level: BotLevel;
  /** Seat-games played at this level. */
  seats: number;
  wins: number;
  /** wins / seats, in %. A fair share is 100 / players. */
  winPct: number;
  ci: number;
}

export interface Distribution {
  avg: number;
  median: number;
  p90: number;
  min: number;
  max: number;
}

/** Rounds after which "does the leader go on to win?" is reported. */
export const LEADER_CHECKPOINTS = [5, 10, 15, 20] as const;

export interface BatchStats {
  games: number;
  players: number;
  rounds: { avg: number; median: number; min: number; max: number };
  turns: Distribution;
  avgSteps: number;
  /** Win reason → % of games (most common first). */
  winReasons: Partial<Record<MatchEndReason, number>>;
  /** Win reason → rate with 95% CI. */
  winReasonRates: Partial<Record<MatchEndReason, Rate>>;
  seats: SeatStat[];
  /** Highest minus lowest seat win %, in pp. */
  seatSpread: number;
  /** Only meaningful when levels are mixed; always listed for every level that played. */
  levels: LevelStat[];
  /** Games that hit maxSteps without a winner (should be 0). */
  maxStepsHit: number;
  avgWinnerNetWorth: number;
  landmarksPerGame: number;
  /** Share of games with at least one landmark. */
  landmarkGames: Rate;
  takeoversPerGame: number;
  luckPerGame: number;
  /** Changes of the net-worth leader across round ends (the winner counts as the final leader). */
  leadChanges: { avg: number; median: number };
  /** P(winner = leader after round k), over games that completed round k. */
  leaderWins: Record<number, Rate>;
  /** Turn-limit games: median (1st − 2nd) / 1st net worth, in %. */
  turnLimitMarginPct: number;
  /** Turn-limit games decided by less than 10% of the winner's net worth. */
  turnLimitClose: Rate;
  /** Exploit search: win rate of the forced-zone seat (only when matches had one). */
  forcedWins?: Rate;
  /** City mode only (absent for classic games). */
  city?: {
    /** Average winner / all-seat final population. */
    avgWinnerPopulation: number;
    avgPopulation: number;
    /** Zone → % of parcels held at the end. */
    zoneMix: Record<Zone, number>;
    /** Average net city income per player turn. */
    avgIncomePerTurn: number;
    /** Average net city income per player turn in the early / mid / late stage (rounds 1–9, 10–18, 19+). */
    incomeByStage: number[];
    rezonesPerGame: number;
    metropolis: Rate;
    /** Personality → win % of the games it played (fair = 100 / players). */
    personalityWins: Record<string, Rate>;
  };
}

const round1 = (x: number): number => Math.round(x * 10) / 10;
const pct = (n: number, d: number): number => (d === 0 ? 0 : Math.round((1000 * n) / d) / 10);

/** 95% CI half-width (pp) of a proportion of `hits` in `n`. */
export function ci95(hits: number, n: number): number {
  if (n === 0) return 0;
  const p = hits / n;
  return round1(196 * Math.sqrt((p * (1 - p)) / n));
}

export function rate(hits: number, n: number): Rate {
  return { pct: pct(hits, n), ci: ci95(hits, n), n };
}

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Nearest-rank percentile (q in 0..1). */
export function percentile(xs: number[], q: number): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))]!;
}

function distribution(xs: number[]): Distribution {
  if (xs.length === 0) return { avg: 0, median: 0, p90: 0, min: 0, max: 0 };
  return {
    avg: round1(xs.reduce((a, b) => a + b, 0) / xs.length),
    median: median(xs),
    p90: percentile(xs, 0.9),
    min: Math.min(...xs),
    max: Math.max(...xs),
  };
}

/** Lead changes in one game: changes along the round-end leaders, then to the winner. */
export function leadChangesOf(r: MatchResult): number {
  const seq = [...r.leaders, ...(r.winner ? [r.winner.seat] : [])].filter((s) => s >= 0);
  let changes = 0;
  for (let i = 1; i < seq.length; i++) if (seq[i] !== seq[i - 1]) changes++;
  return changes;
}

export function aggregate(results: MatchResult[]): BatchStats {
  const games = results.length;
  const players = Math.max(0, ...results.map((r) => r.levels.length));
  const rounds = results.map((r) => r.rounds);

  const reasonCounts = new Map<MatchEndReason, number>();
  for (const r of results) reasonCounts.set(r.reason, (reasonCounts.get(r.reason) ?? 0) + 1);
  const winReasons: Partial<Record<MatchEndReason, number>> = {};
  const winReasonRates: Partial<Record<MatchEndReason, Rate>> = {};
  for (const [reason, count] of [...reasonCounts].sort((a, b) => b[1] - a[1])) {
    winReasons[reason] = pct(count, games);
    winReasonRates[reason] = rate(count, games);
  }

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
  const seats = seatWins.map((wins, seat) => ({ seat, wins, winPct: pct(wins, games), ci: ci95(wins, games) }));
  const seatPcts = seats.map((s) => s.winPct);

  const leaderWins: Record<number, Rate> = {};
  for (const k of LEADER_CHECKPOINTS) {
    const eligible = results.filter((r) => r.winner && r.leaders.length >= k);
    const hits = eligible.filter((r) => r.leaders[k - 1] === r.winner!.seat).length;
    leaderWins[k] = rate(hits, eligible.length);
  }

  const margins: number[] = [];
  for (const r of results) {
    if (r.reason !== "turnLimit" || !r.winner) continue;
    const sorted = [...r.finalNetWorths].sort((a, b) => b - a);
    const first = sorted[0] ?? 0;
    margins.push(first > 0 ? (100 * (first - (sorted[1] ?? 0))) / first : 0);
  }

  const cityResults = results.filter((r) => r.city);
  let city: BatchStats["city"];
  if (cityResults.length > 0) {
    const zoneTotals: Record<Zone, number> = { residential: 0, commercial: 0, industrial: 0, civic: 0 };
    let parcels = 0;
    let popSum = 0;
    let popN = 0;
    let winPop = 0;
    let winN = 0;
    let net = 0;
    let turns = 0;
    const stageNet = [0, 0, 0];
    const stageTurns = [0, 0, 0];
    const persPlayed: Record<string, number> = {};
    const persWon: Record<string, number> = {};
    for (const r of cityResults) {
      const c = r.city!;
      for (const [seat, name] of (c.personalities ?? []).entries()) {
        persPlayed[name] = (persPlayed[name] ?? 0) + 1;
        if (r.winner?.seat === seat) persWon[name] = (persWon[name] ?? 0) + 1;
      }
      for (const z of Object.keys(zoneTotals) as Zone[]) {
        zoneTotals[z] += c.zones[z];
        parcels += c.zones[z];
      }
      for (const pop of c.population) {
        popSum += pop;
        popN++;
      }
      if (r.winner) {
        winPop += c.population[r.winner.seat] ?? 0;
        winN++;
      }
      net += c.incomeNet;
      turns += c.incomeTurns;
      (c.incomeByStage ?? []).forEach((st, i) => {
        stageNet[i]! += st.net;
        stageTurns[i]! += st.turns;
      });
    }
    const mix = {} as Record<Zone, number>;
    for (const z of Object.keys(zoneTotals) as Zone[]) mix[z] = pct(zoneTotals[z], parcels);
    city = {
      avgWinnerPopulation: winN ? Math.round(winPop / winN) : 0,
      avgPopulation: popN ? Math.round(popSum / popN) : 0,
      zoneMix: mix,
      avgIncomePerTurn: turns ? Math.round(net / turns) : 0,
      rezonesPerGame: round1(cityResults.reduce((a, r) => a + (r.city!.rezones ?? 0), 0) / cityResults.length),
      incomeByStage: stageNet.map((n, i) => (stageTurns[i] ? Math.round(n / stageTurns[i]!) : 0)),
      metropolis: rate(results.filter((r) => r.reason === "metropolis").length, games),
      personalityWins: Object.fromEntries(
        Object.keys(persPlayed).sort().map((k) => [k, rate(persWon[k] ?? 0, persPlayed[k]!)]),
      ),
    };
  }

  const lead = results.map(leadChangesOf);
  const order: BotLevel[] = ["easy", "normal", "hard"];
  const sum = (f: (r: MatchResult) => number): number => results.reduce((a, r) => a + f(r), 0);
  const perGame = (f: (r: MatchResult) => number): number => (games ? Math.round((100 * sum(f)) / games) / 100 : 0);
  return {
    games,
    players,
    rounds: {
      avg: games ? round1(rounds.reduce((a, b) => a + b, 0) / games) : 0,
      median: median(rounds),
      min: games ? Math.min(...rounds) : 0,
      max: games ? Math.max(...rounds) : 0,
    },
    turns: distribution(results.map((r) => r.turns)),
    avgSteps: games ? round1(sum((r) => r.steps) / games) : 0,
    winReasons,
    winReasonRates,
    seats,
    seatSpread: seatPcts.length ? round1(Math.max(...seatPcts) - Math.min(...seatPcts)) : 0,
    levels: order
      .filter((l) => levelSeats.has(l))
      .map((level) => {
        const seatGames = levelSeats.get(level) ?? 0;
        const wins = levelWins.get(level) ?? 0;
        return { level, seats: seatGames, wins, winPct: pct(wins, seatGames), ci: ci95(wins, seatGames) };
      }),
    maxStepsHit: results.filter((r) => r.reason === "maxSteps").length,
    avgWinnerNetWorth: winners ? Math.round(winnerWorth / winners) : 0,
    landmarksPerGame: perGame((r) => r.landmarks),
    landmarkGames: rate(results.filter((r) => r.landmarks > 0).length, games),
    takeoversPerGame: perGame((r) => r.takeovers),
    luckPerGame: perGame((r) => r.luckUsed),
    leadChanges: { avg: games ? round1(lead.reduce((a, b) => a + b, 0) / games) : 0, median: median(lead) },
    leaderWins,
    ...forcedWinsOf(results),
    turnLimitMarginPct: round1(median(margins)),
    turnLimitClose: rate(margins.filter((m) => m < 10).length, margins.length),
    ...(city ? { city } : {}),
  };
}

function forcedWinsOf(results: MatchResult[]): { forcedWins?: Rate } {
  const forced = results.filter((r) => r.forcedSeat !== undefined);
  if (forced.length === 0) return {};
  return { forcedWins: rate(forced.filter((r) => r.winner?.seat === r.forcedSeat).length, forced.length) };
}
