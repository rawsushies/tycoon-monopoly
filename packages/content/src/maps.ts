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

/**
 * Second map: 32 tiles, 7 districts of 2–4 parcels, 4 resorts. Same corners (the fortune deck and
 * the island/jetport rules refer to them) but a different layout: a 4-parcel district, a district split
 * across a corner, the tax on the second side, resorts spread unevenly. Original fictional places.
 */
export const harborBay: MapDef = {
  id: "harbor-bay",
  name: "Harbor Bay",
  sideLength: 8,
  groups: [
    { id: "kelp", name: "Kelp Quay", color: "#4fd1c5" },
    { id: "sand", name: "Sandpiper Row", color: "#f2c46d" },
    { id: "lantern", name: "Lantern Wharf", color: "#ff8f3d" },
    { id: "coral", name: "Coral Steps", color: "#ff6f91" },
    { id: "fog", name: "Foghorn Flats", color: "#9aa5b1" },
    { id: "tide", name: "Tidewater Terrace", color: "#4c6ef5" },
    { id: "beacon", name: "Beacon Bluff", color: "#9b5de5" },
  ],
  tiles: [
    // side 0 (bottom) — indices 0..7
    { kind: "start", name: "Payday Plaza" },
    city("Netmender Lane", "kelp", 90_000),
    city("Barnacle Bend", "kelp", 100_000),
    { kind: "fortune", name: "Fortune" },
    city("Minnow Mews", "kelp", 110_000),
    resort("Seashell Shoals", 260_000),
    city("Pebble Path", "sand", 140_000),
    city("Dune Drive", "sand", 150_000),
    // side 1 (left) — 8..15
    { kind: "island", name: "Snooze Island" },
    city("Lamplighter Lane", "lantern", 170_000),
    city("Wick Way", "lantern", 180_000),
    city("Ember Embankment", "lantern", 190_000),
    city("Glowworm Gate", "lantern", 200_000),
    { kind: "tax", name: "Coin Customs" },
    city("Anemone Avenue", "coral", 230_000),
    city("Reef Row", "coral", 240_000),
    // side 2 (top) — 16..23
    { kind: "gala", name: "Grand Gala" },
    city("Starfish Square", "coral", 250_000),
    resort("Saltmarsh Springs", 300_000),
    city("Mist Mile", "fog", 280_000),
    city("Drizzle Dock", "fog", 290_000),
    { kind: "fortune", name: "Fortune" },
    city("Riptide Rise", "tide", 320_000),
    city("Ebb Esplanade", "tide", 330_000),
    // side 3 (right) — 24..31
    { kind: "jetport", name: "Jet Port" },
    city("Moonwake Promenade", "tide", 340_000),
    resort("Lighthouse Lookout", 300_000),
    city("Signal Summit", "beacon", 390_000),
    { kind: "fortune", name: "Fortune" },
    city("Keeper's Crest", "beacon", 410_000),
    city("Lumen Heights", "beacon", 440_000),
    resort("Pearl Atoll", 340_000),
  ],
};
// Districts: kelp 3, sand 2, lantern 4, coral 3 (split by the gala corner), fog 2, tide 3 (split by the jetport), beacon 3.

export const maps: MapDef[] = [sunnyMetro, harborBay];
