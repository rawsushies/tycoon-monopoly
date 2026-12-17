const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** Flat CSS die for the title screen logo. */
export function Dice2D({ value, tilt = 0 }: { value: number; tilt?: number }) {
  const pips = PIPS[value] ?? [];
  return (
    <span className="die2d" style={{ transform: `rotate(${tilt}deg)` }} aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={pips.includes(i) ? (value === 1 ? "die2d__pip die2d__pip--red" : "die2d__pip") : ""} />
      ))}
    </span>
  );
}
