interface CloverProps {
  size?: number;
  /** Empty = a spent charge (outline only). */
  empty?: boolean;
  className?: string;
}

/** Four-leaf clover icon in pure SVG (the luck charge symbol). */
export function Clover({ size = 18, empty = false, className }: CloverProps) {
  const leaf = empty ? { fill: "none", stroke: "currentColor", strokeWidth: 1.6 } : { fill: "currentColor" };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      <g {...leaf}>
        <circle cx="8.6" cy="8.6" r="4.6" />
        <circle cx="15.4" cy="8.6" r="4.6" />
        <circle cx="8.6" cy="15.4" r="4.6" />
        <circle cx="15.4" cy="15.4" r="4.6" />
      </g>
      {!empty && <path d="M12 12.5 L17.5 21" stroke="rgba(255,255,255,0.75)" strokeWidth="1.6" strokeLinecap="round" fill="none" />}
    </svg>
  );
}
