import { useGameStore } from "../game/store";

/** Shown once the human is bankrupt and the match goes on: watch the bots, or fast-forward to the results. */
export function OutBanner() {
  const game = useGameStore((s) => s.game);
  const view = useGameStore((s) => s.view);
  const speed = useGameStore((s) => s.speed);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const me = game?.players.find((p) => !p.isBot);
  if (!game || !view || !me || game.winner || game.phase.type === "gameOver") return null;
  // Wait for the bust animation so the banner never spoils it.
  if (!(view.bankrupt[me.id] ?? me.bankrupt) || !me.bankrupt) return null;
  return (
    <section className="out-banner" role="region" aria-label="You are out" data-testid="out-banner">
      <p className="out-banner__text">You&apos;re out — watch the bots finish or jump to results</p>
      <div className="out-banner__btns">
        <button type="button" className="btn btn--sky" data-testid="out-watch" onClick={() => setSpeed("skip")} disabled={speed === "skip"} aria-pressed={speed === "skip"}>
          Watch at Skip speed
        </button>
        <button
          type="button"
          className="btn btn--gold"
          data-testid="out-results"
          onClick={() => {
            // Skip speed makes every bot turn instant and flush the animation queue; GameOver appears when idle.
            setSpeed("skip");
          }}
        >
          See results
        </button>
      </div>
    </section>
  );
}
