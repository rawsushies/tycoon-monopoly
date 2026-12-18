import { describe, expect, it } from "vitest";
import { INCOME_ANNOUNCE_GAP_MS, incomeAnnouncement } from "./CityPanel";

describe("city income live summary", () => {
  it("speaks net, population, mood and any grant", () => {
    const t = incomeAnnouncement({ net: 58_100, population: 240, happiness: 70.4 });
    expect(t).toMatch(/earned \+.*58/);
    expect(t).toContain("Population 240");
    expect(t).toContain("happiness 70");
    expect(incomeAnnouncement({ net: -5_000, population: 0, happiness: 50, grant: 20_000 })).toContain("council grant");
  });
  it("is throttled to a calm pace", () => {
    expect(INCOME_ANNOUNCE_GAP_MS).toBeGreaterThanOrEqual(8_000);
  });
});
