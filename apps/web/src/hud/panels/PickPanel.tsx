import { useState } from "react";
import type { Action } from "@dd/engine";
import { findLegal } from "../../game/selectors";
import type { PanelProps } from "../ActionPanel";

type TargetAction = Extract<Action, { type: "jet" | "gala" }>;

/** Jet / gala target picking: tap a glowing tile on the board, or choose from the list. */
export function PickPanel({ game, legal, act, mode }: PanelProps & { mode: "jet" | "gala" }) {
  const skip = findLegal(legal, "skip");
  const targets = legal.filter((a): a is TargetAction => a.type === mode);
  const [choice, setChoice] = useState<number | null>(null);
  const chosen = targets.find((a) => a.tile === choice) ?? targets[0];
  return (
    <div className="action-panel action-panel--pick" data-testid={`${mode}-panel`}>
      <p className="action-panel__title">
        {mode === "jet" ? "Where to? Tap any glowing tile to fly there." : "Party time! Tap one of your glowing cities to host the gala."}
      </p>
      <div className="pick-row">
        <label className="sr-only" htmlFor="pick-target">
          {mode === "jet" ? "Destination" : "Gala city"}
        </label>
        <select
          id="pick-target"
          className="pick-select"
          value={chosen?.tile ?? ""}
          onChange={(e) => setChoice(Number(e.target.value))}
          data-testid="pick-select"
        >
          {targets.map((a) => (
            <option key={a.tile} value={a.tile}>
              {game.map.tiles[a.tile]?.name ?? `Tile ${a.tile}`}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn--sky btn--small" disabled={!chosen} onClick={() => chosen && act(chosen)} data-testid="pick-confirm">
          {mode === "jet" ? "Fly" : "Host gala"}
        </button>
        {mode === "gala" && skip && (
          <button type="button" className="btn btn--ghost btn--small" onClick={() => act(skip)} data-testid="skip-button">
            No party
          </button>
        )}
      </div>
    </div>
  );
}
