import { useEffect, useId, useRef, useState } from "react";
import { updateSettings, useAudioSettings } from "./settings";
import "./audio.css";

const pct = (v: number): number => Math.round(v * 100);

/**
 * Speaker button (mute toggle) plus a popover with music / effects volume sliders.
 * Drop it anywhere in the HUD, e.g. in the top bar. All targets are at least 44px.
 */
export function AudioControls({ className }: { className?: string }) {
  const settings = useAudioSettings();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => {
      if (root.current && e.target instanceof Node && !root.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`dd-audio ${className ?? ""}`} ref={root}>
      <button
        type="button"
        className="dd-audio__btn"
        aria-pressed={settings.muted}
        aria-label={settings.muted ? "Sound is off. Turn sound on" : "Sound is on. Mute sound"}
        title={settings.muted ? "Unmute" : "Mute"}
        onClick={() => updateSettings({ muted: !settings.muted })}
      >
        <span aria-hidden="true">{settings.muted ? "🔇" : "🔊"}</span>
      </button>
      <button
        type="button"
        className="dd-audio__btn dd-audio__btn--more"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Sound settings"
        title="Sound settings"
        data-no-sound
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">🎚️</span>
      </button>
      {open && (
        <div className="dd-audio__panel" id={panelId} role="group" aria-label="Sound settings">
          <label className="dd-audio__row">
            <span>Music</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={pct(settings.music)}
              aria-valuetext={`${pct(settings.music)} percent`}
              onChange={(e) => updateSettings({ music: Number(e.target.value) / 100 })}
            />
          </label>
          <label className="dd-audio__row">
            <span>Effects</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={pct(settings.sfx)}
              aria-valuetext={`${pct(settings.sfx)} percent`}
              onChange={(e) => updateSettings({ sfx: Number(e.target.value) / 100 })}
            />
          </label>
        </div>
      )}
    </div>
  );
}
