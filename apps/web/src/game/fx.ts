import type { GameEvent, PlayerId, TileIndex } from "@dd/engine";
import type { BoardView } from "./view";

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

/**
 * Presentation bus: every engine event is announced here at the moment its beat is shown
 * (not when the engine produced it), together with the board view after that beat. The
 * 3D world subscribes for camera focus, celebrations and other one-shot juice. Listeners
 * must be cheap and must never feed back into game state.
 */
export type BeatListener = (event: GameEvent, view: BoardView) => void;
const beatListeners = new Set<BeatListener>();

export function onBeatShown(listener: BeatListener): () => void {
  beatListeners.add(listener);
  return () => {
    beatListeners.delete(listener);
  };
}

export function emitBeatShown(event: GameEvent, view: BoardView): void {
  for (const listener of beatListeners) {
    try {
      listener(event, view);
    } catch (err) {
      console.warn("[dice-dynasty] beat listener failed", err);
    }
  }
}
