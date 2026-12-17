import { describe, expect, it } from "vitest";
import type { GameState } from "@dd/engine";
import { applyAction, chooseBotAction, createMatch, ENGINE_READY } from "./engineAdapter";
import { playersFromSetup } from "./setup";
import { applyBeat, planBeats, viewFromState, type BoardView } from "./view";

const comparable = (v: BoardView) => ({
  positions: v.positions,
  cash: v.cash,
  properties: v.properties,
  galaTile: v.galaTile,
  bankrupt: v.bankrupt,
});

function allBots(seed: number): GameState {
  const players = playersFromSetup({ playerName: "Ada", bots: ["easy", "normal", "hard"], seed: "" }).map((p) => ({
    ...p,
    isBot: true,
    botLevel: p.botLevel ?? "normal",
  }));
  return createMatch(seed, players);
}

describe.runIf(ENGINE_READY)("UI event replay vs real engine", () => {
  it.each([1, 7, 42])("the animated view ends exactly where the engine state is (seed %d)", (seed) => {
    let state = allBots(seed);
    const island = state.map.tiles.findIndex((t) => t.kind === "island");
    let steps = 0;
    while (state.phase.type !== "gameOver" && steps < 4000) {
      const actor = state.players[state.current]!;
      const result = applyAction(state, chooseBotAction(state, actor.botLevel ?? "normal"));
      if (!result.ok) throw new Error(result.error);
      let view = viewFromState(state);
      for (const beat of planBeats(result.events, state.map.tiles.length)) view = applyBeat(view, beat, island);
      expect(comparable(view)).toEqual(comparable(viewFromState(result.state)));
      state = result.state;
      steps++;
    }
    expect(state.winner).not.toBeNull();
  });
});
