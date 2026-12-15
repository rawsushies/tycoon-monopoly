import { Avatar } from "../components/Avatar";
import { personalityFor } from "./lib/quips";
import { useHudStore } from "./hudStore";
import { useGameStore } from "../game/store";

/** Big swooping "Your turn!" / "Mochi's turn" banner. Non-interactive; lasts about a second. */
export function TurnBanner() {
  const banner = useHudStore((s) => s.banner);
  const game = useGameStore((s) => s.game);
  if (!banner) return null;
  const bots = game?.players.filter((p) => p.isBot) ?? [];
  const botIndex = bots.findIndex((p) => p.id === banner.playerId);
  const trait = banner.isHuman ? undefined : personalityFor(banner.name.replace(/'s turn$/, ""), botIndex).id;
  const classes = ["turn-banner", banner.isHuman ? "turn-banner--you" : "turn-banner--bot", banner.variant === "doubles" ? "turn-banner--doubles" : ""];
  return (
    <div className="turn-banner-wrap" aria-live="polite" role="status" data-testid="turn-banner">
      <div key={banner.id} className={classes.filter(Boolean).join(" ")} style={{ ["--pc" as string]: banner.color }}>
        <Avatar color={banner.color} size={52} mood={banner.isHuman ? "cheer" : "smug"} trait={trait} />
        <div className="turn-banner__text">
          <strong>{banner.name}</strong>
          <span>{banner.tagline}</span>
        </div>
      </div>
    </div>
  );
}
