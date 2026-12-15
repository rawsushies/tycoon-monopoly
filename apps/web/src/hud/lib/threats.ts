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

const owns = (s: GameState, id: PlayerId, tile: TileIndex): boolean => s.properties[tile]?.owner === id;

/** A missing tile is only a real danger if the player can still get it (a rival landmark is locked). */
function obtainable(s: GameState, id: PlayerId, tile: TileIndex): boolean {
  const prop = s.properties[tile];
  if (!prop) return true;
  if (prop.owner === id) return true;
  return prop.level < s.balance.landmarkLevel;
}

/** Tiles in `tiles` the player does not own, or null if more than one is missing. */
function onlyMissing(s: GameState, id: PlayerId, tiles: TileIndex[]): TileIndex | null {
  if (tiles.length < 2) return null;
  const missing = tiles.filter((t) => !owns(s, id, t));
  const only = missing[0];
  return missing.length === 1 && only !== undefined ? only : null;
}

/**
 * Every live player who is one tile short of a monopoly win (colour groups, a whole side,
 * or all resorts). Mirrors the engine's win rules but never decides anything itself.
 */
export function detectThreats(s: GameState): Threat[] {
  if (s.winner || s.phase.type === "gameOver") return [];
  const tiles = s.map.tiles;
  const groups = new Map<string, TileIndex[]>();
  tiles.forEach((t, i) => {
    if (t.kind === "city") groups.set(t.group, [...(groups.get(t.group) ?? []), i]);
  });
  const L = s.map.sideLength;
  const lines: TileIndex[][] = [];
  for (let side = 0; side < 4; side++) {
    const line: TileIndex[] = [];
    for (let i = side * L + 1; i < (side + 1) * L; i++) {
      const k = tiles[i]?.kind;
      if (k === "city" || k === "resort") line.push(i);
    }
    lines.push(line);
  }
  const resorts = tiles.flatMap((t, i) => (t.kind === "resort" ? [i] : []));

  const out: Threat[] = [];
  for (const p of s.players) {
    if (p.bankrupt) continue;
    const push = (reason: Threat["reason"], missing: TileIndex, noun: Threat["noun"]) => {
      if (!obtainable(s, p.id, missing)) return;
      if (out.some((t) => t.playerId === p.id && t.reason === reason)) return;
      out.push({ playerId: p.id, reason, missingTile: missing, noun, key: `${p.id}:${reason}:${missing}` });
    };

    // Group monopoly: needs `groupMonopolyCount` complete colour groups; the last one must be one tile away.
    const need = s.balance.groupMonopolyCount;
    if (need > 0) {
      let complete = 0;
      for (const g of groups.values()) if (g.every((t) => owns(s, p.id, t))) complete++;
      if (complete === need - 1) {
        for (const g of groups.values()) {
          const missing = onlyMissing(s, p.id, g);
          if (missing !== null) {
            push("groupMonopoly", missing, "city");
            break;
          }
        }
      }
    }
    for (const line of lines) {
      const missing = onlyMissing(s, p.id, line);
      if (missing !== null) push("lineMonopoly", missing, "tile");
    }
    const lastResort = onlyMissing(s, p.id, resorts);
    if (lastResort !== null) push("resortMonopoly", lastResort, "resort");
  }
  return out;
}

/** Keys present in `next` but not in `prev`: the threats worth announcing right now. */
export function newThreats(prev: Threat[], next: Threat[]): Threat[] {
  const seen = new Set(prev.map((t) => t.key));
  return next.filter((t) => !seen.has(t.key));
}
