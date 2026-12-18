import { describe, expect, it } from "vitest";
import { defaultBalance } from "./balance";
import { PERK_IDS, perkEffect, perks } from "./perks";

describe("mayor perks content", () => {
  it("every perk has display data and numbers in defaultBalance", () => {
    for (const id of PERK_IDS) {
      expect(perks[id].id).toBe(id);
      expect(defaultBalance.city?.perks?.[id]).toBeDefined();
      expect(perkEffect(id)).not.toBe("No effect in this game.");
    }
  });

  it("describes effects from the numbers", () => {
    expect(perkEffect("planner", { rezoneCostFactor: 0.5, happiness: 5 })).toBe("Rezoning 50% cheaper, +5 happiness.");
    expect(perkEffect("shopkeeper", { incomeFactor: { commercial: 1.15 } })).toBe("Commercial income +15%.");
    expect(perkEffect("baron", { pollutionFactor: 0.5 })).toBe("Your pollution −50%.");
    expect(perkEffect("patron", {})).toBe("No effect in this game.");
  });
});
