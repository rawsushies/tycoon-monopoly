/** Win conditions. */
import { reachedMetropolis } from "./city";
import { netWorth } from "./rules";
import { emit, type Ctx } from "./state";
import type { GameState, PlayerId, WinReason } from "./types";

export function declareWinner(ctx: Ctx, playerId: PlayerId, reason: WinReason): void {
  ctx.s.winner = { playerId, reason };
  ctx.s.phase = { type: "gameOver" };
  ctx.s.extraRoll = false;
  emit(ctx, { type: "gameOver", winner: playerId, reason });
}

function ownsAll(s: GameState, id: PlayerId, tiles: number[]): boolean {
  return tiles.length > 0 && tiles.every((t) => s.properties[t]?.owner === id);
}

/**
 * Tiles that make up each side's line monopoly: every city and resort on the side (corners and
 * other tiles excluded), or only its cities when `lineMonopolyCitiesOnly` is set.
 */
export function lineTiles(s: GameState): number[][] {
  const L = s.map.sideLength;
  const citiesOnly = s.balance.lineMonopolyCitiesOnly === true;
  const out: number[][] = [];
  for (let side = 0; side < 4; side++) {
    const line: number[] = [];
    for (let i = side * L + 1; i < (side + 1) * L; i++) {
      const k = s.map.tiles[i]?.kind;
      if (k === "city" || (k === "resort" && !citiesOnly)) line.push(i);
    }
    out.push(line);
  }
  return out;
}

/** Monopoly reason achieved by `id`, if any (group → line → resort). */
export function monopolyOf(s: GameState, id: PlayerId): WinReason | null {
  const tiles = s.map.tiles;
  const groups = new Map<string, number[]>();
  tiles.forEach((t, i) => {
    if (t.kind === "city") groups.set(t.group, [...(groups.get(t.group) ?? []), i]);
  });
  let complete = 0;
  let completeCities = 0;
  for (const g of groups.values()) {
    if (!ownsAll(s, id, g)) continue;
    complete++;
    completeCities += g.length;
  }
  const b = s.balance;
  if (b.groupMonopolyCount > 0 && complete >= b.groupMonopolyCount) return "groupMonopoly";
  if (b.groupMonopolyMinCities !== undefined && complete > 0 && completeCities >= b.groupMonopolyMinCities) return "groupMonopoly";

  for (const line of lineTiles(s)) {
    const need = Math.min(line.length, b.lineMonopolyMinTiles ?? line.length);
    if (line.length > 0 && line.filter((t) => s.properties[t]?.owner === id).length >= need) return "lineMonopoly";
  }

  const resorts = tiles.flatMap((t, i) => (t.kind === "resort" ? [i] : []));
  if (ownsAll(s, id, resorts)) return "resortMonopoly";
  return null;
}

/** Check bankruptcy / monopoly wins. Returns true if the game is (now) over. */
export function checkWin(ctx: Ctx): boolean {
  const s = ctx.s;
  if (s.winner) return true;
  const live = s.players.filter((p) => !p.bankrupt);
  if (live.length === 1) {
    declareWinner(ctx, live[0]!.id, "bankruptcy");
    return true;
  }
  // The acting player is checked first, then the others in seat order after them.
  const n = s.players.length;
  for (let i = 0; i < n; i++) {
    const p = s.players[(s.current + i) % n]!;
    if (p.bankrupt) continue;
    const reason = monopolyOf(s, p.id) ?? (reachedMetropolis(s, p.id) ? "metropolis" : null);
    if (reason) {
      declareWinner(ctx, p.id, reason);
      return true;
    }
  }
  return false;
}

/** Highest net worth among live players; ties go to the lowest seat index. */
export function finishByTurnLimit(ctx: Ctx): void {
  let best: { id: PlayerId; worth: number } | null = null;
  for (const p of ctx.s.players) {
    if (p.bankrupt) continue;
    const worth = netWorth(ctx.s, p.id);
    if (!best || worth > best.worth) best = { id: p.id, worth };
  }
  if (best) declareWinner(ctx, best.id, "turnLimit");
}

/** City mode: declare a metropolis win if any live player has reached the population target. */
export function checkMetropolis(ctx: Ctx): boolean {
  const s = ctx.s;
  if (s.winner || !s.balance.city?.metropolisPopulation) return s.winner !== null;
  const n = s.players.length;
  for (let i = 0; i < n; i++) {
    const p = s.players[(s.current + i) % n]!;
    if (!p.bankrupt && reachedMetropolis(s, p.id)) {
      declareWinner(ctx, p.id, "metropolis");
      return true;
    }
  }
  return false;
}
