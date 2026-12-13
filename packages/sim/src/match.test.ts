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
  });

  it("is deterministic per seed", () => {
    const a = runMatch({ seed: 99, players: 4, levels: ["easy", "normal", "hard", "normal"] });
    const b = runMatch({ seed: 99, players: 4, levels: ["easy", "normal", "hard", "normal"] });
    expect(a).toEqual(b);
  });

  it("aggregates a small real batch with no stuck games", () => {
    const batch = runBatch({ games: 20, players: 4, seed: 1 });
    expect(batch.games).toBe(20);
    expect(batch.maxStepsHit).toBe(0);
  });
});
