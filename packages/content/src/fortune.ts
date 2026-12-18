import type { FortuneCard } from "@dd/engine";

export const fortuneDeck: FortuneCard[] = [
  { id: "lottery", title: "Scratch-Card Win!", text: "You scratched a winner. Collect 300K.", effect: { type: "gainCash", amount: 300_000 } },
  { id: "birthday", title: "Birthday Party", text: "Everyone chips in 50K for your cake.", effect: { type: "collectFromEach", amount: 50_000 } },
  { id: "dividend", title: "Dividend Day", text: "Your shares paid out. Collect 150K.", effect: { type: "gainCash", amount: 150_000 } },
  { id: "parking", title: "Parking Ticket", text: "Oops. Pay 100K.", effect: { type: "payCash", amount: 100_000 } },
  { id: "repairs", title: "Leaky Roof", text: "Emergency repairs cost 200K.", effect: { type: "payCash", amount: 200_000 } },
  { id: "treat", title: "Round on You", text: "Treat everyone to boba. Pay each player 30K.", effect: { type: "payEach", amount: 30_000 } },
  { id: "payday", title: "Express to Payday", text: "Zoom to Payday Plaza and collect salary.", effect: { type: "moveTo", tile: 0, collectSalary: true } },
  { id: "nap", title: "Nap Attack", text: "You doze off... straight to Snooze Island.", effect: { type: "goToIsland" } },
  { id: "flight", title: "Free Flight", text: "Head to the Jet Port.", effect: { type: "goToJetport" } },
  { id: "scooter", title: "Scooter Boost", text: "Move forward 3 tiles.", effect: { type: "moveSteps", steps: 3 } },
  { id: "detour", title: "Wrong Turn", text: "Move back 2 tiles.", effect: { type: "moveSteps", steps: -2 } },
  { id: "zoning-grant", title: "Zoning Board Grant", text: "The council loves your plans. Collect 120K.", effect: { type: "gainCash", amount: 120_000 } },
  { id: "ribbon", title: "Ribbon Cutting", text: "Your new plaza opens. Every rival sends 40K in congratulations.", effect: { type: "collectFromEach", amount: 40_000 } },
  { id: "permit-fee", title: "Permit Paperwork", text: "Building permits pile up. Pay 80K in fees.", effect: { type: "payCash", amount: 80_000 } },
  // City Tycoon cards: only in the deck when `balance.city` is set (the engine drops them otherwise).
  { id: "boom-town", title: "Boom Town", text: "Your skyline is the talk of the region. Collect twice your city's gross income.", effect: { type: "cityBoom", multiplier: 2 } },
  { id: "tourist-wave", title: "Tourist Wave", text: "Visitors pour in. Collect your city's gross income once more.", effect: { type: "cityBoom", multiplier: 1 } },
  { id: "smog-audit", title: "Smog Audit", text: "Inspectors check your chimneys. Pay 40K per industrial building level.", effect: { type: "smogFine", perUnit: 40_000 } },
  { id: "street-fair", title: "Street Fair", text: "Your parks and plazas host a fair. Collect 60K per civic building level.", effect: { type: "festival", perUnit: 60_000 } },
  { id: "renovate", title: "Renovation Grant", text: "Upgrade one of your cities for free.", effect: { type: "freeUpgrade" } },
];
