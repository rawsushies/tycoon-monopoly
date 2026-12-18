import { useMemo, useState } from "react";
import type { GameState } from "@dd/engine";
import { ZoneIcon } from "../components/ZoneIcon";
import { ZONE_INFO } from "../game/city";
import { formatMoney } from "../game/format";
import { useGameStore } from "../game/store";
import { upcomingTiles } from "./lib/upcoming";
import { PHONE_QUERY, useMediaQuery } from "./lib/useMediaQuery";

/** "What's coming" strip: the next six tiles from the current player, tappable to inspect. */
export function UpcomingStrip() {
  const game = useGameStore((s) => s.game);
  const view = useGameStore((s) => s.view);
  const inspect = useGameStore((s) => s.inspect);
  const actor = game?.players[game.current];
  const from = actor ? (view?.positions[actor.id] ?? actor.position) : 0;
  const shown = useMemo<GameState | null>(() => (game && view ? { ...game, properties: view.properties } : game), [game, view]);
  const tiles = useMemo(() => (shown && actor ? upcomingTiles(shown, from, actor.id, 6) : []), [shown, actor, from]);
  // Phones: folded away by default so the board gets the screen; a small pill opens it.
  const phone = useMediaQuery(PHONE_QUERY);
  const [open, setOpen] = useState(false);
  if (!game || !actor || game.phase.type === "gameOver" || tiles.length === 0) return null;
  if (phone && !open) {
    return (
      <button type="button" className="upnext-toggle" onClick={() => setOpen(true)} aria-expanded={false} data-testid="upcoming-toggle" style={{ ["--pc" as string]: actor.color }}>
        Next 6 tiles <span aria-hidden="true">▴</span>
      </button>
    );
  }
  return (
    <section className={`upnext${phone ? " upnext--sheet" : ""}`} aria-label={`Next tiles for ${actor.name}`} data-testid="upcoming-strip" style={{ ["--pc" as string]: actor.color }}>
      <p className="upnext__label">
        <span>Next up for {actor.isBot ? actor.name : "you"}</span>
        {phone ? (
          <button type="button" className="upnext__close" onClick={() => setOpen(false)} aria-label="Hide next tiles">
            ▾
          </button>
        ) : (
          <small>tap a tile to inspect</small>
        )}
      </p>
      <ol className="upnext__list">
        {tiles.map((t) => {
          const zone = shown?.properties[t.index]?.zone;
          return (
          <li key={t.index}>
            <button
              type="button"
              className={`upnext__tile upnext__tile--${t.relation}`}
              style={{ ["--accent" as string]: t.accent ?? "#d9cdf0", ["--owner" as string]: t.ownerColor ?? "transparent" }}
              onClick={() => inspect(t.index)}
              aria-label={`${t.steps} step${t.steps > 1 ? "s" : ""} ahead: ${t.name}${zone ? `, ${ZONE_INFO[zone].label}` : ""}${t.toll !== null ? `, toll ${formatMoney(t.toll)}` : ""}`}
            >
              <span className="upnext__steps">
                +{t.steps}
                {zone && <ZoneIcon zone={zone} size={11} />}
              </span>
              <span className="upnext__name">{t.name}</span>
              <span className="upnext__info">
                {t.ownerInitial && (
                  <i className="upnext__owner" aria-hidden="true">
                    {t.ownerInitial}
                  </i>
                )}
                {t.toll !== null ? formatMoney(t.toll) : t.price !== null ? formatMoney(t.price) : t.relation === "mine" ? "yours" : kindShort(t.kind)}
              </span>
            </button>
          </li>
          );
        })}
      </ol>
    </section>
  );
}

function kindShort(kind: GameState["map"]["tiles"][number]["kind"]): string {
  switch (kind) {
    case "start":
      return "payday";
    case "fortune":
      return "card";
    case "tax":
      return "tax";
    case "island":
      return "nap";
    case "jetport":
      return "jet";
    case "gala":
      return "gala";
    default:
      return "";
  }
}
