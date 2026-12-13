import { Avatar } from "../components/Avatar";
import { netWorth } from "../game/engineAdapter";
import { formatMoney } from "../game/format";
import { winReasonText, winReasonTitle } from "../game/labels";
import { selectIdle, useGameStore } from "../game/store";

const CONFETTI = ["#ff5f8f", "#ffcc3d", "#3fa9ff", "#34c98a", "#a76bff"];

export function GameOver() {
  const game = useGameStore((s) => s.game);
  const idle = useGameStore(selectIdle);
  const setup = useGameStore((s) => s.setup);
  const startMatch = useGameStore((s) => s.startMatch);
  const goTo = useGameStore((s) => s.goTo);
  if (!game?.winner || !idle) return null;
  const winner = game.players.find((p) => p.id === game.winner?.playerId);
  const ranking = game.players
    .map((p) => ({ player: p, worth: p.bankrupt ? 0 : netWorth(game, p.id) }))
    .sort((a, b) => b.worth - a.worth);
  const humanWon = winner && !winner.isBot;

  return (
    <div className="overlay" data-testid="game-over">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, background: CONFETTI[i % CONFETTI.length], animationDelay: `${(i % 7) * 0.25}s` }} />
        ))}
      </div>
      <section className="card gameover-card" role="dialog" aria-labelledby="gameover-title">
        <div className="gameover-card__avatar">
          {winner && <Avatar color={winner.color} size={84} />}
          <span className="crown" aria-hidden="true" />
        </div>
        <h2 id="gameover-title" className="gameover-card__title">
          {humanWon ? "You win!" : `${winner?.name ?? "Someone"} wins!`}
        </h2>
        <p className="gameover-card__reason">
          <strong>{winReasonTitle(game.winner.reason)}</strong> — {winReasonText(game.winner.reason)}
        </p>
        <ol className="ranking">
          {ranking.map(({ player, worth }, i) => (
            <li key={player.id} className={player.id === winner?.id ? "is-winner" : ""}>
              <span className="ranking__pos">{i + 1}</span>
              <Avatar color={player.color} size={28} sad={player.bankrupt} />
              <span className="ranking__name">{player.name}</span>
              <span className="ranking__worth">{player.bankrupt ? "Bust" : formatMoney(worth)}</span>
            </li>
          ))}
        </ol>
        <div className="gameover-card__actions">
          <button type="button" className="btn btn--ghost" onClick={() => goTo("setup")}>
            Change setup
          </button>
          <button type="button" className="btn btn--gold" onClick={() => startMatch(setup)} data-testid="play-again">
            Play again
          </button>
        </div>
      </section>
    </div>
  );
}
