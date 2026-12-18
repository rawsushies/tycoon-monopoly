/** Human-readable reports for a batch, and a side-by-side comparison of several batches. */
import type { MatchEndReason } from "./stats";
import { LEADER_CHECKPOINTS, type BatchStats, type Rate } from "./stats";

function table(headers: string[], rows: (string | number)[][]): string {
  const cells = [headers, ...rows.map((r) => r.map(String))];
  const widths = headers.map((_, c) => Math.max(...cells.map((r) => (r[c] ?? "").length)));
  const line = (r: string[]): string =>
    r.map((v, c) => (c === 0 ? v.padEnd(widths[c]!) : v.padStart(widths[c]!))).join("  ");
  return [line(cells[0]!), widths.map((w) => "-".repeat(w)).join("  "), ...cells.slice(1).map(line)].join("\n");
}

const money = (n: number): string => `${(n / 1_000_000).toFixed(2)}M`;
/** "41.2% ±2.2" */
export const fmtRate = (r: Rate | undefined): string => (r ? `${r.pct}% ±${r.ci}` : "0%");

export const REASONS: MatchEndReason[] = [
  "bankruptcy",
  "turnLimit",
  "groupMonopoly",
  "lineMonopoly",
  "resortMonopoly",
  "metropolis",
  "maxSteps",
];

export function formatReport(
  stats: BatchStats,
  meta: { levels: string[]; seed: number; rotated: boolean; ms?: number },
): string {
  const out: string[] = [];
  out.push(
    `Dice Dynasty sim — ${stats.games} games, ${stats.players} players, levels [${meta.levels.join(", ")}]` +
      `${meta.rotated ? " (rotated per game)" : ""}, seeds ${meta.seed}..${meta.seed + stats.games - 1}` +
      (meta.ms !== undefined ? `, ${(meta.ms / 1000).toFixed(1)}s` : ""),
  );
  out.push("");
  out.push(
    table(
      ["metric", "value"],
      [
        ["rounds avg", stats.rounds.avg],
        ["rounds median", stats.rounds.median],
        ["rounds min / max", `${stats.rounds.min} / ${stats.rounds.max}`],
        ["turns median / p90", `${stats.turns.median} / ${stats.turns.p90}`],
        ["actions per game (avg)", stats.avgSteps],
        ["winner net worth (avg)", money(stats.avgWinnerNetWorth)],
        ["landmarks per game", stats.landmarksPerGame],
        ["games with a landmark", fmtRate(stats.landmarkGames)],
        ["takeovers per game", stats.takeoversPerGame],
        ["luck charges used per game", stats.luckPerGame],
        ["lead changes avg / median", `${stats.leadChanges.avg} / ${stats.leadChanges.median}`],
        ...LEADER_CHECKPOINTS.map((k) => [`leader after round ${k} wins`, fmtRate(stats.leaderWins[k])]),
        ["turn-limit margin (median)", `${stats.turnLimitMarginPct}%`],
        ["turn-limit games within 10%", fmtRate(stats.turnLimitClose)],
        ["games hitting maxSteps", stats.maxStepsHit],
      ],
    ),
  );
  out.push("");
  out.push(
    table(
      ["win reason", "% games (95% CI)"],
      Object.entries(stats.winReasonRates).map(([r, rt]) => [r, fmtRate(rt)]),
    ),
  );
  out.push("");
  const fair = stats.players ? (100 / stats.players).toFixed(1) : "0";
  out.push(
    table(
      ["seat", "wins", `win % (fair ${fair}%)`],
      stats.seats.map((s) => [`#${s.seat + 1}`, s.wins, `${s.winPct}% ±${s.ci}`]),
    ),
  );
  out.push(`seat spread: ${stats.seatSpread} pp`);
  if (stats.forcedWins) out.push("", `forced-zone seat wins: ${fmtRate(stats.forcedWins)}`);
  if (stats.city) {
    const c = stats.city;
    out.push("");
    out.push(
      table(
        ["city metric", "value"],
        [
          ["metropolis wins", fmtRate(c.metropolis)],
          ["final population avg (all seats)", c.avgPopulation],
          ["final population avg (winner)", c.avgWinnerPopulation],
          ["income per turn (avg net)", c.avgIncomePerTurn],
          ["rezones per game", c.rezonesPerGame],
          ["income per turn early/mid/late", (c.incomeByStage ?? []).join(" / ")],
          ...(Object.entries(c.zoneMix) as [string, number][]).map(([z, v]) => [`zone mix: ${z}`, `${v}%`]),
          ...Object.entries(c.personalityWins ?? {}).map(([k, v]) => [`personality wins: ${k}`, fmtRate(v)]),
        ],
      ),
    );
  }
  if (stats.levels.length > 1) {
    out.push("");
    out.push(
      table(
        ["level", "seat-games", "wins", `win % (fair ${fair}%)`],
        stats.levels.map((l) => [l.level, l.seats, l.wins, `${l.winPct}% ±${l.ci}`]),
      ),
    );
  }
  return out.join("\n");
}

/** One row per metric, one column per batch: easy to paste into docs and diff between runs. */
export function formatComparison(columns: { label: string; stats: BatchStats }[]): string {
  const row = (name: string, f: (s: BatchStats) => string | number): (string | number)[] => [
    name,
    ...columns.map((c) => f(c.stats)),
  ];
  const reasons = REASONS.filter((r) => columns.some((c) => c.stats.winReasonRates[r]));
  const levels = [...new Set(columns.flatMap((c) => (c.stats.levels.length > 1 ? c.stats.levels.map((l) => l.level) : [])))];
  const rows = [
    row("games", (s) => s.games),
    row("turns median / p90", (s) => `${s.turns.median} / ${s.turns.p90}`),
    row("rounds median", (s) => s.rounds.median),
    ...reasons.map((r) => row(r, (s) => fmtRate(s.winReasonRates[r]))),
    row("seat win %", (s) => s.seats.map((x) => x.winPct).join(" / ")),
    row("seat spread (pp)", (s) => s.seatSpread),
    ...levels.map((l) => row(`${l} win %`, (s) => {
      const st = s.levels.find((x) => x.level === l);
      return st ? `${st.winPct}% ±${st.ci}` : "-";
    })),
    row("landmarks / game", (s) => s.landmarksPerGame),
    row("games with landmark", (s) => fmtRate(s.landmarkGames)),
    row("takeovers / game", (s) => s.takeoversPerGame),
    row("luck used / game", (s) => s.luckPerGame),
    row("lead changes (avg)", (s) => s.leadChanges.avg),
    row("leader@10 wins", (s) => fmtRate(s.leaderWins[10])),
    row("turn-limit margin", (s) => `${s.turnLimitMarginPct}%`),
    row("maxSteps hit", (s) => s.maxStepsHit),
  ];
  return table(["metric", ...columns.map((c) => c.label)], rows);
}
