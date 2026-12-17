import { winReasonTitle } from "../game/labels";
import { useGameStore } from "../game/store";
import { useHudStore } from "./hudStore";

/** Persistent chips for players who are one tile away from an instant win. */
export function ThreatStrip() {
  const threats = useHudStore((s) => s.threats);
  const game = useGameStore((s) => s.game);
  const inspect = useGameStore((s) => s.inspect);
  if (!game || threats.length === 0) return null;
  return (
    <ul className="threats" aria-label="Monopoly warnings" data-testid="threat-strip">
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
