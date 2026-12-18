import type { GameState } from "@dd/engine";
import { formatMoney } from "../game/format";
import type { HistoryPoint } from "../game/history";

const W = 320;
const H = 120;
const PAD = { l: 6, r: 44, t: 8, b: 16 };
/** Shape per seat so lines are never told apart by colour alone. */
const MARKERS = ["circle", "square", "triangle", "diamond"] as const;

function Marker({ kind, x, y, color }: { kind: (typeof MARKERS)[number]; x: number; y: number; color: string }) {
  const s = 3.2;
  const common = { fill: color, stroke: "#fff", strokeWidth: 1 };
  if (kind === "circle") return <circle cx={x} cy={y} r={s} {...common} />;
  if (kind === "square") return <rect x={x - s} y={y - s} width={s * 2} height={s * 2} {...common} />;
  if (kind === "triangle") return <polygon points={`${x},${y - s - 0.6} ${x + s + 0.4},${y + s} ${x - s - 0.4},${y + s}`} {...common} />;
  return <polygon points={`${x},${y - s - 0.8} ${x + s + 0.8},${y} ${x},${y + s + 0.8} ${x - s - 0.8},${y}`} {...common} />;
}

/** Compact "match story": net worth per player per round, plus the winner's population. */
export function NetWorthChart({ game, history }: { game: GameState; history: HistoryPoint[] }) {
  if (history.length < 2) return null;
  const players = game.players;
  const winnerId = game.winner?.playerId;
  const winner = players.find((p) => p.id === winnerId);
  const maxWorth = Math.max(1, ...history.flatMap((h) => players.map((p) => h.worth[p.id] ?? 0)));
  const pops = winner ? history.map((h) => h.pop[winner.id] ?? 0) : [];
  const maxPop = Math.max(0, ...pops);
  const n = history.length;
  const x = (i: number) => PAD.l + (i / (n - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number, max: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  const every = Math.max(1, Math.ceil(n / 8));
  const markerAt = (i: number) => i === n - 1 || i % every === 0;
  const name = (p: (typeof players)[number]) => (p.isBot ? p.name : "You");
  const last = history[n - 1]!;
  const leaderAt = (h: HistoryPoint) => players.reduce((a, b) => ((h.worth[b.id] ?? 0) > (h.worth[a.id] ?? 0) ? b : a));
  const lead = leaderAt(history[Math.floor((n - 1) / 2)]!);
  const summary =
    `Net worth over ${last.round} rounds. Halfway, ${name(lead)} led. Final: ` +
    players.map((p) => `${name(p)} ${p.bankrupt ? "bust" : formatMoney(last.worth[p.id] ?? 0)}`).join(", ") +
    (winner && maxPop > 0 ? `. ${name(winner)}'s city grew to ${pops[n - 1]} residents.` : ".");

  // End labels, nudged apart so they never overlap.
  const labels = players
    .map((p, i) => ({ p, i, y: y(last.worth[p.id] ?? 0, maxWorth) }))
    .sort((a, b) => a.y - b.y);
  for (let k = 1; k < labels.length; k++) labels[k]!.y = Math.max(labels[k]!.y, labels[k - 1]!.y + 10);

  return (
    <figure className="worth-chart" data-testid="worth-chart">
      <figcaption className="worth-chart__title">Match story</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} preserveAspectRatio="xMidYMid meet">
        <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} className="worth-chart__axis" />
        <text x={PAD.l} y={H - 4} className="worth-chart__tick">R{history[0]!.round}</text>
        <text x={W - PAD.r} y={H - 4} textAnchor="end" className="worth-chart__tick">R{last.round}</text>
        {winner && maxPop > 0 && (
          <polyline
            points={pops.map((v, i) => `${x(i)},${y(v, maxPop)}`).join(" ")}
            fill="none"
            stroke={winner.color}
            strokeOpacity={0.55}
            strokeWidth={1.5}
            strokeDasharray="3 3"
          />
        )}
        {players.map((p, i) => (
          <g key={p.id}>
            <polyline
              points={history.map((h, k) => `${x(k)},${y(h.worth[p.id] ?? 0, maxWorth)}`).join(" ")}
              fill="none"
              stroke={p.color}
              strokeWidth={p.id === winnerId ? 2.6 : 1.6}
              strokeLinejoin="round"
            />
            {history.map((h, k) =>
              markerAt(k) ? <Marker key={k} kind={MARKERS[i % MARKERS.length]!} x={x(k)} y={y(h.worth[p.id] ?? 0, maxWorth)} color={p.color} /> : null,
            )}
          </g>
        ))}
        {labels.map(({ p, i, y: ly }) => (
          <g key={p.id}>
            <Marker kind={MARKERS[i % MARKERS.length]!} x={W - PAD.r + 6} y={ly} color={p.color} />
            <text x={W - PAD.r + 12} y={ly + 3} className="worth-chart__label">
              {name(p).slice(0, 7)}
            </text>
          </g>
        ))}
      </svg>
      {winner && maxPop > 0 && (
        <p className="worth-chart__legend">
          <span className="worth-chart__dash" style={{ borderColor: winner.color }} aria-hidden="true" /> {name(winner)}&apos;s residents (peak {maxPop})
        </p>
      )}
      <details className="worth-chart__table">
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Round</th>
              {players.map((p) => (
                <th key={p.id} scope="col">
                  {name(p)}
                </th>
              ))}
              {winner && maxPop > 0 && <th scope="col">Residents</th>}
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.round}>
                <th scope="row">{h.round}</th>
                {players.map((p) => (
                  <td key={p.id}>{formatMoney(h.worth[p.id] ?? 0)}</td>
                ))}
                {winner && maxPop > 0 && <td>{h.pop[winner.id] ?? 0}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
