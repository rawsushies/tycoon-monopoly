/**
 * Hand-built mid-game GameState for rendering the board and HUD without the engine.
 * Load in the browser with `?fixture=<variant>` (see FIXTURE_VARIANTS).
 */
import { defaultBalance, fortuneDeck, sunnyMetro } from "@dd/content";
import type { GameState, Phase, PlayerSetup, PlayerState, PropertyState } from "@dd/engine";
import { SEAT_COLORS, SEAT_NAMES } from "../game/constants";

export const FIXTURE_VARIANTS = ["roll", "build", "upgrade", "takeover", "jet", "gala", "liquidation", "island", "over"] as const;
export type FixtureVariant = (typeof FIXTURE_VARIANTS)[number];

export function isFixtureVariant(value: string | null): value is FixtureVariant {
  return value !== null && (FIXTURE_VARIANTS as readonly string[]).includes(value);
}

const defaultSetups: PlayerSetup[] = SEAT_NAMES.map((name, i) => ({
  id: `p${i}`,
  name,
  color: SEAT_COLORS[i] ?? "#ff5f8f",
  isBot: i > 0,
  ...(i > 0 ? { botLevel: i === 1 ? "easy" : i === 2 ? "normal" : "hard" } : {}),
}));

const own = (owner: string, level: number, price: number): PropertyState => {
  const mults = defaultBalance.buildCostMultipliers;
  let value = 0;
  for (let l = 0; l <= level; l++) value += price * (mults[l] ?? 0);
  return { owner, level, value: Math.round(value) };
};

export function makeFixture(variant: FixtureVariant = "roll", setups: PlayerSetup[] = defaultSetups): GameState {
  const ids = setups.map((s) => s.id);
  const pid = (i: number) => ids[i % ids.length] ?? "p0";
  const properties: Record<number, PropertyState> = {
    1: own(pid(0), 2, 100_000),
    2: own(pid(0), 1, 110_000),
    4: own(pid(1), 0, 130_000),
    5: own(pid(2), 0, 200_000),
    6: own(pid(1), 3, 140_000),
    9: own(pid(2), 4, 180_000),
    10: own(pid(2), 2, 190_000),
    12: own(pid(0), 0, 210_000),
    13: own(pid(1), 0, 200_000),
    17: own(pid(3), 1, 260_000),
    20: own(pid(0), 3, 300_000),
    22: own(pid(1), 2, 310_000),
    25: own(pid(3), 2, 350_000),
    28: own(pid(2), 1, 400_000),
    29: own(pid(0), 0, 200_000),
    31: own(pid(3), 3, 450_000),
  };
  const positions = [14, 8, 26, 3];
  const cash = [1_250_000, 640_000, 2_310_000, 185_000];
  const players: PlayerState[] = setups.map((s, i) => ({
    ...s,
    cash: cash[i] ?? 1_000_000,
    position: positions[i] ?? 0,
    islandTurns: i === 1 ? 2 : 0,
    doublesInRow: 0,
    bankrupt: false,
    luckCharges: 3,
  }));
  const me = players[0]!;
  let phase: Phase = { type: "awaitRoll" };
  let winner: GameState["winner"] = null;
  switch (variant) {
    case "build":
      me.position = 15;
      phase = { type: "awaitBuild", tile: 15, minLevel: 0, maxLevel: 2 };
      break;
    case "upgrade":
      me.position = 1;
      phase = { type: "awaitBuild", tile: 1, minLevel: 3, maxLevel: 3 };
      break;
    case "takeover":
      me.position = 22;
      phase = { type: "awaitTakeover", tile: 22, price: 2 * (properties[22]?.value ?? 0) };
      break;
    case "jet":
      me.position = 24;
      phase = { type: "awaitJetTarget" };
      break;
    case "gala":
      me.position = 16;
      phase = { type: "awaitGalaTarget" };
      break;
    case "liquidation":
      me.position = 9;
      me.cash = 120_000;
      phase = { type: "awaitLiquidation", amount: 1_440_000, creditor: pid(2) };
      break;
    case "island":
      me.position = 8;
      me.islandTurns = 2;
      break;
    case "over":
      phase = { type: "gameOver" };
      winner = { playerId: pid(0), reason: "groupMonopoly" };
      break;
    case "roll":
      break;
  }
  return {
    map: sunnyMetro,
    balance: defaultBalance,
    fortuneDeck,
    seed: 1234,
    rng: 98765,
    players,
    properties,
    current: 0,
    round: 7,
    phase,
    galaTile: 20,
    extraRoll: false,
    lastRoll: [3, 5],
    winner,
  };
}
