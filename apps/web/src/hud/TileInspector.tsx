import { useEffect } from "react";
import { Avatar } from "../components/Avatar";
import { ZoneIcon } from "../components/ZoneIcon";
import { adjacencyNotes, isCityMode, parcelIncome, ZONE_INFO } from "../game/city";
import { takeoverPrice, tollFor } from "../game/engineAdapter";
import { formatMoney } from "../game/format";
import { levelName, tileBlurb, tileKindLabel } from "../game/labels";
import { useGameStore } from "../game/store";

export function TileInspector() {
  const game = useGameStore((s) => s.game);
  const index = useGameStore((s) => s.inspectTile);
  const inspect = useGameStore((s) => s.inspect);

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && inspect(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, inspect]);

  if (!game || index === null) return null;
  const def = game.map.tiles[index];
  if (!def) return null;
  const prop = game.properties[index];
  const owner = prop ? game.players.find((p) => p.id === prop.owner) : undefined;
  const group = def.kind === "city" ? game.map.groups.find((g) => g.id === def.group) : undefined;
  const isProperty = def.kind === "city" || def.kind === "resort";
  const takeover = takeoverPrice(game, index);
  const accent = group?.color ?? "#b78cff";
  const city = def.kind === "city" && isCityMode(game);
  const zone = prop?.zone;
  const income = city && prop ? parcelIncome(game, index) : null;
  const notes = city ? adjacencyNotes(game, index) : [];

  return (
    <aside className="card inspector" role="dialog" aria-label={`${def.name} details`} data-testid="tile-inspector" style={{ ["--accent" as string]: accent }}>
      <div className="inspector__band" />
      <button type="button" className="inspector__close" aria-label="Close" onClick={() => inspect(null)}>
        ×
      </button>
      <p className="inspector__kind">
        {tileKindLabel(def)}
        {group ? ` · ${group.name}` : ""}
        {game.galaTile === index ? " · Gala!" : ""}
      </p>
      <h3 className="inspector__name">{def.name}</h3>
      {isProperty ? (
        <dl className="inspector__stats">
          <div>
            <dt>Owner</dt>
            <dd>
              {owner ? (
                <span className="owner-chip">
                  <Avatar color={owner.color} size={20} /> {owner.name}
                </span>
              ) : (
                "For sale"
              )}
            </dd>
          </div>
          <div>
            <dt>{owner ? "Level" : "Land price"}</dt>
            <dd>{owner && prop ? (def.kind === "city" ? levelName(prop.level) : "Resort") : formatMoney(def.price)}</dd>
          </div>
          <div>
            <dt>Toll now</dt>
            <dd>{owner ? formatMoney(tollFor(game, index)) : "—"}</dd>
          </div>
          <div>
            <dt>Takeover</dt>
            <dd>{takeover !== null ? formatMoney(takeover) : prop && def.kind === "city" ? "Protected" : "—"}</dd>
          </div>
          {city && (
            <div>
              <dt>Zone</dt>
              <dd data-testid="inspector-zone">
                {zone ? (
                  <span className={`zone-chip zone-chip--${zone}`}>
                    <ZoneIcon zone={zone} size={14} /> {ZONE_INFO[zone].label}
                  </span>
                ) : (
                  "Unzoned"
                )}
              </dd>
            </div>
          )}
          {city && (
            <div>
              <dt>Earns / turn</dt>
              <dd>{income !== null && zone ? (zone === "civic" ? "Happiness" : formatMoney(income)) : "—"}</dd>
            </div>
          )}
        </dl>
      ) : null}
      {isProperty && city && (
        <>
          {zone && <p className="inspector__blurb inspector__blurb--zone">{ZONE_INFO[zone].hint}</p>}
          {notes.length > 0 && (
            <ul className="inspector__notes" aria-label="Neighbour effects">
              {notes.map((n) => (
                <li key={n.text} className={n.tone === "good" ? "is-good" : "is-bad"}>
                  <span aria-hidden="true">{n.tone === "good" ? "▲" : "▼"}</span> {n.text}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {!isProperty && <p className="inspector__blurb">{tileBlurb(def)}</p>}
    </aside>
  );
}
