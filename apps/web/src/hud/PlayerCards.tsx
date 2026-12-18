import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CityStats, GameState, PlayerState } from "@dd/engine";
import { MoodIcon, PopIcon } from "../components/ZoneIcon";
import { cityStatsOf } from "../game/city";
import { Avatar } from "../components/Avatar";
import { AnimatedMoney } from "../components/AnimatedNumber";
import { Clover } from "../components/Clover";
import { netWorth, perkInfo } from "../game/engineAdapter";
import { formatDelta, formatMoney } from "../game/format";
import { useGameStore } from "../game/store";
import type { BoardView } from "../game/view";
import { useHudStore } from "./hudStore";
import { personalityFor } from "./lib/quips";
import { rankPlayers, worthFraction } from "./lib/rank";

interface Floater {
  id: number;
  delta: number;
}
let floaterId = 0;

/** Floating "+300K" / "-1.2M" chips whenever the shown cash changes (stack up to three). */
function useCashFloaters(cash: number): Floater[] {
  const prev = useRef(cash);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  // One timer per floater, cleared only on unmount: a new cash change must not keep the old chip alive.
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const live = timers.current;
    return () => live.forEach(clearTimeout);
  }, []);
  useEffect(() => {
    const delta = cash - prev.current;
    prev.current = cash;
    if (delta === 0) return;
    const floater = { id: ++floaterId, delta };
    setFloaters((f) => [...f.slice(-2), floater]);
    const t = setTimeout(() => {
      timers.current.delete(t);
      setFloaters((f) => f.filter((x) => x.id !== floater.id));
    }, 1600);
    timers.current.add(t);
  }, [cash]);
  return floaters;
}

/** Remembers which clover slot was just spent so it can play its goodbye animation. */
function useSpentSlot(charges: number): number | null {
  const prev = useRef(charges);
  const [spent, setSpent] = useState<number | null>(null);
  useEffect(() => {
    if (charges < prev.current) {
      setSpent(charges);
      const t = setTimeout(() => setSpent(null), 1100);
      prev.current = charges;
      return () => clearTimeout(t);
    }
    prev.current = charges;
  }, [charges]);
  return spent;
}

/** The view the board shows, as a GameState, so net worth stays in step with the animations. */
function shownState(game: GameState, view: BoardView): GameState {
  return {
    ...game,
    players: game.players.map((p) => ({ ...p, cash: view.cash[p.id] ?? p.cash, bankrupt: view.bankrupt[p.id] ?? p.bankrupt })),
    properties: view.properties,
  };
}

interface CardProps {
  player: PlayerState;
  botIndex: number;
  view: BoardView;
  game: GameState;
  isTurn: boolean;
  rank: number;
  worth: number;
  best: number;
  city: CityStats | null;
  registerEl: (id: string, el: HTMLLIElement | null) => void;
}

function PlayerCard({ player, botIndex, view, game, isTurn, rank, worth, best, city, registerEl }: CardProps) {
  const cash = view.cash[player.id] ?? player.cash;
  const floaters = useCashFloaters(cash);
  const bankrupt = view.bankrupt[player.id] ?? player.bankrupt;
  const napping = view.onIsland[player.id] ?? false;
  const owned = Object.values(view.properties).filter((p) => p.owner === player.id).length;
  const bubble = useHudStore((s) => s.bubbles[player.id]);
  const shownLuck = useHudStore((s) => s.luck[player.id]);
  const luck = shownLuck ?? player.luckCharges;
  const luckMax = Math.min(5, Math.max(game.balance.luckCharges ?? 0, luck));
  const spentSlot = useSpentSlot(luck);
  const personality = player.isBot ? personalityFor(player.name, botIndex) : null;
  const perk = perkInfo(player.perk);
  const mood = bankrupt ? "sad" : napping ? "sleepy" : (bubble?.mood ?? (isTurn ? "cheer" : "happy"));
  const classes = ["pcard", isTurn && "is-turn", bankrupt && "is-bankrupt", rank === 1 && !bankrupt && "is-leader"].filter(Boolean).join(" ");
  const fraction = bankrupt ? 0 : worthFraction(worth, best);
  return (
    <li
      ref={(el) => registerEl(player.id, el)}
      className={classes}
      style={{ ["--pc" as string]: player.color }}
      data-testid={`player-card-${player.id}`}
      aria-current={isTurn ? "true" : undefined}
    >
      <div className="pcard__face">
        <Avatar color={player.color} size={38} mood={mood} trait={personality?.id} />
        <span className={`rank rank--${rank}`} aria-label={`Rank ${rank}`}>
          {rank === 1 && <span className="rank__crown" aria-hidden="true" />}
          {rank}
        </span>
      </div>
      <div className="pcard__body">
        <div className="pcard__name">
          <span className="pcard__nametext">{player.name}</span>
          {player.isBot && (
            <span className="pcard__lvl" title={personality?.title}>
              {player.botLevel ?? "bot"}
            </span>
          )}
          {perk && (
            <span className="pcard__perk" title={`${perk.name}: ${perk.effect}`} aria-label={`Perk: ${perk.name}. ${perk.effect}`} data-testid={`perk-badge-${player.id}`}>
              {perk.icon}
            </span>
          )}
          {isTurn && <span className="pcard__turn">Turn</span>}
        </div>
        <AnimatedMoney value={cash} className="pcard__cash" />
        <div className={`pcard__worth${city ? " has-city" : ""}`}>
          Worth {formatMoney(worth)}<span className="pcard__lots"> · {owned} lots</span>
        </div>
        {city && !bankrupt && (
          <div
            className="pcard__city"
            data-testid={`city-line-${player.id}`}
            aria-label={`${city.population} residents, happiness ${Math.round(city.happiness)}, net ${formatDelta(city.net)} per turn`}
          >
            <span title="Residents">
              <PopIcon /> {city.population}
            </span>
            <span title="Happiness" className={city.happiness < (game.balance.city?.baseHappiness ?? 50) ? "is-low" : "is-ok"}>
              <MoodIcon happy={city.happiness >= (game.balance.city?.baseHappiness ?? 50)} /> {Math.round(city.happiness)}
            </span>
            <span title="Net city income per turn" className={city.net >= 0 ? "is-up" : "is-down"}>
              {formatDelta(city.net)}/t
            </span>
          </div>
        )}
        <div className="pcard__bar" role="img" aria-label={`Net worth ${formatMoney(worth)}`}>
          <i style={{ width: `${Math.round(fraction * 100)}%` }} />
        </div>
      </div>
      {luckMax > 0 && (
        <div className="pcard__luck" aria-label={`${luck} luck charge${luck === 1 ? "" : "s"}`} title="Luck charges">
          {Array.from({ length: luckMax }, (_, i) => (
            <Clover key={i} size={13} empty={i >= luck} className={i === spentSlot ? "clover is-spent" : i < luck ? "clover" : "clover is-empty"} />
          ))}
        </div>
      )}
      <div className="pcard__badges">
        {bankrupt && <span className="badge badge--bust">Bust</span>}
        {!bankrupt && napping && <span className="badge badge--nap">Zzz</span>}
      </div>
      {floaters.map((b, i) => (
        <span
          key={b.id}
          className={b.delta > 0 ? "cash-bubble is-up" : "cash-bubble is-down"}
          style={{ ["--stack" as string]: floaters.length - 1 - i }}
          aria-hidden="true"
        >
          {formatDelta(b.delta)}
        </span>
      ))}
      {bubble && (
        <div key={bubble.id} className="speech" role="status" data-testid={`speech-${player.id}`}>
          {bubble.text}
        </div>
      )}
    </li>
  );
}

