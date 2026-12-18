import { canBeTakenOver, monopolyOf } from "@dd/engine";
import type { GameState, PlayerId, TileIndex, WinReason } from "@dd/engine";

/** A player who is exactly one tile away from an instant-win monopoly. */
export interface Threat {
  playerId: PlayerId;
  reason: Extract<WinReason, "groupMonopoly" | "lineMonopoly" | "resortMonopoly">;
  /** The one tile that would complete it. */
  missingTile: TileIndex;
  /** Short noun for the message: "city", "resort" or "tile". */
  noun: "city" | "resort" | "tile";
  /** Stable identity so the UI only announces a threat once. */
  key: string;
}

const NOUN: Record<Threat["reason"], Threat["noun"]> = {
  groupMonopoly: "city",
  lineMonopoly: "tile",
  resortMonopoly: "resort",
};

/**
 * Every live player who is one tile short of a monopoly win. Rather than re-implementing the win
 * rules (which change with balance flags), this asks the engine's own `monopolyOf` what would
 * happen if the player gained each tile they could still get: unowned lots, or rival lots that can
 * be taken over (never a landmark). The UI never decides anything with it; it only warns.
 */
export function detectThreats(s: GameState): Threat[] {
  if (s.winner || s.phase.type === "gameOver") return [];
  const lots = s.map.tiles.flatMap((t, i) => (t.kind === "city" || t.kind === "resort" ? [i] : []));
  const out: Threat[] = [];
  for (const p of s.players) {
    if (p.bankrupt || monopolyOf(s, p.id) !== null) continue;
    for (const tile of lots) {
      const prop = s.properties[tile];
      if (prop && (prop.owner === p.id || !canBeTakenOver(s, tile))) continue;
      const after: GameState = { ...s, properties: { ...s.properties, [tile]: { owner: p.id, level: 0, value: 0 } } };
      const reason = monopolyOf(after, p.id);
      if (!reason || reason === "bankruptcy" || reason === "turnLimit" || reason === "metropolis") continue;
      if (out.some((t) => t.playerId === p.id && t.reason === reason)) continue;
      out.push({ playerId: p.id, reason, missingTile: tile, noun: NOUN[reason], key: `${p.id}:${reason}:${tile}` });
    }
  }
  return out;
}

/** Keys present in `next` but not in `prev`: the threats worth announcing right now. */
export function newThreats(prev: Threat[], next: Threat[]): Threat[] {
  const seen = new Set(prev.map((t) => t.key));
  return next.filter((t) => !seen.has(t.key));
}
