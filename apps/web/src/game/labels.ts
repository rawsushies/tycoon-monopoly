import type { TileDef, WinReason } from "@dd/engine";

export const LEVEL_NAMES = ["Land", "Outpost", "Villa", "Tower", "Landmark"] as const;

export function levelName(level: number): string {
  return LEVEL_NAMES[level] ?? `Level ${level}`;
}

export function winReasonText(reason: WinReason): string {
  switch (reason) {
    case "bankruptcy":
      return "Everyone else went bust!";
    case "groupMonopoly":
      return "Collected three full colour neighbourhoods!";
    case "lineMonopoly":
      return "Owned a whole side of the board!";
    case "resortMonopoly":
      return "Owns every resort on the map!";
    case "turnLimit":
      return "Richest tycoon when the final round ended!";
    case "metropolis":
      return "Grew a bustling city past the metropolis mark!";
  }
}

export function winReasonTitle(reason: WinReason): string {
  switch (reason) {
    case "bankruptcy":
      return "Last Tycoon Standing";
    case "groupMonopoly":
      return "District Dynasty";
    case "lineMonopoly":
      return "Side Sweep";
    case "resortMonopoly":
      return "Resort Royalty";
    case "turnLimit":
      return "Richest at the Bell";
    case "metropolis":
      return "Metropolis";
  }
}

export function tileKindLabel(tile: TileDef): string {
  switch (tile.kind) {
    case "start":
      return "Payday";
    case "city":
      return "City";
    case "resort":
      return "Resort";
    case "fortune":
      return "Fortune card";
    case "tax":
      return "Tax";
    case "island":
      return "Island";
    case "jetport":
      return "Jet Port";
    case "gala":
      return "Gala";
  }
}

export function tileBlurb(tile: TileDef): string {
  switch (tile.kind) {
    case "start":
      return "Collect salary every time you pass. Land here for a bonus!";
    case "city":
      return "Buy the parcel, zone it, then build up to a Landmark. Zones earn every turn.";
    case "resort":
      return "No buildings, but the toll grows with every resort the owner holds.";
    case "fortune":
      return "Draw a fortune card. Could be cake, could be a parking ticket.";
    case "tax":
      return "Pay a slice of your property value to the bank.";
    case "island":
      return "Nap time. Roll doubles or pay bail to leave.";
    case "jetport":
      return "Next turn, fly anywhere you like.";
    case "gala":
      return "Host a gala on one of your cities to multiply its toll.";
  }
}
