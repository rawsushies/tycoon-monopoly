/** Turn sequencing: continue after a tile resolves, end turn, start the next one. */
import { settleCity } from "./city";
import { cur, emit, tileAt, type Ctx } from "./state";
import { finishByTurnLimit } from "./win";

/** Called once the current tile (and any payment) is fully resolved: extra roll or end of turn. */
export function continueTurn(ctx: Ctx): void {
  if (ctx.s.winner) return;
  const p = cur(ctx);
  if (!p.bankrupt && ctx.s.extraRoll && p.islandTurns === 0) {
    ctx.s.phase = { type: "awaitRoll" };
    return;
  }
  endTurn(ctx);
}

export function endTurn(ctx: Ctx): void {
  const s = ctx.s;
  const p = cur(ctx);
  emit(ctx, { type: "turnEnded", playerId: p.id });
  p.doublesInRow = 0;
  s.extraRoll = false;

  const n = s.players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (s.current + i) % n;
    if (s.players[idx]!.bankrupt) continue;
    if (s.current + i >= n) {
      // Wrapped past the last seat: the round is over.
      if (s.round >= s.balance.turnLimit) {
        finishByTurnLimit(ctx);
        return;
      }
      s.round++;
    }
    s.current = idx;
    startTurn(ctx);
    return;
  }
}

export function startTurn(ctx: Ctx): void {
  const p = cur(ctx);
  emit(ctx, { type: "turnStarted", playerId: p.id, round: ctx.s.round });
  settleCity(ctx);
  ctx.s.phase = tileAt(ctx.s, p.position)?.kind === "jetport" ? { type: "awaitJetTarget" } : { type: "awaitRoll" };
}
