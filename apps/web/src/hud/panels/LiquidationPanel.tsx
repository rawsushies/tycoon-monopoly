import type { Phase } from "@dd/engine";
import { formatMoney } from "../../game/format";
import { levelName } from "../../game/labels";
import { findLegal } from "../../game/selectors";
import type { PanelProps } from "../ActionPanel";

type LiquidationPhase = Extract<Phase, { type: "awaitLiquidation" }>;

export function LiquidationPanel({ game, me, legal, act, phase }: PanelProps & { phase: LiquidationPhase }) {
  const creditor = phase.creditor ? game.players.find((p) => p.id === phase.creditor) : null;
  const remaining = Math.max(0, phase.amount - me.cash);
  const bankrupt = findLegal(legal, "declareBankruptcy");
  const owned = Object.entries(game.properties)
    .filter(([, p]) => p.owner === me.id)
    .map(([tile, p]) => ({
      tile: Number(tile),
      prop: p,
      def: game.map.tiles[Number(tile)],
      value: Math.round(p.value * game.balance.sellBackRatio),
      action: findLegal(legal, "sell", (a) => a.tile === Number(tile)),
    }))
    .sort((a, b) => a.value - b.value);
  return (
    <div className="action-panel action-panel--liquidation" data-testid="liquidation-panel">
      <p className="action-panel__title">
        Uh-oh! You owe {formatMoney(phase.amount)} to {creditor ? creditor.name : "the bank"}.
      </p>
      <p className="action-panel__sub">
        Still short <strong className="debt">{formatMoney(remaining)}</strong> — sell to the bank at {Math.round(game.balance.sellBackRatio * 100)}%.
      </p>
      <ul className="sell-list">
        {owned.map((o) => (
          <li key={o.tile}>
            <button type="button" className="sell-row" disabled={!o.action} onClick={() => o.action && act(o.action)} data-testid={`sell-${o.tile}`}>
              <span className="sell-row__dot" style={{ background: game.map.groups.find((g) => o.def?.kind === "city" && g.id === o.def.group)?.color ?? "#4fd0e6" }} />
              <span className="sell-row__name">{o.def?.name}</span>
              <span className="sell-row__lvl">{o.def?.kind === "city" ? levelName(o.prop.level) : "Resort"}</span>
              <span className="sell-row__val">+{formatMoney(o.value)}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn--danger btn--small" disabled={!bankrupt} onClick={() => bankrupt && act(bankrupt)} data-testid="bankrupt-button">
        Declare bankruptcy
      </button>
    </div>
  );
}
