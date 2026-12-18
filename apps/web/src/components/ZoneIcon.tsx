import type { Zone } from "@dd/engine";
import { ZONE_GLYPH, ZONE_INFO } from "../game/city";

/** Zone glyph (house, shop, factory, tree) so zones never rely on colour alone. */
export function ZoneIcon({ zone, size = 20, title }: { zone: Zone; size?: number; title?: string }) {
  const info = ZONE_INFO[zone];
  return (
    <svg
      className={`zone-icon zone-icon--${zone}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={info.color}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {ZONE_GLYPH[zone].map((g, i) => (
        <path key={i} d={g.d} opacity={g.opacity} fill={g.white ? "#fff" : undefined} />
      ))}
    </svg>
  );
}

/** Residents glyph (head and shoulders). */
export function PopIcon({ size = 12 }: { size?: number }) {
  return (
    <svg className="stat-icon" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="7.5" r="4.5" />
      <path d="M3.5 21c0-4.7 3.8-8 8.5-8s8.5 3.3 8.5 8z" />
    </svg>
  );
}

/** Happiness glyph: a smile whose mouth flips when the city is unhappy. */
export function MoodIcon({ size = 12, happy = true }: { size?: number; happy?: boolean }) {
  return (
    <svg className="stat-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <circle cx="8.5" cy="10" r="1.6" fill="#fff" />
      <circle cx="15.5" cy="10" r="1.6" fill="#fff" />
      <path d={happy ? "M7.5 14.5q4.5 4 9 0" : "M7.5 17q4.5-4 9 0"} stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
