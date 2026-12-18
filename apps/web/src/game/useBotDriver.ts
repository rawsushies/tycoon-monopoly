import { useEffect } from "react";
import { botDelayMs, chooseBotAction } from "./engineAdapter";
import { selectIdle, useGameStore } from "./store";

/** Share of the bot think delay used before a plain roll. */
const BOT_ROLL_THINK = 0.5;

/** When it is a bot's turn and the animation queue is drained, think, then act. */
export function useBotDriver(): void {
  const game = useGameStore((s) => s.game);
  const idle = useGameStore(selectIdle);
  const speed = useGameStore((s) => s.speed);

  useEffect(() => {
    if (!game || !idle || game.phase.type === "gameOver") return;
    const actor = game.players[game.current];
    if (!actor?.isBot) return;
    const level = actor.botLevel ?? "normal";
    // Rolling needs no visible "thinking": a short beat keeps bot turns moving; real choices keep the full pause.
    const base = botDelayMs(level) * (game.phase.type === "awaitRoll" ? BOT_ROLL_THINK : 1);
    const delay = speed === "skip" ? 0 : speed === "2x" ? base / 2 : base;
    const timer = setTimeout(() => {
      const { game: now, dispatch } = useGameStore.getState();
      if (now !== game) return; // state moved on; a newer effect will handle it
      const action = chooseBotAction(now, level);
      if (!dispatch(action)) {
        console.error("[dice-dynasty] bot chose an illegal action", action);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [game, idle, speed]);
}