export function PlayerCards() {
  const game = useGameStore((s) => s.game);
  const view = useGameStore((s) => s.view);
  const reduced = useGameStore((s) => s.reducedMotion);
  const els = useRef(new Map<string, HTMLLIElement>());
  const rects = useRef(new Map<string, { x: number; y: number }>());
  const flights = useRef(new Map<string, Animation>());
  const order = useRef<string[]>([]);

  const ranked = useMemo(() => {
    if (!game || !view) return null;
    const shown = shownState(game, view);
    const entries = game.players.map((p) => ({
      id: p.id,
      worth: shown.players.find((q) => q.id === p.id)?.bankrupt ? 0 : netWorth(shown, p.id),
      bankrupt: shown.players.find((q) => q.id === p.id)?.bankrupt ?? false,
    }));
    const ids = rankPlayers(entries, order.current);
    const city = new Map(game.players.map((p) => [p.id, cityStatsOf(shown, p.id)]));
    return { ids, city, worth: new Map(entries.map((e) => [e.id, e.worth])), best: Math.max(0, ...entries.map((e) => e.worth)) };
  }, [game, view]);
  if (ranked) order.current = ranked.ids;

  // FLIP: slide cards from their old slot to the new one when the ranking changes.
  // Positions come from offsetTop/offsetLeft (layout only, so the turn card's scale and in-flight
  // transforms never leak in) and any running slide is cancelled first, so fast reorders at Skip
  // speed can never stack translations and fling a card off-screen.
  useLayoutEffect(() => {
    for (const a of flights.current.values()) a.cancel();
    flights.current.clear();
    const next = new Map<string, { x: number; y: number }>();
    for (const [id, el] of els.current) next.set(id, { x: el.offsetLeft, y: el.offsetTop });
    if (!reduced && typeof Element !== "undefined" && "animate" in Element.prototype) {
      for (const [id, el] of els.current) {
        const a = rects.current.get(id);
        const b = next.get(id);
        if (!a || !b) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
        const anim = el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], { duration: 480, easing: "cubic-bezier(0.34, 1.3, 0.64, 1)" });
        flights.current.set(id, anim);
        anim.onfinish = () => {
          if (flights.current.get(id) === anim) flights.current.delete(id);
        };
      }
    }
    rects.current = next;
  });

  if (!game || !view || !ranked) return null;
  const bots = game.players.filter((p) => p.isBot);
  return (
    <ul className="pcards" aria-label="Players">
      {ranked.ids.map((id, i) => {
        const p = game.players.find((q) => q.id === id);
        if (!p) return null;
        return (
          <PlayerCard
            key={p.id}
            player={p}
            botIndex={bots.findIndex((b) => b.id === p.id)}
            view={view}
            game={game}
            isTurn={game.players[game.current]?.id === p.id && game.phase.type !== "gameOver"}
            rank={i + 1}
            worth={ranked.worth.get(p.id) ?? 0}
            best={ranked.best}
            city={ranked.city.get(p.id) ?? null}
            registerEl={(pid, el) => {
              if (el) els.current.set(pid, el);
              else els.current.delete(pid);
            }}
          />
        );
      })}
    </ul>
  );
}
