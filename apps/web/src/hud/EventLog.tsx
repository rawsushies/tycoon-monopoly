import { useGameStore } from "../game/store";

export function EventLog() {
  const open = useGameStore((s) => s.logOpen);
  const log = useGameStore((s) => s.log);
  const toggle = useGameStore((s) => s.toggleLog);
  if (!open) return null;
  return (
    <aside className="card log-drawer" aria-label="Event log" data-testid="event-log">
      <header className="log-drawer__head">
        <h3>What happened</h3>
        <button type="button" className="inspector__close" aria-label="Close log" onClick={() => toggle(false)}>
          ×
        </button>
      </header>
      <ol className="log-list">
        {[...log].reverse().map((entry) => (
          <li key={entry.id} style={{ ["--dot" as string]: entry.color }}>
            <span className="log-list__round">R{entry.round}</span>
            {entry.text}
          </li>
        ))}
      </ol>
    </aside>
  );
}
