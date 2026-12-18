import { useEffect } from "react";
import { AudioControls } from "./audio/AudioControls";
import { useGameAudio } from "./audio/useGameAudio";
import { GameScreen } from "./components/GameScreen";
import { SetupScreen } from "./components/SetupScreen";
import { TitleScreen } from "./components/TitleScreen";
import { isFixtureVariant, makeFixture } from "./dev/fixtures";
import { ENGINE_READY, BOTS_READY } from "./game/engineAdapter";
import { selectIdle, useGameStore } from "./game/store";

declare global {
  interface Window {
    /** Debug / e2e hook: read-only snapshot of the match. */
    __dd?: () => {
      round: number;
      phase: string;
      current: number;
      winner: string | null;
      reason: string | null;
      engine: boolean;
      bots: boolean;
      /** The seat to act is the human. */
      human: boolean;
      /** No animation pending: the UI accepts input. */
      idle: boolean;
      speed: string;
      cash: number[];
      lastError: string | null;
    } | null;
  }
}

export function App() {
  const screen = useGameStore((s) => s.screen);
  useGameAudio();

  useEffect(() => {
    const variant = new URLSearchParams(window.location.search).get("fixture");
    if (isFixtureVariant(variant)) useGameStore.getState().loadState(makeFixture(variant));
    window.__dd = () => {
      const s = useGameStore.getState();
      const g = s.game;
      return g
        ? {
            round: g.round,
            phase: g.phase.type,
            current: g.current,
            winner: g.winner?.playerId ?? null,
            reason: g.winner?.reason ?? null,
            engine: ENGINE_READY,
            bots: BOTS_READY,
            human: !g.players[g.current]?.isBot,
            idle: selectIdle(s),
            speed: s.speed,
            cash: g.players.map((p) => p.cash),
            lastError: s.lastError,
          }
        : null;
    };
  }, []);

  if (screen === "setup") return <SetupScreen />;
  if (screen === "game") return <GameScreen audioControls={<AudioControls />} />;
  return <TitleScreen />;
}
