import { useState, type ReactNode } from "react";
import { useGameStore } from "../game/store";
import type { Speed } from "../game/view";
import { HowToPlay } from "../components/HowToPlay";

const SPEEDS: { id: Speed; label: string }[] = [
  { id: "1x", label: "1x" },
  { id: "2x", label: "2x" },
  { id: "skip", label: "Skip" },
];

export interface TopBarProps {
  /**
   * Slot for the audio controls (mute / volume). Rendered inside the top bar, left of the
   * speed switch. Pass `<AudioControls />` from the screen that owns audio.
   */
  audioSlot?: ReactNode;
}

export function TopBar({ audioSlot }: TopBarProps = {}) {
  const round = useGameStore((s) => s.game?.round ?? 1);
  const limit = useGameStore((s) => s.game?.balance.turnLimit ?? 30);
  const speed = useGameStore((s) => s.speed);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const toggleLog = useGameStore((s) => s.toggleLog);
  const goTo = useGameStore((s) => s.goTo);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [help, setHelp] = useState(false);
  const balance = useGameStore((s) => s.game?.balance);

  return (
    <div className="topbar">
      <div className="round-badge" data-testid="round-counter" aria-live="polite">
        <span className="round-badge__label">Round </span>
        <strong>{Math.min(round, limit)}</strong>/{limit}
      </div>
      <div className="topbar__right">
        {audioSlot ? (
          <div className="topbar__slot" data-testid="audio-slot">
            {audioSlot}
          </div>
        ) : null}
        <div className="speed" role="radiogroup" aria-label="Animation speed">
          {SPEEDS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={speed === s.id}
              className={speed === s.id ? "speed__opt is-on" : "speed__opt"}
              data-testid={`speed-${s.id}`}
              onClick={() => setSpeed(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="speed-cycle"
          data-testid="speed-cycle"
          aria-label={`Animation speed: ${SPEEDS.find((x) => x.id === speed)?.label ?? speed}. Tap to change.`}
          onClick={() => {
            const i = SPEEDS.findIndex((x) => x.id === speed);
            setSpeed(SPEEDS[(i + 1) % SPEEDS.length]!.id);
          }}
        >
          {SPEEDS.find((x) => x.id === speed)?.label ?? speed}
        </button>
        <button type="button" className="icon-btn" aria-label="Event log" data-testid="log-button" onClick={() => toggleLog()}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M5 6h14M5 12h14M5 18h9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          </svg>
        </button>
        <button type="button" className="icon-btn" aria-label="How to play" data-testid="howto-button" onClick={() => setHelp(true)}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M9.2 9a3 3 0 1 1 4.3 2.7c-.9.5-1.5 1.2-1.5 2.3M12 17.6v.1" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          </svg>
        </button>
        {confirmQuit ? (
          <button type="button" className="btn btn--small btn--danger" onClick={() => goTo("title")} onBlur={() => setConfirmQuit(false)} autoFocus>
            Quit?
          </button>
        ) : (
          <button type="button" className="icon-btn" aria-label="Quit match" onClick={() => setConfirmQuit(true)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M7 7l10 10M17 7L7 17" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
      {help && <HowToPlay balance={balance} onClose={() => setHelp(false)} />}
    </div>
  );
}
