import { describe, expect, it } from "vitest";
import { voiceLine } from "./voice";

describe("bot strategy voice", () => {
  it("explains zoning in character with the district name", () => {
    expect(voiceLine("mayor", "zone", "residential", "Lilac Lanes", 0)).toBe("More homes for Lilac Lanes!");
    expect(voiceLine("industrialist", "zone", "industrial", "Mint Meadows", 0)).toBe("Factories pay the bills.");
  });

  it("names the new zone on a rezone and fills every placeholder", () => {
    for (const p of ["mayor", "merchant", "industrialist", "shark"] as const) {
      for (let n = 0; n < 4; n++) {
        const line = voiceLine(p, "rezone", "commercial", "Peach Port", n);
        expect(line).not.toMatch(/[{}]/);
        expect(line.length).toBeLessThanOrEqual(40);
        expect(voiceLine(p, "takeover", null, "Peach Port", n)).not.toMatch(/[{}]/);
        for (const z of ["residential", "commercial", "industrial", "civic"] as const) expect(voiceLine(p, "zone", z, "Sky Heights", n)).not.toMatch(/[{}]/);
      }
    }
  });
});
