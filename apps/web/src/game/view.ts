import type { GameEvent, GameState, PlayerId, PropertyState, TileIndex } from "@dd/engine";
import { walkPath } from "./boardLayout";

/**
 * What the board *shows*. The authoritative GameState jumps straight to the result of an
 * action; the view catches up beat by beat as animations play, then is re-synced from the
 * real state once the queue drains. Game logic never reads the view.
 */
export interface BoardView {
  positions: Record<PlayerId, TileIndex>;
  cash: Record<PlayerId, number>;
  properties: Record<TileIndex, PropertyState>;
  galaTile: TileIndex | null;
  bankrupt: Record<PlayerId, boolean>;
  onIsland: Record<PlayerId, boolean>;
  dice: { values: [number, number]; rollId: number } | null;
  /** Which player is moving right now (for a little hop highlight). */
  activePlayer: PlayerId | null;
  /** Last hop was a teleport (jet / island / fortune) — tokens fly instead of hop. */
  teleport: Record<PlayerId, boolean>;
}

export type Beat =
  | { kind: "event"; event: GameEvent }
  | { kind: "hop"; playerId: PlayerId; to: TileIndex; teleport: boolean };

export function viewFromState(state: GameState, previous?: BoardView | null): BoardView {
  const positions: Record<PlayerId, TileIndex> = {};
  const cash: Record<PlayerId, number> = {};
  const bankrupt: Record<PlayerId, boolean> = {};
  const onIsland: Record<PlayerId, boolean> = {};
  for (const p of state.players) {
    positions[p.id] = p.position;
    cash[p.id] = p.cash;
    bankrupt[p.id] = p.bankrupt;
    onIsland[p.id] = p.islandTurns > 0;
  }
  return {
    positions,
    cash,
    properties: { ...state.properties },
    galaTile: state.galaTile,
    bankrupt,
    onIsland,
    dice: previous?.dice ?? (state.lastRoll ? { values: state.lastRoll, rollId: 0 } : null),
    activePlayer: null,
    teleport: previous?.teleport ?? {},
  };
}

/** Expand engine events into animation beats (a walk becomes one hop per tile). */
export function planBeats(events: GameEvent[], tileCount: number): Beat[] {
  const beats: Beat[] = [];
  for (const event of events) {
    if (event.type === "moved") {
      if (event.teleport || event.steps === 0) {
        beats.push({ kind: "hop", playerId: event.playerId, to: event.to, teleport: true });
      } else {
        const path = walkPath(event.from, event.steps, tileCount);
        // Guard against an engine whose `to` disagrees with from+steps: trust `to`.
        if (path[path.length - 1] !== event.to) path.push(event.to);
        for (const to of path) beats.push({ kind: "hop", playerId: event.playerId, to, teleport: false });
      }
      beats.push({ kind: "event", event });
    } else {
      beats.push({ kind: "event", event });
    }
  }
  return beats;
}

const withZone = (prop: PropertyState, zone: PropertyState["zone"]): PropertyState => (zone ? { ...prop, zone } : prop);

const addCash = (cash: Record<PlayerId, number>, id: PlayerId, delta: number) => {
  cash[id] = (cash[id] ?? 0) + delta;
};

