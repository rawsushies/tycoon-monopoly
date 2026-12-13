import { lazy, Suspense } from "react";
import { useBotDriver } from "../game/useBotDriver";
import { ActionPanel } from "../hud/ActionPanel";
import { EventLog } from "../hud/EventLog";
import { GameOver } from "../hud/GameOver";
import { LastAction } from "../hud/LastAction";
import { PlayerCards } from "../hud/PlayerCards";
import { TileInspector } from "../hud/TileInspector";
import { Toasts } from "../hud/Toasts";
import { TopBar } from "../hud/TopBar";

const BoardScene = lazy(() => import("../three/BoardScene"));

function BoardLoading() {
  return (
    <div className="board-loading" role="status">
      <span className="board-loading__die" />
      Setting up the board…
    </div>
  );
}

export function GameScreen() {
  useBotDriver();
  return (
    <main className="screen game-screen" data-testid="game-screen">
      <div className="board-wrap">
        <Suspense fallback={<BoardLoading />}>
          <BoardScene />
        </Suspense>
      </div>
      <div className="hud">
        <header className="hud__top">
          <TopBar />
          <PlayerCards />
        </header>
        <Toasts />
        <footer className="hud__bottom">
          <LastAction />
          <ActionPanel />
        </footer>
      </div>
      <TileInspector />
      <EventLog />
      <GameOver />
    </main>
  );
}
