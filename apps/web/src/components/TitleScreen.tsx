import { useGameStore } from "../game/store";
import { Avatar } from "./Avatar";
import { Dice2D } from "./Dice2D";
import { SEAT_COLORS } from "../game/constants";

export function TitleScreen() {
  const goTo = useGameStore((s) => s.goTo);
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
        <button type="button" className="btn btn--big btn--gold" onClick={() => goTo("setup")} data-testid="play-button">
          Play
        </button>
        <p className="title-foot">Single player vs three rival mayors · no sign-up</p>
      </div>
    </main>
  );
}
