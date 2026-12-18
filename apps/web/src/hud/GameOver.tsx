import { useEffect, useState } from "react";
import { dailyHistory, dailyLabel, loadDailyLog, recordDaily } from "../game/daily";
import type { GameState } from "@dd/engine";
import { Avatar } from "../components/Avatar";
import { cityStatsOf, metropolisTarget } from "../game/city";
import { netWorth } from "../game/engineAdapter";
import { formatMoney } from "../game/format";
import { winReasonText, winReasonTitle } from "../game/labels";
import { selectIdle, useGameStore } from "../game/store";
import { useQuality } from "../three/quality";
import { useHudStore } from "./hudStore";
import { NetWorthChart } from "./NetWorthChart";
import { personalityFor } from "./lib/quips";
import { landmarksOwned, totalLandmarks } from "./lib/stats";

const CONFETTI = ["#ff5f8f", "#ffcc3d", "#3fa9ff", "#34c98a", "#a76bff", "#ff9d5c"];
const PIECES = 56;

/** Pure-CSS confetti: deterministic spread so it never jitters between renders. */
function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: PIECES }, (_, i) => (
        <i
          key={i}
          className={i % 3 === 0 ? "is-round" : i % 3 === 1 ? "is-strip" : ""}
          style={{
            left: `${(i * 37 + (i % 5) * 7) % 100}%`,
            background: CONFETTI[i % CONFETTI.length],
            animationDelay: `${(i % 11) * 0.23}s`,
            animationDuration: `${2.8 + (i % 5) * 0.45}s`,
            ["--sway" as string]: `${((i % 7) - 3) * 14}px`,
          }}
        />
      ))}
    </div>
  );
}

const SKYLINE_HOLD_MS = 2600;
const recorded = new Set<string>();

