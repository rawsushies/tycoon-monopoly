/**
 * Test-only fixtures (not exported from the package index). Lets tests build targeted
 * states and script dice by searching for an RNG state that produces the wanted values.
 */
import { fortuneDeck } from "@dd/content";
import { testBalance, testMap } from "@dd/content/testing";
import { applyAction, createGame } from "./engine";
import { nextInt } from "./rng";
import type { Action, BalanceConfig, FortuneCard, GameEvent, GameState, PlayerId, PropertyState } from "./types";

export const IDS = ["a", "b", "c", "d"] as const;

export function game(
  players = 2,
  opts: { seed?: number; balance?: Partial<BalanceConfig>; deck?: FortuneCard[] } = {},
): GameState {
  return createGame({
    seed: opts.seed ?? 1,
    map: testMap,
    balance: { ...testBalance, ...opts.balance },
    fortuneDeck: opts.deck ?? fortuneDeck,
    players: IDS.slice(0, players).map((id) => ({ id, name: id.toUpperCase(), color: "#000", isBot: false })),
  });
}

/** Copy `s` (static content shared) and let `f` edit the copy. */
export function patch(s: GameState, f: (d: GameState) => void): GameState {
  const d: GameState = {
    ...s,
    players: s.players.map((p) => ({ ...p })),
    properties: Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, { ...v }])),
  };
  f(d);
  return d;
}

/** RNG state whose successive `nextInt(1..6)` draws are exactly `dice`. */
export function rngForDice(...dice: number[]): number {
  for (let seed = 0; seed < 50_000_000; seed++) {
    let r = seed;
    let ok = true;
    for (const want of dice) {
      const n = nextInt(r, 1, 6);
      r = n.rng;
      if (n.value !== want) {
        ok = false;
        break;
      }
    }
    if (ok) return seed;
  }
  throw new Error("no rng found");
}

/** Shorthand: place the current player, script the dice. */
export function setup(
  s: GameState,
  opts: { at?: number; dice?: number[]; cash?: number; who?: number; props?: Record<number, Partial<PropertyState> & { owner: PlayerId }> },
): GameState {
  return patch(s, (d) => {
    if (opts.who !== undefined) d.current = opts.who;
    const p = d.players[d.current]!;
    if (opts.at !== undefined) p.position = opts.at;
    if (opts.cash !== undefined) p.cash = opts.cash;
    if (opts.dice) d.rng = rngForDice(...opts.dice);
    for (const [tile, prop] of Object.entries(opts.props ?? {})) d.properties[Number(tile)] = { level: 0, value: 100_000, ...prop };
  });
}

export function act(s: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const r = applyAction(s, action);
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return { state: r.state, events: r.events };
}

export function roll(s: GameState) {
  return act(s, { type: "roll", playerId: s.players[s.current]!.id });
}

export function types(events: GameEvent[]): string[] {
  return events.map((e) => e.type);
}

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

export const card = (effect: FortuneCard["effect"]): FortuneCard[] => [{ id: "t", title: "T", text: "T", effect }];
