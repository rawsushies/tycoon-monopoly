import { useEffect, useState } from "react";
import { PHONE_QUERY, useMediaQuery } from "./lib/useMediaQuery";
import { selectIdle, useGameStore } from "../game/store";

const KEY = "dice-dynasty:tips:v3";

/** First-match city primer: five short steps, shown beside the board, never over it. */
export const TIPS: { title: string; text: string }[] = [
  { title: "Buy and zone", text: "Land on a free parcel to buy it, then zone it: Homes add residents, Shops need shoppers, Works pay big but pollute, Parks keep people happy." },
  { title: "Neighbours matter", text: "Shops next to homes earn more, works love other works, parks cheer up nearby homes. Smoky works beside homes make them unhappy." },
  { title: "Districts and hubs", text: "Own a whole colour district for bigger tolls and income. Zone it all the same for a hub bonus, and only a full district can raise a landmark." },
  { title: "Rezone to adapt", text: "Back on your own parcel? If the city needs something else, rezone it for a fee. The old building comes down and the new one goes up." },
  { title: "Grow a metropolis", text: "Reach the population target to win outright, or own three districts, a whole side, or be the richest when the final round ends." },
];

function loadDone(): boolean {
  try {
    return localStorage.getItem(KEY) === "done";
  } catch {
    return false;
  }
}
function saveDone(): void {
  try {
    localStorage.setItem(KEY, "done");
  } catch {
    // Private mode: the tips just show again next time.
  }
}

/** First-match tutorial: a few dismissible tips, remembered once finished or skipped. */
export function Tips() {
  const [done, setDone] = useState(loadDone);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const idle = useGameStore(selectIdle);
  const winner = useGameStore((s) => s.game?.winner);
  // Phones: a small pill beside the "next tiles" toggle; tapping it opens the card. Nothing covers the HUD controls.
  const phone = useMediaQuery(PHONE_QUERY);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setReady(true), 1800);
    return () => clearTimeout(t);
  }, [done]);

  if (done || !ready || !idle || winner) return null;
  const tip = TIPS[step];
  if (!tip) return null;
  const finish = () => {
    saveDone();
    setDone(true);
  };
  const last = step === TIPS.length - 1;
  if (phone && !open) {
    return (
      <button type="button" className="tip-toggle" onClick={() => setOpen(true)} aria-expanded={false} data-testid="tip-toggle">
        <span className="tip-toggle__step">
          {step + 1}/{TIPS.length}
        </span>
        Tip: {tip.title}
      </button>
    );
  }
  return (
    <aside className={`tip${phone ? " tip--sheet" : ""}`} role="note" aria-label="Tip" data-testid="tip" key={step}>
      <div className="tip__head">
        <span className="tip__step">
          Tip {step + 1}/{TIPS.length}
        </span>
        <strong>{tip.title}</strong>
        {phone && (
          <button type="button" className="tip__close" onClick={() => setOpen(false)} aria-label="Hide tip">
            ▾
          </button>
        )}
      </div>
      <p>{tip.text}</p>
      <div className="tip__actions">
        <button type="button" className="tip__skip" onClick={finish} data-testid="tip-skip">
          Skip tips
        </button>
        <button type="button" className="btn btn--small btn--mint" onClick={() => (last ? finish() : setStep(step + 1))} data-testid="tip-next">
          {last ? "Got it!" : "Next"}
        </button>
      </div>
    </aside>
  );
}
