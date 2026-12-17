import { useState } from "react";
import type { BotLevel } from "@dd/engine";
import { BOT_LEVELS, SEAT_NAMES, seatColor } from "../game/constants";
import type { MatchSetup } from "../game/setup";
import { useGameStore } from "../game/store";
import { Avatar } from "./Avatar";

const LEVEL_LABEL: Record<BotLevel, string> = { easy: "Easy", normal: "Normal", hard: "Hard" };

export function SetupScreen() {
  const saved = useGameStore((s) => s.setup);
  const startMatch = useGameStore((s) => s.startMatch);
  const goTo = useGameStore((s) => s.goTo);
  const [setup, setSetup] = useState<MatchSetup>(saved);

  const setBotCount = (count: number) => {
    const bots = Array.from({ length: count }, (_, i) => setup.bots[i] ?? "normal");
    setSetup({ ...setup, bots });
  };
  const setBotLevel = (seat: number, level: BotLevel) => {
    setSetup({ ...setup, bots: setup.bots.map((l, i) => (i === seat ? level : l)) });
  };

  return (
    <main className="screen setup-screen">
      <form
        className="card setup-card"
        onSubmit={(e) => {
          e.preventDefault();
          startMatch(setup);
        }}
      >
        <h2 className="setup-title">New match</h2>

        <div className="field">
          <label htmlFor="player-name">Your name</label>
          <div className="name-row">
            <Avatar color={seatColor(0)} size={44} />
            <input
              id="player-name"
              data-testid="player-name"
              value={setup.playerName}
              maxLength={16}
              autoComplete="off"
              onChange={(e) => setSetup({ ...setup, playerName: e.target.value })}
            />
          </div>
        </div>

        <fieldset className="field">
          <legend>Opponents</legend>
          <div className="segmented" role="radiogroup" aria-label="Number of bots">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={setup.bots.length === n}
                className={setup.bots.length === n ? "segmented__opt is-on" : "segmented__opt"}
                data-testid={`bot-count-${n}`}
                onClick={() => setBotCount(n)}
              >
                {n} bot{n > 1 ? "s" : ""}
              </button>
            ))}
          </div>
        </fieldset>

        <ul className="seat-list">
          {setup.bots.map((level, seat) => (
            <li key={seat} className="seat">
              <Avatar color={seatColor(seat + 1)} size={40} />
              <span className="seat__name">{SEAT_NAMES[seat + 1]}</span>
              <div className="chips" role="radiogroup" aria-label={`${SEAT_NAMES[seat + 1]} difficulty`}>
                {BOT_LEVELS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="radio"
                    aria-checked={level === l}
                    className={level === l ? `chip chip--${l} is-on` : "chip"}
                    onClick={() => setBotLevel(seat, l)}
                  >
                    {LEVEL_LABEL[l]}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>

        <div className="field">
          <label htmlFor="seed">
            Seed <span className="hint">(optional, replays the same dice)</span>
          </label>
          <input
            id="seed"
            data-testid="seed"
            value={setup.seed}
            placeholder="e.g. 42"
            maxLength={12}
            autoComplete="off"
            onChange={(e) => setSetup({ ...setup, seed: e.target.value })}
          />
        </div>

        <div className="setup-actions">
          <button type="button" className="btn btn--ghost" onClick={() => goTo("title")}>
            Back
          </button>
          <button type="submit" className="btn btn--gold btn--big" data-testid="start-match">
            Start match
          </button>
        </div>
      </form>
    </main>
  );
}
