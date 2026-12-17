import { useHudStore } from "./hudStore";

/** Full-screen "stamp" for big moments: landmark, takeover, bankruptcy and monopoly warnings. */
export function MomentOverlay() {
  const moment = useHudStore((s) => s.moment);
  if (!moment) return null;
  return (
    <div className="moment-wrap" role="status" aria-live="assertive" data-testid="moment">
      <div key={moment.id} className={`moment moment--${moment.kind}`} style={{ ["--pc" as string]: moment.color }}>
        <span className="moment__burst" aria-hidden="true" />
        <span className="moment__title">{moment.title}</span>
        <span className="moment__sub">{moment.subtitle}</span>
      </div>
    </div>
  );
}
