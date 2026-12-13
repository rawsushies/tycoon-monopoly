/** Human-readable report for a batch. */
import type { BatchStats } from "./stats";

function table(headers: string[], rows: (string | number)[][]): string {
  const cells = [headers, ...rows.map((r) => r.map(String))];
  const widths = headers.map((_, c) => Math.max(...cells.map((r) => (r[c] ?? "").length)));
  const line = (r: string[]): string =>
    r.map((v, c) => (c === 0 ? v.padEnd(widths[c]!) : v.padStart(widths[c]!))).join("  ");
  return [
    line(cells[0]!),
    widths.map((w) => "-".repeat(w)).join("  "),
    ...cells.slice(1).map(line),
  ].join("\n");
}

const money = (n: number): string => `${(n / 1_000_000).toFixed(2)}M`;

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
        ["actions per game (avg)", stats.avgSteps],
        ["winner net worth (avg)", money(stats.avgWinnerNetWorth)],
        ["games hitting maxSteps", stats.maxStepsHit],
      ],
    ),
  );
  out.push("");
  out.push(
    table(
      ["win reason", "% games"],
      Object.entries(stats.winReasons).map(([r, p]) => [r, `${p}%`]),
    ),
  );
  out.push("");
  const fair = stats.players ? (100 / stats.players).toFixed(1) : "0";
  out.push(
    table(
      ["seat", "wins", `win % (fair ${fair}%)`],
      stats.seats.map((s) => [`#${s.seat + 1}`, s.wins, `${s.winPct}%`]),
    ),
  );
  if (stats.levels.length > 1) {
    out.push("");
    out.push(
      table(
        ["level", "seat-games", "wins", `win % (fair ${fair}%)`],
        stats.levels.map((l) => [l.level, l.seats, l.wins, `${l.winPct}%`]),
      ),
    );
  }
  return out.join("\n");
}
