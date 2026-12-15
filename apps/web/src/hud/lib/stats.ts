import type { GameEvent, GameState, PlayerId, TileIndex } from "@dd/engine";

export interface MatchStats {
  biggestToll: { amount: number; from: PlayerId; to: PlayerId; tile: TileIndex } | null;
  landmarksBuilt: Record<PlayerId, number>;
  takeovers: Record<PlayerId, number>;
}

export const emptyStats = (): MatchStats => ({ biggestToll: null, landmarksBuilt: {}, takeovers: {} });

/** Pure: fold one engine event into the running match stats. */
export function recordEvent(stats: MatchStats, event: GameEvent, landmarkLevel: number): MatchStats {
  switch (event.type) {
    case "tollPaid":
      if (!stats.biggestToll || event.amount > stats.biggestToll.amount) {
        return { ...stats, biggestToll: { amount: event.amount, from: event.from, to: event.to, tile: event.tile } };
      }
      return stats;
    case "built":
      if (event.level < landmarkLevel) return stats;
      return { ...stats, landmarksBuilt: { ...stats.landmarksBuilt, [event.playerId]: (stats.landmarksBuilt[event.playerId] ?? 0) + 1 } };
    case "takenOver":
      return { ...stats, takeovers: { ...stats.takeovers, [event.playerId]: (stats.takeovers[event.playerId] ?? 0) + 1 } };
    default:
      return stats;
  }
}

/** Landmarks standing on the board right now for one player (works even without event history). */
export function landmarksOwned(state: GameState, playerId: PlayerId): number {
  return Object.values(state.properties).filter((p) => p.owner === playerId && p.level >= state.balance.landmarkLevel).length;
}

export function totalLandmarks(state: GameState): number {
  return Object.values(state.properties).filter((p) => p.level >= state.balance.landmarkLevel).length;
}

/** Is this toll worth a reaction? Scales with the table's starting cash. */
export function isBigToll(amount: number, state: Pick<GameState, "balance">): boolean {
  return amount >= Math.max(150_000, state.balance.startingCash * 0.12);
}
