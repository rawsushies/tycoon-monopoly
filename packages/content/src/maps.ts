import type { MapDef, TileDef } from "@dd/engine";

const city = (name: string, group: string, price: number): TileDef => ({ kind: "city", name, group, price });
const resort = (name: string, price: number): TileDef => ({ kind: "resort", name, price });

/** Launch map: 32 tiles, 8 colour groups (2–3 cities each), 4 resorts. Original fictional places. */
export const sunnyMetro: MapDef = {
  id: "sunny-metro",
  name: "Sunny Metro",
  sideLength: 8,
  groups: [
    { id: "mint", name: "Mint Meadows", color: "#7ee0b5" },
    { id: "peach", name: "Peach Port", color: "#ffb38a" },
    { id: "sky", name: "Sky Heights", color: "#7cc4ff" },
    { id: "lilac", name: "Lilac Lanes", color: "#c7a4ff" },
    { id: "lemon", name: "Lemon Lofts", color: "#ffe066" },
    { id: "cherry", name: "Cherry Cliffs", color: "#ff7b9c" },
    { id: "cocoa", name: "Cocoa Commons", color: "#c89b7b" },
    { id: "royal", name: "Royal Ridge", color: "#5a6bff" },
  ],
  tiles: [
    // side 0 (bottom) — indices 0..7
    { kind: "start", name: "Payday Plaza" },
    city("Sprout Street", "mint", 100_000),
    city("Clover Court", "mint", 110_000),
    { kind: "fortune", name: "Fortune" },
    city("Harbor Hop", "peach", 130_000),
    resort("Bubble Beach", 300_000),
    city("Dockside Dumpling", "peach", 140_000),
    city("Buoy Boulevard", "peach", 150_000),
    // side 1 (left) — 8..15
    { kind: "island", name: "Snooze Island" },
    city("Cloud Corner", "sky", 180_000),
    city("Kite Crescent", "sky", 190_000),
    { kind: "fortune", name: "Fortune" },
    city("Petal Path", "lilac", 210_000),
    resort("Mochi Mountain", 300_000),
    city("Lavender Loop", "lilac", 220_000),
    city("Violet Vista", "lilac", 230_000),
    // side 2 (top) — 16..23
    { kind: "gala", name: "Grand Gala" },
    city("Zest Avenue", "lemon", 260_000),
    city("Sunbeam Square", "lemon", 270_000),
    { kind: "fortune", name: "Fortune" },
    city("Blossom Bay", "cherry", 300_000),
    resort("Starfruit Spa", 300_000),
    city("Rosy Ridge", "cherry", 310_000),
    city("Cupid Cove", "cherry", 320_000),
    // side 3 (right) — 24..31
    { kind: "jetport", name: "Jet Port" },
    city("Truffle Terrace", "cocoa", 350_000),
    city("Biscuit Bend", "cocoa", 360_000),
    { kind: "tax", name: "Coin Customs" },
    city("Crown Causeway", "royal", 400_000),
    resort("Aurora Pier", 300_000),
    city("Velvet Heights", "royal", 420_000),
    city("Diamond Drive", "royal", 450_000),
  ],
};
// Note: mint, sky, lemon, cocoa groups have 2 cities; peach, lilac, cherry, royal have 3.

export const maps: MapDef[] = [sunnyMetro];
