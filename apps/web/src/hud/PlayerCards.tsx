import { useEffect, useRef, useState } from "react";
import type { GameState, PlayerState } from "@dd/engine";
import { Avatar } from "../components/Avatar";
import { netWorth } from "../game/engineAdapter";
import { formatDelta, formatMoney } from "../game/format";
import { useGameStore } from "../game/store";
import type { BoardView } from "../game/view";

interface Bubble {
  id: number;
  delta: number;
}
let bubbleId = 0;

/** Floating "+300K" / "-1.2M" bubbles whenever the shown cash changes. */
function useCashBubbles(cash: number): Bubble[] {
  const prev = useRef(cash);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  useEffect(() => {
    const delta = cash - prev.current;
    prev.current = cash;
    if (delta === 0) return;
    const bubble = { id: ++bubbleId, delta };
    setBubbles((b) => [...b.slice(-2), bubble]);
    const t = setTimeout(() => setBubbles((b) => b.filter((x) => x.id !== bubble.id)), 1400);
    return () => clearTimeout(t);
  }, [cash]);
  return bubbles;
}

function PlayerCard({ player, view, game, isTurn }: { player: PlayerState; view: BoardView; game: GameState; isTurn: boolean }) {
  const cash = view.cash[player.id] ?? player.cash;
  const bubbles = useCashBubbles(cash);
  const bankrupt = view.bankrupt[player.id] ?? player.bankrupt;
  const napping = view.onIsland[player.id] ?? false;
  const owned = Object.values(view.properties).filter((p) => p.owner === player.id).length;
  const classes = ["pcard", isTurn && "is-turn", bankrupt && "is-bankrupt"].filter(Boolean).join(" ");
  return (
    <li
      className={classes}
      style={{ ["--pc" as string]: player.color }}
      data-testid={`player-card-${player.id}`}
      aria-current={isTurn ? "true" : undefined}
    >
      <Avatar color={player.color} size={36} sleepy={napping} sad={bankrupt} />
      <div className="pcard__body">
        <div className="pcard__name">
          {player.name}
          {player.isBot && <span className="pcard__lvl">{player.botLevel ?? "bot"}</span>}
        </div>
        <div className="pcard__cash" aria-label={`Cash ${formatMoney(cash)}`}>
          {formatMoney(cash)}
        </div>
        <div className="pcard__worth">
          Worth {formatMoney(netWorth(game, player.id))} · {owned} lots
        </div>
      </div>
      <div className="pcard__badges">
        {bankrupt && <span className="badge badge--bust">Bust</span>}
        {!bankrupt && napping && <span className="badge badge--nap">Zzz</span>}
      </div>
      {bubbles.map((b) => (
        <span key={b.id} className={b.delta > 0 ? "cash-bubble is-up" : "cash-bubble is-down"} aria-hidden="true">
          {formatDelta(b.delta)}
        </span>
      ))}
    </li>
  );
}

export function PlayerCards() {
  const game = useGameStore((s) => s.game);
  const view = useGameStore((s) => s.view);
  if (!game || !view) return null;
  return (
    <ul className="pcards" aria-label="Players">
      {game.players.map((p, i) => (
        <PlayerCard key={p.id} player={p} view={view} game={game} isTurn={i === game.current && game.phase.type !== "gameOver"} />
      ))}
    </ul>
  );
}
