import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS, pickQuip, personalityFor, QuipLimiter, type QuipKind } from "./quips";

const KINDS: QuipKind[] = [
  "buy", "gloat", "ouch", "takeoverWin", "takeoverLose", "landmark", "rivalLandmark",
  "bust", "bustWitness", "win", "lose", "luck", "island", "threat",
];

describe("personalities", () => {
  it("maps the seat names and rotates unknown names", () => {
    expect(personalityFor("Mochi", 0).id).toBe("sunny");
    expect(personalityFor("bento", 1).id).toBe("sharp");
    expect(personalityFor("Pudding", 2).id).toBe("sly");
    expect(personalityFor("Custom", 4).id).toBe("sharp");
  });
  it("has short, non-empty lines for every moment", () => {
    for (const name of ["Mochi", "Bento", "Pudding"]) {
      const p = personalityFor(name, 0);
      for (const kind of KINDS) {
        expect(p.quips[kind].length).toBeGreaterThanOrEqual(2);
        for (const line of p.quips[kind]) expect(line.length).toBeLessThanOrEqual(32);
      }
    }
  });
  it("cycles variants instead of repeating", () => {
    const p = personalityFor("Mochi", 0);
    expect(pickQuip(p, "buy", 0)).not.toBe(pickQuip(p, "buy", 1));
    expect(pickQuip(p, "buy", 0)).toBe(pickQuip(p, "buy", p.quips.buy.length));
  });
});

describe("QuipLimiter", () => {
  it("spaces out normal quips globally and per player", () => {
    const l = new QuipLimiter(DEFAULT_LIMITS);
    expect(l.allow(0, "a", "buy", "normal")).toBe(true);
    expect(l.allow(500, "b", "gloat", "normal")).toBe(false);
    expect(l.allow(DEFAULT_LIMITS.globalGapMs, "b", "gloat", "normal")).toBe(true);
    // Same player must wait half the player gap even for normal priority.
    expect(l.allow(DEFAULT_LIMITS.globalGapMs * 2, "b", "buy", "normal")).toBe(false);
    expect(l.allow(DEFAULT_LIMITS.globalGapMs + DEFAULT_LIMITS.playerGapMs, "b", "buy", "normal")).toBe(true);
  });
  it("lets high priority moments through but not twice in a flash", () => {
    const l = new QuipLimiter(DEFAULT_LIMITS);
    expect(l.allow(0, "a", "buy", "normal")).toBe(true);
    expect(l.allow(100, "b", "bust", "high")).toBe(true);
    expect(l.allow(200, "b", "bust", "high")).toBe(false);
  });
  it("low priority also respects the per-kind gap", () => {
    const l = new QuipLimiter(DEFAULT_LIMITS);
    expect(l.allow(0, "a", "buy", "low")).toBe(true);
    expect(l.allow(9000, "b", "buy", "low")).toBe(false);
    expect(l.allow(DEFAULT_LIMITS.kindGapMs, "b", "buy", "low")).toBe(true);
  });
  it("reset clears the history", () => {
    const l = new QuipLimiter(DEFAULT_LIMITS);
    l.allow(0, "a", "buy", "low");
    l.reset();
    expect(l.allow(1, "a", "buy", "low")).toBe(true);
  });
});
