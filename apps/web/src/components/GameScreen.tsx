import { lazy, Suspense, type ReactNode } from "react";
import { PHONE_QUERY, useMediaQuery } from "../hud/lib/useMediaQuery";
import { useBotDriver } from "../game/useBotDriver";
import { useGameStore } from "../game/store";
import { duskFor } from "../three/quality";
import { ActionPanel } from "../hud/ActionPanel";
import { CityPanel } from "../hud/CityPanel";
import { EventLog } from "../hud/EventLog";
import { GameOver } from "../hud/GameOver";
import { LastAction } from "../hud/LastAction";
import { MomentOverlay } from "../hud/MomentOverlay";
import { OutBanner } from "../hud/OutBanner";
import { PlayerCards } from "../hud/PlayerCards";
import { TileInspector } from "../hud/TileInspector";
import { ThreatStrip } from "../hud/ThreatStrip";
import { Tips } from "../hud/Tips";
import { Toasts } from "../hud/Toasts";
import { TopBar } from "../hud/TopBar";
import { TurnBanner } from "../hud/TurnBanner";
import { UpcomingStrip } from "../hud/UpcomingStrip";
import { useHudDirector } from "../hud/useHudDirector";

const BoardScene = lazy(() => import("../three/BoardScene"));

function BoardLoading() {
  return (
    <div className="board-loading" role="status">
      <span className="board-loading__die" />
      Setting up the board…
    </div>
  );
}

export interface GameScreenProps {
  /** Drop an `<AudioControls />` here; it renders in the top bar. */
  audioControls?: ReactNode;
}

export function GameScreen({ audioControls }: GameScreenProps = {}) {
  useBotDriver();
  useHudDirector();
  // On phones the last-action ticker moves under the player cards so the bottom stack stays short.
  const phone = useMediaQuery(PHONE_QUERY);
  const dusk = useGameStore((s) => (s.game ? duskFor(s.game.round, s.game.balance.turnLimit ?? 30) : 0));
  return (
    <main className="screen game-screen" data-testid="game-screen" style={{ ["--dusk" as string]: dusk.toFixed(2) }}>
      <div className="board-wrap">
        <Suspense fallback={<BoardLoading />}>
          <BoardScene />
        </Suspense>
      </div>
      <div className="hud">
        <header className="hud__top">
          <TopBar audioSlot={audioControls} />
          <PlayerCards />
          <CityPanel />
          {phone && <LastAction />}
          <ThreatStrip />
        </header>
        <Toasts />
        <footer className="hud__bottom">
          <OutBanner />
          <Tips />
          <UpcomingStrip />
          {!phone && <LastAction />}
          <ActionPanel />
        </footer>
      </div>
      <TurnBanner />
      <MomentOverlay />
      <TileInspector />
      <EventLog />
      <GameOver />
    </main>
  );
}
