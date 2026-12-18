import type { PerkDef, PerkId } from "@dd/engine";
import { defaultBalance } from "./balance";

/** Display data for a mayor perk. Numbers come from `balance.city.perks` (see `perkEffect`). */
export interface PerkInfo {
  id: PerkId;
  name: string;
  /** Single emoji used as the perk icon. */
  icon: string;
}

export const PERK_IDS: readonly PerkId[] = ["planner", "baron", "shopkeeper", "patron"];

export const perks: Record<PerkId, PerkInfo> = {
  planner: { id: "planner", name: "Urban Planner", icon: "📐" },
  baron: { id: "baron", name: "Industrial Baron", icon: "🏭" },
  shopkeeper: { id: "shopkeeper", name: "Shopkeeper", icon: "🛍️" },
  patron: { id: "patron", name: "Civic Patron", icon: "🏛️" },
};

const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;

/** One-line effect text built from the perk's numbers (defaults to `defaultBalance`). */
export function perkEffect(id: PerkId, def: PerkDef | undefined = defaultBalance.city?.perks?.[id]): string {
  if (!def) return "No effect in this game.";
  const parts: string[] = [];
  if (def.rezoneCostFactor !== undefined && def.rezoneCostFactor !== 1)
    parts.push(`rezoning ${pct(1 - def.rezoneCostFactor)} ${def.rezoneCostFactor < 1 ? "cheaper" : "dearer"}`);
  if (def.happiness) parts.push(`${def.happiness > 0 ? "+" : "−"}${Math.abs(def.happiness)} happiness`);
  if (def.pollutionFactor !== undefined && def.pollutionFactor !== 1)
    parts.push(`your pollution ${def.pollutionFactor < 1 ? "−" : "+"}${pct(1 - def.pollutionFactor)}`);
  for (const [zone, f] of Object.entries(def.incomeFactor ?? {})) {
    if (f !== undefined && f !== 1) parts.push(`${zone} income ${f > 1 ? "+" : "−"}${pct(f - 1)}`);
  }
  if (def.civicDistrictExtra) parts.push(`civic parcels give ${pct(def.civicDistrictExtra)} more district bonus`);
  if (parts.length === 0) return "No effect in this game.";
  const text = parts.join(", ");
  return `${text[0]!.toUpperCase()}${text.slice(1)}.`;
}
