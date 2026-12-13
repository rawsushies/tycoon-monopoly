import { useEffect } from "react";
import { Avatar } from "../components/Avatar";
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
        </dl>
      ) : (
        <p className="inspector__blurb">{tileBlurb(def)}</p>
      )}
    </aside>
  );
}
