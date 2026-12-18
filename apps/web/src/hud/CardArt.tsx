import type { CardArt as Art } from "../game/fx";

/**
 * Tiny flat illustrations for fortune card toasts (original art, inline SVG):
 * a booming skyline, a smoky factory, festival bunting over a park, and a lucky clover.
 */
export function CardArt({ art }: { art: Art }) {
  return (
    <svg className={`card-art card-art--${art}`} viewBox="0 0 96 56" width="96" height="56" aria-hidden="true" focusable="false">
      <rect x="0" y="0" width="96" height="56" rx="12" fill={BG[art]} />
      {art === "boom" && (
        <g>
          <rect x="14" y="22" width="14" height="28" rx="2" fill="#7fb8ff" />
          <rect x="31" y="12" width="16" height="38" rx="2" fill="#5b8def" />
          <rect x="50" y="18" width="12" height="32" rx="2" fill="#9fd0ff" />
          <rect x="65" y="28" width="16" height="22" rx="2" fill="#7fb8ff" />
          {[16, 22, 28, 34, 40].map((y) => (
            <rect key={y} x="35" y={y} width="8" height="3" rx="1" fill="#fff3b0" />
          ))}
          <circle cx="78" cy="14" r="7" fill="#ffd34d" stroke="#e0a400" strokeWidth="2" />
          <text x="78" y="17.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#a86f00">
            $
          </text>
          <path d="M10 10 l3 5 l5 -1 l-3 4 l3 4 l-5 -1 l-3 5 l-1 -6 l-5 -2 l5 -2 z" fill="#fff" opacity="0.9" />
        </g>
      )}
      {art === "smog" && (
        <g>
          <rect x="20" y="30" width="50" height="20" rx="2" fill="#a99a8f" />
          <path d="M20 30 l10 -8 v8 l10 -8 v8 l10 -8 v8 z" fill="#8d7f75" />
          <rect x="58" y="12" width="8" height="20" fill="#7a6d64" />
          <circle cx="64" cy="9" r="6" fill="#cfc5bd" />
          <circle cx="73" cy="7" r="5" fill="#ddd5ce" />
          <circle cx="80" cy="11" r="4" fill="#e9e3de" />
          <rect x="26" y="36" width="8" height="6" rx="1" fill="#ffd77a" />
          <rect x="40" y="36" width="8" height="6" rx="1" fill="#ffd77a" />
          <rect x="6" y="8" width="24" height="14" rx="3" fill="#fff" stroke="#ff6b8b" strokeWidth="2" />
          <text x="18" y="18.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#ff6b8b">
            FINE
          </text>
        </g>
      )}
      {art === "festival" && (
        <g>
          <ellipse cx="48" cy="50" rx="40" ry="6" fill="#7ad39a" />
          <path d="M6 10 Q48 26 90 10" stroke="#8a7fb0" strokeWidth="1.5" fill="none" />
          {[14, 26, 38, 50, 62, 74, 86].map((x, i) => (
            <path key={x} d={`M${x - 4} ${12 + Math.sin((x / 96) * Math.PI) * 8} l4 7 l4 -7 z`} fill={["#ff6b8b", "#ffd34d", "#5bc8ff", "#7ad39a"][i % 4]} />
          ))}
          <circle cx="28" cy="38" r="9" fill="#4fb878" />
          <rect x="27" y="40" width="2" height="10" fill="#8a5a3c" />
          <circle cx="68" cy="38" r="9" fill="#4fb878" />
          <rect x="67" y="40" width="2" height="10" fill="#8a5a3c" />
          <circle cx="48" cy="30" r="6" fill="#ff8fb1" />
          <path d="M48 36 q-2 6 1 12" stroke="#8a7fb0" strokeWidth="1" fill="none" />
        </g>
      )}
      {art === "luck" && (
        <g transform="translate(48 28)">
          {[0, 90, 180, 270].map((a) => (
            <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 8} cy={Math.sin((a * Math.PI) / 180) * 8} r="8" fill="#4fb878" />
          ))}
          <path d="M0 0 q6 14 2 22" stroke="#2f8a55" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="0" cy="0" r="3" fill="#2f8a55" />
        </g>
      )}
    </svg>
  );
}

const BG: Record<Art, string> = {
  boom: "#e7f1ff",
  smog: "#efe8e2",
  festival: "#fff0f5",
  luck: "#eafaf0",
};
