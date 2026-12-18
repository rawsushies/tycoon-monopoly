import type { Zone } from "@dd/engine";
import type { Personality } from "../../game/engineAdapter";

/** City moves a bot explains in character. */
export type VoiceMove = "zone" | "rezone" | "takeover";

type Lines = string[];

/**
 * Original, short lines. `{d}` is the district name, `{z}` the new zone's plain name.
 * Every personality has a line for every zone so the bubble always explains the move.
 */
const ZONE_LINES: Record<Personality, Record<Zone, Lines>> = {
  mayor: {
    residential: ["More homes for {d}!", "Families will love {d}.", "Porch lights on in {d}!"],
    commercial: ["Neighbours need a corner shop.", "A little shop for {d}."],
    industrial: ["Jobs, but far from the homes.", "Somebody has to make the bricks."],
    civic: ["A park keeps {d} smiling.", "Civic pride for {d}!"],
  },
  merchant: {
    residential: ["Homes now, customers later.", "Shoppers have to live somewhere."],
    commercial: ["Open for business in {d}!", "Shopfronts sell themselves.", "Ka-ching, {d}!"],
    industrial: ["Warehouses for my stock.", "Supply chain secured."],
    civic: ["A plaza draws the crowds.", "Happy crowds spend more."],
  },
  industrialist: {
    residential: ["Workers need beds.", "A few homes for the shift crew."],
    commercial: ["Somewhere to sell the goods.", "Shops move my product."],
    industrial: ["Factories pay the bills.", "Smokestacks up in {d}!", "Steady output, steady money."],
    civic: ["Fine, a park. For morale.", "Clean air is good PR."],
  },
  shark: {
    residential: ["Cheap homes, rising rent.", "Tenants for {d}. Paying ones."],
    commercial: ["Prime frontage in {d}.", "Shops on the busy corner."],
    industrial: ["Smoke lowers the neighbours' prices.", "Grit now, profit later."],
    civic: ["A park raises my land value.", "Civic lot, strategic lot."],
  },
};

const REZONE_LINES: Record<Personality, Lines> = {
  mayor: ["Better as {z} for {d}.", "{d} asked for {z}. Done!"],
  merchant: ["Rebranding as {z}.", "{z} sells better here."],
  industrialist: ["Retooling for {z}.", "New plan: {z}."],
  shark: ["{z} pays more. Switching.", "Flipping it to {z}."],
};

const TAKEOVER_LINES: Record<Personality, Lines> = {
  mayor: ["{d} deserves a steady hand.", "I'll take good care of {d}."],
  merchant: ["Fair price, good location.", "Under new management!"],
  industrialist: ["Acquired. Expanding operations.", "This plot fits my works."],
  shark: ["Thanks for building it for me.", "Your loss, my rent.", "Bought out. Nothing personal."],
};

const ZONE_NAMES: Record<Zone, string> = { residential: "homes", commercial: "shops", industrial: "industry", civic: "civic" };

export function voiceLine(personality: Personality, move: VoiceMove, zone: Zone | null, district: string, counter: number): string {
  const lines =
    move === "takeover" ? TAKEOVER_LINES[personality] : move === "rezone" ? REZONE_LINES[personality] : ZONE_LINES[personality][zone ?? "residential"];
  const line = lines[Math.abs(counter) % lines.length] ?? "";
  const z = zone ? ZONE_NAMES[zone] : "";
  const text = line.replace("{d}", district).replace("{z}", z);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
