import { useEffect, useState } from "react";
import { selectIdle, useGameStore } from "../game/store";

const KEY = "dice-dynasty:tips:v1";

const TIPS: { title: string; text: string }[] = [
  { title: "Roll and move", text: "Roll the dice to hop around the board. Passing Payday earns a salary." },
  { title: "Buy and build", text: "Land on a free city to buy it. Come back later to upgrade all the way to a Landmark." },
  { title: "Tap to inspect", text: "Tap any tile on the board, or in the Next up strip, to see its owner, toll and takeover price." },
  { title: "Steer your luck", text: "Clover charges nudge a roll toward odd, even, low or high. They run out, so pick your moment." },
  { title: "How to win", text: "Three colour sets, a whole side, every resort, or be richest at the final bell." },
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
  return (
    <aside className="tip" role="note" aria-label="Tip" data-testid="tip" key={step}>
      <div className="tip__head">
        <span className="tip__step">
          Tip {step + 1}/{TIPS.length}
        </span>
        <strong>{tip.title}</strong>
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