/** Daily City result: today's finish plus a local best per day. Client-only (localStorage). */
function DailyResult({ game, daily, rank, worth }: { game: GameState; daily: number; rank: number; worth: number }) {
  const pop = cityStatsOf(game, "p0")?.population ?? 0;
  const [log] = useState(() => {
    const key = `${daily}:${game.seed}:${game.round}`;
    if (recorded.has(key)) return loadDailyLog();
    recorded.add(key);
    return recordDaily(daily, { rank, worth, pop });
  });
  const best = log[String(daily)];
  const rows = dailyHistory(log);
  return (
    <section className="daily-result" data-testid="daily-result" aria-label="Daily City result">
      <h3>Daily City {dailyLabel(daily)}</h3>
      <p>
        Today: place {rank} · {formatMoney(worth)} · {pop} residents
        {best && best.plays > 1 ? ` · best place ${best.rank}, ${formatMoney(best.worth)}, ${best.pop} residents` : ""}
      </p>
      <h4>Your daily history</h4>
      <ul>
        {rows.map((r) => (
          <li key={r.seed}>
            {dailyLabel(r.seed)}: place {r.best.rank} · {formatMoney(r.best.worth)} · {r.best.pop} residents
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GameOver() {
  const game = useGameStore((s) => s.game);
  const idle = useGameStore(selectIdle);
  const setup = useGameStore((s) => s.setup);
  const startMatch = useGameStore((s) => s.startMatch);
  const startDaily = useGameStore((s) => s.startDaily);
  const daily = useGameStore((s) => s.daily);
  const goTo = useGameStore((s) => s.goTo);
  const stats = useHudStore((s) => s.stats);
  const history = useGameStore((s) => s.history);
  // Metropolis win: hold the results a moment so the skyline light show (3D) can be seen.
  const tier = useQuality((s) => s.tier);
  const calm = useGameStore((s) => s.reducedMotion || s.speed === "skip");
  const showKey = game?.winner?.reason === "metropolis" && idle ? `${game.seed}:${game.round}:${game.winner.playerId}` : null;
  const [released, setReleased] = useState<string | null>(null);
  const hold = showKey !== null && released !== showKey && tier > 0 && !calm;
  useEffect(() => {
    if (!hold) return;
    const t = setTimeout(() => setReleased(showKey), SKYLINE_HOLD_MS);
    return () => clearTimeout(t);
  }, [hold, showKey]);
  if (!game?.winner || !idle || hold) return null;
  const winner = game.players.find((p) => p.id === game.winner?.playerId);
  const ranking = game.players
    .map((p) => ({ player: p, worth: p.bankrupt ? 0 : netWorth(game, p.id) }))
    .sort((a, b) => {
      // The winner is always on top even when a monopoly beat a richer rival.
      if (a.player.id === winner?.id) return -1;
      if (b.player.id === winner?.id) return 1;
      return b.worth - a.worth;
    });
  const humanWon = winner && !winner.isBot;
  const bots = game.players.filter((p) => p.isBot);
  const nameOf = (id: string) => game.players.find((p) => p.id === id)?.name ?? "Someone";
  const toll = stats.biggestToll;
  const podiumOrder = [ranking[1], ranking[0], ranking[2]];
  const heights = { 0: "podium__step--1", 1: "podium__step--2", 2: "podium__step--3" } as const;
  const places = [2, 1, 3];
  const bigCity =
    game.players
      .filter((p) => !p.bankrupt)
      .map((p) => ({ name: p.isBot ? p.name : "You", population: cityStatsOf(game, p.id)?.population ?? -1 }))
      .sort((a, b) => b.population - a.population)
      .find((c) => c.population >= 0) ?? null;

  return (
    <div className="overlay overlay--win" data-testid="game-over">
      <Confetti />
      <section className="card gameover-card" role="dialog" aria-labelledby="gameover-title">
        <p className="gameover-card__kicker">{humanWon ? "Victory" : "Game over"}</p>
        <h2 id="gameover-title" className="gameover-card__title">
          {humanWon ? "You win!" : `${winner?.name ?? "Someone"} wins!`}
        </h2>
        <p className="gameover-card__reason">
          <strong>{winReasonTitle(game.winner.reason)}</strong> —{" "}
          {game.winner.reason === "metropolis" && winner
            ? `reached ${cityStatsOf(game, winner.id)?.population ?? metropolisTarget(game) ?? 0} residents!`
            : winReasonText(game.winner.reason)}
        </p>

        <ol className="podium" aria-label="Final standings">
          {podiumOrder.map((entry, col) => {
            if (!entry) return <li key={col} className="podium__slot" aria-hidden="true" />;
            const { player, worth } = entry;
            const place = places[col] ?? 3;
            const isWinner = player.id === winner?.id;
            const botIndex = bots.findIndex((b) => b.id === player.id);
            const mood = player.bankrupt ? "sad" : isWinner ? "cheer" : place === 2 ? "happy" : "worried";
            return (
              <li key={player.id} className={`podium__slot${isWinner ? " is-winner" : ""}`} style={{ ["--pc" as string]: player.color, ["--i" as string]: String(col) }}>
                <div className="podium__who">
                  {isWinner && <span className="crown" aria-hidden="true" />}
                  <Avatar color={player.color} size={isWinner ? 72 : 52} mood={mood} trait={player.isBot ? personalityFor(player.name, botIndex).id : undefined} />
                  <span className="podium__name">{player.name}</span>
                  <span className="podium__worth">{player.bankrupt ? "Bust" : formatMoney(worth)}</span>
                </div>
                <div className={`podium__step ${heights[col as 0 | 1 | 2]}`}>
                  <span>{place}</span>
                </div>
              </li>
            );
          })}
        </ol>
        {ranking[3] && (
          <p className="podium__fourth">
            4th: {ranking[3].player.name} · {ranking[3].player.bankrupt ? "Bust" : formatMoney(ranking[3].worth)}
          </p>
        )}

        <dl className="stats" data-testid="match-stats">
          <div>
            <dt>Rounds</dt>
            <dd>{Math.min(game.round, game.balance.turnLimit)}</dd>
          </div>
          {bigCity ? (
            <div>
              <dt>Biggest city</dt>
              <dd>{bigCity.population}</dd>
              <small className="stats__note">residents · {bigCity.name}</small>
            </div>
          ) : (
            <div>
              <dt>Landmarks</dt>
              <dd>{totalLandmarks(game)}</dd>
              {winner && (
                <small className="stats__note">
                  {winner.isBot ? winner.name : "You"} own{winner.isBot ? "s" : ""} {landmarksOwned(game, winner.id)}
                </small>
              )}
            </div>
          )}
          <div>
            <dt>Biggest toll</dt>
            <dd>{toll ? formatMoney(toll.amount) : "—"}</dd>
            {toll && (
              <small className="stats__note">
                {nameOf(toll.from)} → {nameOf(toll.to)}
              </small>
            )}
          </div>
        </dl>

        <NetWorthChart game={game} history={history} />

        {daily !== null && (
          <DailyResult
            game={game}
            daily={daily}
            rank={Math.max(1, ranking.findIndex((r) => !r.player.isBot) + 1)}
            worth={ranking.find((r) => !r.player.isBot)?.worth ?? 0}
          />
        )}

        <div className="gameover-card__actions">
          <button type="button" className="btn btn--ghost" onClick={() => goTo("setup")}>
            Change setup
          </button>
          <button type="button" className="btn btn--gold" onClick={() => (daily !== null ? startDaily() : startMatch(setup))} data-testid="play-again" autoFocus>
            Play again
          </button>
        </div>
      </section>
    </div>
  );
}