/** Pure: apply one beat to the view. */
export function applyBeat(view: BoardView, beat: Beat, islandTile: TileIndex | null): BoardView {
  if (beat.kind === "hop") {
    return {
      ...view,
      positions: { ...view.positions, [beat.playerId]: beat.to },
      teleport: { ...view.teleport, [beat.playerId]: beat.teleport },
      activePlayer: beat.playerId,
    };
  }
  const e = beat.event;
  const cash = { ...view.cash };
  switch (e.type) {
    case "diceRolled":
      return {
        ...view,
        dice: { values: e.dice, rollId: (view.dice?.rollId ?? 0) + 1 },
        activePlayer: e.playerId,
      };
    case "salaryPaid":
      addCash(cash, e.playerId, e.amount);
      return { ...view, cash };
    case "propertyBought":
      addCash(cash, e.playerId, -e.cost);
      return {
        ...view,
        cash,
        properties: { ...view.properties, [e.tile]: withZone({ owner: e.playerId, level: 0, value: e.cost }, view.properties[e.tile]?.zone) },
      };
    case "built": {
      addCash(cash, e.playerId, -e.cost);
      const prev = view.properties[e.tile];
      const value = (prev?.value ?? 0) + e.cost;
      return {
        ...view,
        cash,
        properties: { ...view.properties, [e.tile]: withZone({ owner: e.playerId, level: e.level, value }, prev?.zone) },
      };
    }
    case "zoned": {
      // Fires before propertyBought/built: remember the zone so the next beat keeps it.
      const prev = view.properties[e.tile] ?? { owner: e.playerId, level: 0, value: 0 };
      return { ...view, properties: { ...view.properties, [e.tile]: { ...prev, zone: e.zone } } };
    }
    case "rezoned": {
      addCash(cash, e.playerId, -e.cost);
      const prev = view.properties[e.tile];
      if (!prev) return { ...view, cash };
      return { ...view, cash, properties: { ...view.properties, [e.tile]: { ...prev, zone: e.to } } };
    }
    case "cityIncome":
      // A council grant is paid on top of `net` (it is already in the engine's cash).
      addCash(cash, e.playerId, e.net + (e.grant ?? 0));
      return { ...view, cash };
    case "tollPaid":
      addCash(cash, e.from, -e.amount);
      addCash(cash, e.to, e.amount);
      return { ...view, cash };
    case "takenOver": {
      addCash(cash, e.playerId, -e.price);
      addCash(cash, e.from, e.price);
      const prev = view.properties[e.tile];
      const prop: PropertyState = prev ? { ...prev, owner: e.playerId } : { owner: e.playerId, level: 0, value: 0 };
      return { ...view, cash, properties: { ...view.properties, [e.tile]: prop } };
    }
    case "taxPaid":
      addCash(cash, e.playerId, -e.amount);
      return { ...view, cash };
    case "cashChanged":
      addCash(cash, e.playerId, e.delta);
      return { ...view, cash };
    case "sentToIsland":
      return {
        ...view,
        positions: islandTile === null ? view.positions : { ...view.positions, [e.playerId]: islandTile },
        teleport: { ...view.teleport, [e.playerId]: true },
        onIsland: { ...view.onIsland, [e.playerId]: true },
      };
    case "leftIsland":
      return { ...view, onIsland: { ...view.onIsland, [e.playerId]: false } };
    case "galaMoved":
      return { ...view, galaTile: e.tile };
    case "propertySold": {
      addCash(cash, e.playerId, e.amount);
      const properties = { ...view.properties };
      delete properties[e.tile];
      return { ...view, cash, properties, galaTile: view.galaTile === e.tile ? null : view.galaTile };
    }
    case "playerBankrupt": {
      const properties: Record<TileIndex, PropertyState> = {};
      for (const [tile, prop] of Object.entries(view.properties)) {
        if (prop.owner !== e.playerId) properties[Number(tile)] = prop;
      }
      const left = cash[e.playerId] ?? 0;
      if (e.creditor) addCash(cash, e.creditor, Math.max(0, left));
      cash[e.playerId] = 0;
      return { ...view, cash, properties, bankrupt: { ...view.bankrupt, [e.playerId]: true } };
    }
    case "turnEnded":
      return { ...view, activePlayer: null };
    default:
      return view;
  }
}

export type Speed = "1x" | "2x" | "skip";

const BASE_MS: Partial<Record<GameEvent["type"] | "hop" | "teleport", number>> = {
  hop: 230,
  teleport: 700,
  diceRolled: 1000,
  salaryPaid: 450,
  propertyBought: 450,
  built: 550,
  tollPaid: 750,
  takenOver: 1000,
  taxPaid: 550,
  fortuneDrawn: 1500,
  cashChanged: 300,
  sentToIsland: 750,
  leftIsland: 300,
  galaMoved: 700,
  propertySold: 400,
  playerBankrupt: 1100,
  turnStarted: 120,
  turnEnded: 120,
  gameOver: 600,
  zoned: 350,
  rezoned: 1000,
  cityIncome: 650,
};

/** At 1x, a bot's beats (hops, holds) play this much faster than the human's: watching should not drag. */
export const BOT_PACE_1X = 0.75;
/** A repeat `built` on the same tile (one step of a multi-level build) holds this long at 1x. */
const BUILT_REPEAT_MS = 260;

export interface BeatPace {
  /** The beat belongs to a bot's turn. */
  bot?: boolean;
  /** The beat repeats the previous one (another level of the same build). */
  repeat?: boolean;
}

/** How long a beat holds the queue, in ms. 0 means apply immediately. */
export function beatDuration(beat: Beat, speed: Speed, reducedMotion: boolean, pace: BeatPace = {}): number {
  if (speed === "skip") return 0;
  if (beat.kind === "event" && beat.event.type === "cityIncome" && beat.event.parcels.length === 0 && !beat.event.grant) return 0;
  const key = beat.kind === "hop" ? (beat.teleport ? "teleport" : "hop") : beat.event.type;
  let ms = BASE_MS[key] ?? 0;
  if (pace.repeat && key === "built") ms = Math.min(ms, BUILT_REPEAT_MS);
  // Dice keep one tempo: the 3D dice animation is shared by every seat.
  if (pace.bot && key !== "diceRolled") ms *= BOT_PACE_1X;
  if (reducedMotion) ms = Math.min(ms, beat.kind === "hop" ? 60 : 450);
  return speed === "2x" ? ms / 2 : ms;
}

/** Whose turn a beat belongs to, for pacing. */
export function beatActor(beat: Beat): PlayerId | null {
  if (beat.kind === "hop") return beat.playerId;
  const e = beat.event as { playerId?: PlayerId };
  return typeof e.playerId === "string" ? e.playerId : null;
}

/** `beat` is another level of the build `prev` just showed. */
export function isRepeatBuild(beat: Beat, prev: Beat | null): boolean {
  return beat.kind === "event" && beat.event.type === "built" && prev?.kind === "event" && prev.event.type === "built" && prev.event.tile === beat.event.tile;
}
