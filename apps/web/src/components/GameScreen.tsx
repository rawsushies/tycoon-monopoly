import { boardProgress, prefetchBoard, useBoardLoad } from "../game/boardLoad";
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

const BoardScene = lazy(() => prefetchBoard());

const STAGE_TEXT = { idle: "Fetching the 3D board…", code: "Building the city…", canvas: "Painting the streets…", painted: "Ready!" } as const;

/** Shown while the board chunk downloads and until the first 3D frame is painted. */
function BoardLoading() {
  const stage = useBoardLoad((s) => s.stage);
  const pct = Math.round(boardProgress(stage) * 100);
  return (
    <div className="board-loading" role="status" data-testid="board-loading">
      <span className="board-loading__die" />
      {STAGE_TEXT[stage]}
      <span className="board-loading__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <i style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

export interface GameScreenProps {
  /** Drop an `<AudioControls />` here; it renders in the top bar. */
  audioControls?: ReactNode;
}

export function GameScreen({ audioControls }: GameScreenProps = {}) {
  const stage = useBoardLoad((s) => s.stage);
  useBotDriver();
  useHudDirector();
  // On phones the last-action ticker moves under the player cards so the bottom stack stays short.
  const phone = useMediaQuery(PHONE_QUERY);
  const dusk = useGameStore((s) => (s.game ? duskFor(s.game.round, s.game.balance.turnLimit ?? 30) : 0));
  return (
    <main className="screen game-screen" data-testid="game-screen" style={{ ["--dusk" as string]: dusk.toFixed(2) }}>
      <div className="board-wrap">
        <Suspense fallback={null}>
          <BoardScene />
        </Suspense>
        {stage !== "painted" && <BoardLoading />}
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
