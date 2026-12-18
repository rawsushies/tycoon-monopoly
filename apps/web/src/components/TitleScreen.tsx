import { useEffect, useState } from "react";
import { HowToPlay } from "./HowToPlay";
import { prefetchBoard } from "../game/boardLoad";
import { dailyLabel, dailySeed } from "../game/daily";
import { useGameStore } from "../game/store";
import { Toasts } from "../hud/Toasts";
import { Avatar } from "./Avatar";
import { Dice2D } from "./Dice2D";
import { SEAT_COLORS } from "../game/constants";

export function TitleScreen() {
  const goTo = useGameStore((s) => s.goTo);
  const savedRound = useGameStore((s) => s.savedRound);
  const resumeMatch = useGameStore((s) => s.resumeMatch);
  const checkSave = useGameStore((s) => s.checkSave);
  useEffect(() => checkSave(), [checkSave]);
  const startDaily = useGameStore((s) => s.startDaily);
  const [help, setHelp] = useState(false);
  return (
    <main className="screen title-screen">
      <div className="bubbles" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className={`bubble bubble--${i}`} />
        ))}
      </div>
      <div className="title-hero">
        <div className="title-dice">
          <Dice2D value={5} tilt={-14} />
          <Dice2D value={3} tilt={10} />
        </div>
        <h1 className="logo">
          <span className="logo__dice">Dice</span>
          <span className="logo__dynasty">Dynasty</span>
          <span className="logo__sub">City Tycoon</span>
        </h1>
        <p className="tagline">Roll. Zone. Grow the city that wins.</p>
        <div className="title-crew" aria-hidden="true">
          {SEAT_COLORS.map((c, i) => (
            <span key={c} className="title-crew__member" style={{ animationDelay: `${i * 0.18}s` }}>
              <Avatar color={c} size={54} />
            </span>
          ))}
        </div>
        <div className="title-actions">
          {savedRound !== null && (
            <button type="button" className="btn btn--big btn--gold" onClick={() => resumeMatch()} data-testid="continue-button" autoFocus>
              Continue match <small className="title-actions__round">(Round {savedRound})</small>
            </button>
          )}
          <button
            type="button"
            className={savedRound !== null ? "btn btn--ghost" : "btn btn--big btn--gold"}
            onClick={() => goTo("setup")}
            onPointerEnter={() => void prefetchBoard()}
            onFocus={() => void prefetchBoard()}
            data-testid="play-button"
          >
            {savedRound !== null ? "New match" : "Play"}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => startDaily()}
            onPointerEnter={() => void prefetchBoard()}
            onFocus={() => void prefetchBoard()}
            data-testid="daily-button"
          >
            Daily City <small className="title-actions__round">({dailyLabel(dailySeed())})</small>
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => setHelp(true)} data-testid="howto-button">
            How to play
          </button>
        </div>
        <p className="title-foot">Single player vs three rival mayors · no sign-up</p>
      </div>
      <Toasts />
      {help && <HowToPlay onClose={() => setHelp(false)} />}
    </main>
  );
}
