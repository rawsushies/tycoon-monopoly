import { useEffect, useState } from "react";

/** Live `matchMedia` result (false where matchMedia is unavailable, e.g. tests). */
export function useMediaQuery(query: string): boolean {
  const get = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/** Compact "phone" HUD: narrow portrait screens and short landscape ones (phones on their side). Keep in sync with the CSS. */
export const PHONE_QUERY = "(max-width: 640px), (max-height: 500px) and (orientation: landscape)";
