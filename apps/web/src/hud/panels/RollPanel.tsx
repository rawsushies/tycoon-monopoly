import { useEffect, useRef, useState } from "react";
import type { RollBias } from "@dd/engine";
import { Clover } from "../../components/Clover";
import { formatMoney } from "../../game/format";
import { findLegal } from "../../game/selectors";
import { useGameStore } from "../../game/store";
import type { PanelProps } from "../ActionPanel";

const BIASES: { id: RollBias; label: string; hint: string }[] = [
  { id: "odd", label: "Odd", hint: "Nudge the dice toward an odd total" },
  { id: "even", label: "Even", hint: "Nudge the dice toward an even total" },
  { id: "low", label: "Low", hint: "Nudge the dice toward a small total" },
  { id: "high", label: "High", hint: "Nudge the dice toward a big total" },
];

/** How long the spent clover flies off before the roll is sent. */
const SPEND_MS = 420;

export function RollPanel({ game, me, legal, act }: PanelProps) {
  const reduced = useGameStore((s) => s.reducedMotion);
  const [bias, setBias] = useState<RollBias | null>(null);
  const [spending, setSpending] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const plain = findLegal(legal, "roll", (a) => a.bias === undefined);
  const biasedActions = legal.filter((a) => a.type === "roll" && a.bias !== undefined);
  const bail = findLegal(legal, "payBail");
  const napping = me.islandTurns > 0;

  const systemOn = (game.balance.luckCharges ?? 0) > 0 || me.luckCharges > 0;
  const available = (b: RollBias) => me.luckCharges > 0 && findLegal(legal, "roll", (a) => a.bias === b) !== undefined;
  const anyAvailable = biasedActions.length > 0 && me.luckCharges > 0;
  const luckMax = Math.min(5, Math.max(game.balance.luckCharges ?? 0, me.luckCharges));
  const activeBias = bias && available(bias) ? bias : null;
  const rollAction = activeBias ? findLegal(legal, "roll", (a) => a.bias === activeBias) : plain;

  const roll = () => {
    if (!rollAction || spending) return;
    if (!activeBias || reduced) {
      act(rollAction);
      return;
    }
    setSpending(true);
    timer.current = setTimeout(() => act(rollAction), SPEND_MS);
  };

  return (
    <div className="action-panel" data-testid="roll-panel">
      <p className="action-panel__title">
        {napping
          ? `Napping on the island — ${me.islandTurns} turn${me.islandTurns > 1 ? "s" : ""} left. Roll doubles to wake up!`
          : game.extraRoll
            ? "Doubles! Roll again"
            : "Your turn!"}
      </p>

      {systemOn && (
        <div className={`luck${anyAvailable ? "" : " is-off"}${spending ? " is-spending" : ""}`} data-testid="luck-picker">
          <div className="luck__head">
            <span className="luck__title">Steer luck</span>
            <span className="luck__charges" aria-label={`${me.luckCharges} of ${luckMax} luck charges left`} data-testid="luck-charges">
              {Array.from({ length: luckMax }, (_, i) => {
                const full = i < me.luckCharges;
                const burning = spending && i === me.luckCharges - 1;
                return <Clover key={i} size={20} empty={!full} className={burning ? "clover is-spending" : full ? "clover" : "clover is-empty"} />;
              })}
            </span>
          </div>
          <div className="luck__chips" role="radiogroup" aria-label="Steer the dice">
            {BIASES.map((b) => {
              const ok = available(b.id) && !spending;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={activeBias === b.id}
                  className={`luck__chip${activeBias === b.id ? " is-on" : ""}`}
                  disabled={!ok}
                  title={ok ? b.hint : me.luckCharges <= 0 ? "No luck charges left" : "Not available right now"}
                  data-testid={`luck-${b.id}`}
                  onClick={() => setBias(activeBias === b.id ? null : b.id)}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
          {!anyAvailable && <p className="luck__note">{me.luckCharges <= 0 ? "Out of luck charges" : "Steering is off this match"}</p>}
        </div>
      )}

      {napping && (
        <p className="action-panel__sub" data-testid="island-tradeoff">
          Pay bail {formatMoney(game.balance.bail)} to roll now, or try for doubles ({me.islandTurns} nap{me.islandTurns > 1 ? "s" : ""} left). City income still arrives each turn.
        </p>
      )}
      <div className="action-panel__row">
        {napping && (
          <button type="button" className="btn btn--sky" disabled={!bail} onClick={() => bail && act(bail)} data-testid="pay-bail">
            Pay bail {formatMoney(game.balance.bail)} to roll now
          </button>
        )}
        <button
          type="button"
          className={`btn btn--gold btn--big roll-btn${activeBias ? " is-steered" : ""}`}
          disabled={!rollAction || spending}
          onClick={roll}
          data-testid="roll-button"
          autoFocus
        >
          {activeBias ? (
            <>
              <Clover size={22} /> Roll {activeBias}
            </>
          ) : (
            "Roll dice"
          )}
        </button>
      </div>
    </div>
  );
}
