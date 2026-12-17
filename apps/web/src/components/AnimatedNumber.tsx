import { useEffect, useRef, useState } from "react";
import { counterDurationMs, tweenValue } from "../hud/lib/counter";
import { formatMoney } from "../game/format";
import { useGameStore } from "../game/store";

/** Value that rolls toward `target` (rAF tween); instant under reduced motion or Skip speed. */
export function useRollingNumber(target: number): number {
  const reduced = useGameStore((s) => s.reducedMotion);
  const speed = useGameStore((s) => s.speed);
  const [display, setDisplay] = useState(target);
  const shown = useRef(target);

  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    const base = counterDurationMs(target - from, reduced || speed === "skip");
    const duration = speed === "2x" ? base / 2 : base;
    if (duration <= 0) {
      shown.current = target;
      setDisplay(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const v = tweenValue(from, target, (now - start) / duration);
      shown.current = v;
      setDisplay(v);
      if (v !== target) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, speed]);

  return display;
}

/** Money text that counts up / down. The final value is always exact. */
export function AnimatedMoney({ value, className }: { value: number; className?: string }) {
  const shown = useRollingNumber(value);
  const settled = shown === value;
  return (
    <span className={className} data-rolling={settled ? undefined : "true"} aria-label={formatMoney(value)}>
      <span aria-hidden="true">{formatMoney(shown)}</span>
    </span>
  );
}
