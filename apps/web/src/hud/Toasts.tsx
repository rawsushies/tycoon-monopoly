import { useGameStore } from "../game/store";

export function Toasts() {
  const toasts = useGameStore((s) => s.toasts);
  const dismiss = useGameStore((s) => s.dismissToast);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} type="button" className={`toast toast--${t.tone}`} onClick={() => dismiss(t.id)} data-testid="toast">
          <span className="toast__kicker">{t.tone === "fortune" ? "Fortune card" : "Your city"}</span>
          <strong className="toast__title">{t.title}</strong>
          <span className="toast__text">{t.text}</span>
        </button>
      ))}
    </div>
  );
}
