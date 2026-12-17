import { useGameStore } from "../game/store";

/** One-line ticker of the latest log entry, so phone players see what just happened. */
export function LastAction() {
  const last = useGameStore((s) => s.log[s.log.length - 1]);
  if (!last) return null;
  return (
    <p className="ticker" key={last.id} style={{ ["--dot" as string]: last.color }} aria-live="polite" data-testid="ticker">
      {last.text}
    </p>
  );
}
