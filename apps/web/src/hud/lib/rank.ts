export interface RankEntry {
  id: string;
  worth: number;
  bankrupt: boolean;
}

/**
 * Orders players richest first. Bankrupt players sink to the bottom; ties keep their previous
 * order (then seat order) so cards do not shuffle when nothing really changed.
 */
export function rankPlayers(entries: RankEntry[], previous: string[] = []): string[] {
  const prevIndex = (id: string) => {
    const i = previous.indexOf(id);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const seat = new Map(entries.map((e, i) => [e.id, i]));
  return [...entries]
    .sort((a, b) => {
      if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
      if (a.worth !== b.worth) return b.worth - a.worth;
      const pa = prevIndex(a.id);
      const pb = prevIndex(b.id);
      if (pa !== pb) return pa - pb;
      return (seat.get(a.id) ?? 0) - (seat.get(b.id) ?? 0);
    })
    .map((e) => e.id);
}

/** Bar fill 0..1 relative to the richest live player (with a visible minimum for non-zero worth). */
export function worthFraction(worth: number, best: number): number {
  if (best <= 0 || worth <= 0) return 0;
  return Math.min(1, Math.max(0.06, worth / best));
}
