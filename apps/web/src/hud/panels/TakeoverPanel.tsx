import type { Phase } from "@dd/engine";
import { formatMoney } from "../../game/format";
import { levelName } from "../../game/labels";
import { findLegal } from "../../game/selectors";
import type { PanelProps } from "../ActionPanel";

type TakeoverPhase = Extract<Phase, { type: "awaitTakeover" }>;

export function TakeoverPanel({ game, me, legal, act, phase }: PanelProps & { phase: TakeoverPhase }) {
  const tile = game.map.tiles[phase.tile];
  const prop = game.properties[phase.tile];
  const owner = game.players.find((p) => p.id === prop?.owner);
  const take = findLegal(legal, "takeover");
  const pass = findLegal(legal, "skip");
  return (
    <div className="action-panel action-panel--takeover" data-testid="takeover-panel">
      <p className="action-panel__title">
        Take over <strong>{tile?.name}</strong>
        {prop ? ` (${levelName(prop.level)})` : ""} from <strong style={{ color: owner?.color }}>{owner?.name}</strong>?
      </p>
      <p className="action-panel__sub">
        Price {formatMoney(phase.price)} · you have {formatMoney(me.cash)}
        {!take && me.cash < phase.price ? " — not enough cash" : ""}
      </p>
      <div className="action-panel__row">
        <button type="button" className="btn btn--ghost" disabled={!pass} onClick={() => pass && act(pass)} data-testid="pass-button">
          Pass
        </button>
        <button type="button" className="btn btn--danger" disabled={!take} onClick={() => take && act(take)} data-testid="takeover-button">
          Take over!
        </button>
      </div>
    </div>
  );
}
