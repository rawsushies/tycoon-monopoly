import { describe, expect, it } from "vitest";
import { fortuneDeck } from "@dd/content";
import { fortuneCardStyle, fxListForEvent } from "./fx";
import { botPersonality, PERSONALITY_INFO } from "./engineAdapter";
import { TIPS } from "../hud/Tips";

describe("fortune card style", () => {
  it("gives every city event its own art and a City event kicker", () => {
    expect(fortuneCardStyle({ type: "cityBoom", multiplier: 2 })).toEqual({ art: "boom", kicker: "City event" });
    expect(fortuneCardStyle({ type: "smogFine", perUnit: 1 })).toEqual({ art: "smog", kicker: "City event" });
    expect(fortuneCardStyle({ type: "festival", perUnit: 1 })).toEqual({ art: "festival", kicker: "City event" });
    expect(fortuneCardStyle({ type: "gainCash", amount: 1 }).art).toBe("luck");
  });

  it("covers every card in the deck", () => {
    for (const card of fortuneDeck) expect(fortuneCardStyle(card.effect).art).toBeTruthy();
  });
});

describe("rezone fx", () => {
  it("knocks the old building down, then rings the new zone", () => {
    const fx = fxListForEvent({ type: "rezoned", playerId: "p0", tile: 4, from: "industrial", to: "residential", cost: 10 }, String);
    expect(fx.map((f) => f.kind)).toEqual(["poof", "zone"]);
    expect(fx[1]).toMatchObject({ tile: 4, zone: "residential" });
  });
});

describe("bot personalities on the setup screen", () => {
  it("are deterministic per seed and named", () => {
    const ids = ["p0", "p1", "p2", "p3"];
    const a = ids.slice(1).map((id) => botPersonality(42, ids, id));
    const b = ids.slice(1).map((id) => botPersonality(42, ids, id));
    expect(a).toEqual(b);
    for (const p of a) expect(PERSONALITY_INFO[p].label).toBeTruthy();
    // Three bots on four seats never share a personality.
    expect(new Set(a).size).toBe(3);
  });
});

describe("first-game tips", () => {
  it("are a short city primer that mentions rezoning", () => {
    expect(TIPS.length).toBeGreaterThanOrEqual(4);
    expect(TIPS.length).toBeLessThanOrEqual(5);
    expect(TIPS.some((t) => /rezone/i.test(t.title + t.text))).toBe(true);
  });
});
