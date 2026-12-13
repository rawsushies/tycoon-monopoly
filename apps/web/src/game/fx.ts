import type { GameEvent, PlayerId, TileIndex } from "@dd/engine";

export type FxKind = "coins" | "stamp" | "pop" | "sparkle" | "poof";

export interface Fx {
  id: number;
  kind: FxKind;
  tile: TileIndex;
  color?: string;
  /** Wall-clock ms when it started, for animation progress. */
  born: number;
}

export interface Toast {
  id: number;
  title: string;
  text: string;
  tone: "fortune" | "money" | "alert";
}

export interface FxRequest {
  kind: FxKind;
  tile: TileIndex | "player";
  playerId?: PlayerId;
}

/** Which on-board effect an event should trigger (pure; position resolved by caller). */
export function fxForEvent(event: GameEvent): FxRequest | null {
  switch (event.type) {
    case "tollPaid":
      return { kind: "coins", tile: event.tile };
    case "salaryPaid":
      return { kind: "coins", tile: "player", playerId: event.playerId };
    case "built":
      return { kind: "pop", tile: event.tile };
    case "propertyBought":
      return { kind: "pop", tile: event.tile };
    case "takenOver":
      return { kind: "stamp", tile: event.tile };
    case "galaMoved":
      return { kind: "sparkle", tile: event.tile };
    case "propertySold":
      return { kind: "poof", tile: event.tile };
    default:
      return null;
  }
}
