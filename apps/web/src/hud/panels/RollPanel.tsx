import { findLegal } from "../../game/selectors";
import { formatMoney } from "../../game/format";
import type { PanelProps } from "../ActionPanel";

export function RollPanel({ game, me, legal, act }: PanelProps) {
  const roll = findLegal(legal, "roll");
  const bail = findLegal(legal, "payBail");
  const napping = me.islandTurns > 0;
  return (
    <div className="action-panel" data-testid="roll-panel">
      <p className="action-panel__title">
        {napping
          ? `Napping on the island — ${me.islandTurns} turn${me.islandTurns > 1 ? "s" : ""} left. Roll doubles to wake up!`
          : game.extraRoll
            ? "Doubles! Roll again"
            : "Your turn!"}
      </p>
      <div className="action-panel__row">
        {napping && (
          <button type="button" className="btn btn--sky" disabled={!bail} onClick={() => bail && act(bail)} data-testid="pay-bail">
            Pay bail {formatMoney(game.balance.bail)}
          </button>
        )}
        <button
          type="button"
          className="btn btn--gold btn--big roll-btn"
          disabled={!roll}
          onClick={() => roll && act(roll)}
          data-testid="roll-button"
          autoFocus
        >
          Roll dice
        </button>
      </div>
    </div>
  );
}
