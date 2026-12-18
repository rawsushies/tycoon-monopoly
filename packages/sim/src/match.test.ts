/** End-to-end bot games on the real engine (skipped while the engine is still a stub). */
import { defaultBalance, fortuneDeck, sunnyMetro } from "@dd/content";
import { createGame } from "@dd/engine";
import { describe, expect, it } from "vitest";
import { runBatch, runMatch } from "./index";

function engineReady(): boolean {
  try {
    createGame({
      seed: 1,
      map: sunnyMetro,
      balance: defaultBalance,
      fortuneDeck,
      players: [
        { id: "a", name: "A", color: "#000", isBot: true },
        { id: "b", name: "B", color: "#fff", isBot: true },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

describe.skipIf(!engineReady())("runMatch on the real engine", () => {
  it("plays complete games for every level without illegal actions", () => {
    for (const levels of [
      ["easy", "easy"],
      ["normal", "hard", "easy"],
      ["hard", "hard", "normal", "normal"],
    ] as const) {
      for (let seed = 1; seed <= 5; seed++) {
        const r = runMatch({ seed, players: levels.length, levels: [...levels] });
        expect(r.reason).not.toBe("maxSteps");
        expect(r.winner).not.toBeNull();
        expect(r.finalNetWorths).toHaveLength(levels.length);
      }
    }
  }, 60_000);

  it("a forced-zone seat only zones that zone; stats report its wins and staged income", () => {
    const r = runMatch({ seed: 3, players: 3, forceZone: { seat: 1, zone: "civic" } });
    expect(r.forcedSeat).toBe(1);
    expect(r.city?.incomeByStage).toHaveLength(3);
    const b = runBatch({ games: 6, players: 3, forceZone: "industrial" });
    expect(b.forcedWins?.n).toBe(6);
    expect(b.results.map((x) => x.forcedSeat)).toEqual([0, 1, 2, 0, 1, 2]);
    expect(b.city?.incomeByStage).toHaveLength(3);
  });

  it("is deterministic per seed", () => {
    const a = runMatch({ seed: 99, players: 4, levels: ["easy", "normal", "hard", "normal"] });
    const b = runMatch({ seed: 99, players: 4, levels: ["easy", "normal", "hard", "normal"] });
    expect(a).toEqual(b);
  }, 60_000);

  it("aggregates a small real batch with no stuck games", () => {
    const batch = runBatch({ games: 20, players: 4, seed: 1 });
    expect(batch.games).toBe(20);
    expect(batch.maxStepsHit).toBe(0);
  }, 60_000);

  it("records Phase 2 metrics consistent with the game", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const r = runMatch({ seed, players: 4 });
      expect(r.turns).toBeGreaterThanOrEqual(r.rounds);
      // One leader per round boundary crossed (the final round is covered by the winner).
      expect(r.leaders.length).toBe(r.rounds - 1);
      expect(r.leaders.every((s) => s >= 0 && s < 4)).toBe(true);
      // Each player has defaultBalance.luckCharges charges at most.
      expect(r.luckUsed).toBeLessThanOrEqual(4 * (defaultBalance.luckCharges ?? 0));
      expect(r.landmarks).toBeGreaterThanOrEqual(0);
      expect(r.takeovers).toBeGreaterThanOrEqual(0);
    }
  }, 60_000);

  it("the shipping balance merges per-player-count overrides", () => {
    const players = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: "#000", isBot: true }));
    for (const n of [2, 3, 4] as const) {
      const s = createGame({ seed: 1, map: sunnyMetro, balance: defaultBalance, fortuneDeck, players: players(n) });
      const bonus = defaultBalance.byPlayerCount?.[n]?.seatCashBonus ?? defaultBalance.seatCashBonus ?? 0;
      expect(s.players[1]!.cash - s.players[0]!.cash).toBe(bonus);
      expect(s.players[0]!.luckCharges).toBe(defaultBalance.luckCharges);
    }
  }, 60_000);
});
