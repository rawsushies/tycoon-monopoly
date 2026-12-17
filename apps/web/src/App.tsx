import { useEffect } from "react";
import { AudioControls } from "./audio/AudioControls";
import { useGameAudio } from "./audio/useGameAudio";
import { GameScreen } from "./components/GameScreen";
import { SetupScreen } from "./components/SetupScreen";
import { TitleScreen } from "./components/TitleScreen";
import { isFixtureVariant, makeFixture } from "./dev/fixtures";
import { ENGINE_READY, BOTS_READY } from "./game/engineAdapter";
import { useGameStore } from "./game/store";

declare global {
  interface Window {
    /** Debug / e2e hook: read-only snapshot of the match. */
    __dd?: () => { round: number; phase: string; current: number; winner: string | null; engine: boolean; bots: boolean } | null;
  }
}

export function App() {
  const screen = useGameStore((s) => s.screen);
  useGameAudio();

  useEffect(() => {
    const variant = new URLSearchParams(window.location.search).get("fixture");
    if (isFixtureVariant(variant)) useGameStore.getState().loadState(makeFixture(variant));
    window.__dd = () => {
      const g = useGameStore.getState().game;
      return g
        ? { round: g.round, phase: g.phase.type, current: g.current, winner: g.winner?.playerId ?? null, engine: ENGINE_READY, bots: BOTS_READY }
        : null;
    };
  }, []);

  if (screen === "setup") return <SetupScreen />;
  if (screen === "game") return <GameScreen audioControls={<AudioControls />} />;
  return <TitleScreen />;
}
