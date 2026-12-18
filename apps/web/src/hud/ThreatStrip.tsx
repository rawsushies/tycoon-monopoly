import { useState } from "react";
import { winReasonTitle } from "../game/labels";
import { useGameStore } from "../game/store";
import { useHudStore } from "./hudStore";
import { PHONE_QUERY, useMediaQuery } from "./lib/useMediaQuery";

/** Persistent chips for players who are one tile away from an instant win. */
export function ThreatStrip() {
  const threats = useHudStore((s) => s.threats);
  const game = useGameStore((s) => s.game);
  const inspect = useGameStore((s) => s.inspect);
  // Phones: the warnings fold into one small badge over the board corner; tap to read them.
  const phone = useMediaQuery(PHONE_QUERY);
  const [open, setOpen] = useState(false);
  if (!game || threats.length === 0) return null;
  const urgent = threats.some((t) => !game.players.find((p) => p.id === t.playerId)?.isBot) ? "is-mine" : "";
  if (phone && !open) {
    return (
      <div className="threats threats--badge" data-testid="threat-strip">
        <button type="button" className={`threat-badge ${urgent}`} onClick={() => setOpen(true)} aria-expanded={false} aria-label={`${threats.length} instant-win warning${threats.length > 1 ? "s" : ""}: show`} data-testid="threat-badge">
          <span className="threat__icon" aria-hidden="true">!</span>
          <span className="threat-badge__count">{threats.length}</span>
        </button>
      </div>
    );
  }
  return (
    <ul className={`threats${phone ? " threats--open" : ""}`} aria-label="Instant-win warnings" data-testid="threat-strip" onClick={phone ? () => setOpen(false) : undefined}>
      {threats.slice(0, 2).map((t) => {
        const player = game.players.find((p) => p.id === t.playerId);
        if (!player) return null;
        const tile = game.map.tiles[t.missingTile];
        return (
          <li key={t.key}>
            <button type="button" className="threat" style={{ ["--pc" as string]: player.color }} onClick={() => inspect(t.missingTile)}>
              <span className="threat__icon" aria-hidden="true">!</span>
              <span className="threat__text">
                <strong>{player.isBot ? player.name : "You"}</strong> {player.isBot ? "is" : "are"} one {t.noun} from {winReasonTitle(t.reason)}
                {tile ? <em> · {tile.name}</em> : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
