import type { Phase } from "@dd/engine";
import { buildCost, tollFor } from "../../game/engineAdapter";
import { formatMoney } from "../../game/format";
import { levelName } from "../../game/labels";
import { findLegal } from "../../game/selectors";
import type { PanelProps } from "../ActionPanel";

type BuildPhase = Extract<Phase, { type: "awaitBuild" }>;

export function BuildPanel({ game, me, legal, act, phase }: PanelProps & { phase: BuildPhase }) {
  const tile = game.map.tiles[phase.tile];
  const prop = game.properties[phase.tile];
  const fromLevel = prop ? prop.level : -1;
  const skip = findLegal(legal, "skip");
  const options = [];
  for (let level = phase.minLevel; level <= phase.maxLevel; level++) {
    const action = findLegal(legal, "build", (a) => a.level === level);
    const cost = buildCost(game, phase.tile, fromLevel, level);
    const after = {
      ...game,
      properties: { ...game.properties, [phase.tile]: { owner: me.id, level, value: (prop?.value ?? 0) + cost } },
    };
    options.push({ level, action, cost, toll: tollFor(after, phase.tile) });
  }
  const verb = prop ? "Upgrade" : "Buy";
  return (
    <div className="action-panel" data-testid="build-panel">
      <p className="action-panel__title">
        {verb} <strong>{tile?.name}</strong>?
      </p>
      <div className="build-options">
        {options.map((o) => (
          <button
            key={o.level}
            type="button"
            className="build-opt"
            disabled={!o.action}
            onClick={() => o.action && act(o.action)}
            data-testid={`build-level-${o.level}`}
          >
            <span className="build-opt__name">{levelName(o.level)}</span>
            <span className="build-opt__cost">{formatMoney(o.cost)}</span>
            <span className="build-opt__toll">toll {formatMoney(o.toll)}</span>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn--ghost btn--small" disabled={!skip} onClick={() => skip && act(skip)} data-testid="skip-button">
        Not now
      </button>
    </div>
  );
}
