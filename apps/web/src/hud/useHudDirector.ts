import { useEffect, useRef } from "react";
import type { GameEvent, GameState, PlayerId, Zone } from "@dd/engine";
import { onBeatShown } from "../game/fx";
import { cityStatsOf, metropolisTarget } from "../game/city";
import { winReasonTitle } from "../game/labels";
import { selectIdle, useGameStore } from "../game/store";
import { useHudStore } from "./hudStore";
import { personalityFor, pickQuip, QUIP_MOOD, QuipLimiter, type QuipKind, type QuipPriority } from "./lib/quips";
import { isBigToll, recordEvent } from "./lib/stats";
import { voiceLine, type VoiceMove } from "./lib/voice";
import { personalityOfPlayer } from "../game/engineAdapter";
import { detectThreats, newThreats, type Threat } from "./lib/threats";

declare global {
  interface Window {
    /** Dev-only handles for screenshots and poking at the HUD from the console. */
    __ddDev?: { game: typeof useGameStore; hud: typeof useHudStore };
  }
}

if (import.meta.env.DEV && typeof window !== "undefined") window.__ddDev = { game: useGameStore, hud: useHudStore };

const playerOf = (g: GameState, id: PlayerId) => g.players.find((p) => p.id === id);

/**
 * Turns the stream of presented engine events (and state changes) into HUD juice: turn
 * banners, big-moment stamps, monopoly warnings, bot speech bubbles, luck counters and
 * match stats. Purely presentational: nothing here ever dispatches game actions.
 */
export function useHudDirector(): void {
  const game = useGameStore((s) => s.game);
  const idle = useGameStore(selectIdle);
  const limiter = useRef(new QuipLimiter());
  const counters = useRef(new Map<string, number>());
  const lastTurnKey = useRef<string | null>(null);
  const prevThreats = useRef<Threat[] | null>(null);
  const matchRef = useRef<{ seed: number; round: number } | null>(null);
  const metroWarned = useRef(new Set<string>());

  // New match (or Play again / fixture): wipe all HUD memory.
  useEffect(() => {
    if (!game) return;
    const prev = matchRef.current;
    if (!prev || prev.seed !== game.seed || game.round < prev.round) {
      useHudStore.getState().reset();
      limiter.current.reset();
      counters.current.clear();
      lastTurnKey.current = null;
      prevThreats.current = null;
      metroWarned.current.clear();
    }
    matchRef.current = { seed: game.seed, round: game.round };
  }, [game]);

  // Event-driven juice, fired as each beat is shown on the board.
  useEffect(() => {
    const speak = (g: GameState, playerId: PlayerId, kind: QuipKind, priority: QuipPriority) => {
      const player = playerOf(g, playerId);
      if (!player?.isBot) return;
      if (!limiter.current.allow(performance.now(), playerId, kind, priority)) return;
      const botIndex = g.players.filter((p) => p.isBot).findIndex((p) => p.id === playerId);
      const key = `${playerId}:${kind}`;
      const n = counters.current.get(key) ?? 0;
      counters.current.set(key, n + 1);
      useHudStore.getState().say(playerId, pickQuip(personalityFor(player.name, botIndex), kind, n + botIndex), QUIP_MOOD[kind]);
    };
    /** A bot explains its own city move, in character (rate-limited like other quips). */
    const explain = (g: GameState, playerId: PlayerId, move: VoiceMove, tile: number, zone: Zone | null, priority: QuipPriority): boolean => {
      const player = playerOf(g, playerId);
      if (!player?.isBot) return false;
      if (!limiter.current.allow(performance.now(), playerId, `voice:${move}`, priority)) return false;
      const def = g.map.tiles[tile];
      const group = def?.kind === "city" ? g.map.groups.find((gr) => gr.id === def.group) : undefined;
      const key = `${playerId}:voice:${move}`;
      const n = counters.current.get(key) ?? 0;
      counters.current.set(key, n + 1);
      const text = voiceLine(personalityOfPlayer(g, playerId), move, zone, group?.name ?? def?.name ?? "this block", n + tile);
      useHudStore.getState().say(playerId, text, move === "takeover" ? "smug" : "happy");
      return true;
    };
    /** One other bot reacts to something a rival did. */
    const witness = (g: GameState, except: PlayerId[], kind: QuipKind, priority: QuipPriority) => {
      const other = g.players.find((p) => p.isBot && !p.bankrupt && !except.includes(p.id));
      if (other) speak(g, other.id, kind, priority);
    };

    return onBeatShown((event: GameEvent) => {
      const { game: g, speed } = useGameStore.getState();
      if (!g) return;
      const hud = useHudStore.getState();
      hud.setStats(recordEvent(hud.stats, event, g.balance.landmarkLevel));
      const quiet = speed === "skip";
      const name = (id: PlayerId) => playerOf(g, id)?.name ?? "Someone";
      const colorOf = (id: PlayerId) => playerOf(g, id)?.color ?? "#a76bff";

      switch (event.type) {
        case "luckUsed":
          hud.setLuck(event.playerId, event.remaining);
          if (!quiet) speak(g, event.playerId, "luck", "low");
          break;
        case "propertyBought":
          if (!quiet) speak(g, event.playerId, "buy", "low");
          break;
        case "built":
          if (event.level >= g.balance.landmarkLevel && !quiet) {
            hud.showMoment(
              { kind: "landmark", title: "LANDMARK!", subtitle: `${name(event.playerId)} built ${g.map.tiles[event.tile]?.name ?? "a landmark"}`, color: colorOf(event.playerId) },
              1900,
            );
            speak(g, event.playerId, "landmark", "high");
            witness(g, [event.playerId], "rivalLandmark", "low");
          }
          break;
        case "tollPaid":
          if (!quiet && isBigToll(event.amount, g)) {
            if (playerOf(g, event.to)?.isBot) speak(g, event.to, "gloat", "normal");
            else speak(g, event.from, "ouch", "normal");
          }
          break;
        case "takenOver":
          if (!quiet) {
            hud.showMoment(
              { kind: "takeover", title: "MINE!", subtitle: `${name(event.playerId)} took ${g.map.tiles[event.tile]?.name ?? "it"} from ${name(event.from)}`, color: colorOf(event.playerId) },
              1900,
            );
            if (!explain(g, event.playerId, "takeover", event.tile, g.properties[event.tile]?.zone ?? null, "high")) speak(g, event.playerId, "takeoverWin", "high");
            speak(g, event.from, "takeoverLose", "high");
          }
          break;
        case "playerBankrupt":
          if (!quiet) {
            hud.showMoment({ kind: "bankrupt", title: "BANKRUPT!", subtitle: `${name(event.playerId)} ran out of coins`, color: colorOf(event.playerId) }, 2100);
            speak(g, event.playerId, "bust", "high");
            if (event.creditor) speak(g, event.creditor, "bustWitness", "high");
            else witness(g, [event.playerId], "bustWitness", "normal");
          }
          break;
        case "zoned":
          if (!quiet) explain(g, event.playerId, "zone", event.tile, event.zone, "low");
          break;
        case "rezoned":
          if (!quiet) explain(g, event.playerId, "rezone", event.tile, event.to, "normal");
          break;
        case "sentToIsland":
          if (!quiet) speak(g, event.playerId, "island", "low");
          break;
        default:
          break;
      }
    });
  }, []);

  // Idle luck overrides fall back to the engine's numbers.
  useEffect(() => {
    if (idle) useHudStore.getState().clearLuck();
  }, [idle, game]);

  // "Your turn!" / "Mochi's turn" banner, once per turn, after animations settle.
  useEffect(() => {
    // Only when the actor is about to roll: after doubles the buy/sell choice comes first, and
    // a "Roll again!" banner over a build or liquidation panel reads as the wrong instruction.
    if (!game || !idle || game.phase.type !== "awaitRoll") return;
    const actor = game.players[game.current];
    if (!actor) return;
    const key = `${game.seed}:${game.round}:${game.current}:${game.extraRoll ? 1 : 0}`;
    if (lastTurnKey.current === key) return;
    lastTurnKey.current = key;
    const speed = useGameStore.getState().speed;
    if (actor.isBot && speed === "skip") return;
    const botIndex = game.players.filter((p) => p.isBot).findIndex((p) => p.id === actor.id);
    const doubles = game.extraRoll;
    useHudStore.getState().showBanner(
      {
        playerId: actor.id,
        name: actor.isBot ? `${actor.name}'s turn` : doubles ? "Doubles!" : "Your turn!",
        color: actor.color,
        isHuman: !actor.isBot,
        variant: doubles ? "doubles" : "turn",
        tagline: doubles ? (actor.isBot ? `${actor.name} rolls again` : "Roll again!") : actor.isBot ? personalityFor(actor.name, botIndex).title : "Roll the dice!",
      },
      actor.isBot ? (speed === "2x" ? 700 : 1100) : 1500,
    );
  }, [game, idle]);

  // Metropolis race: warn once when someone's city passes 80% of the target population.
  useEffect(() => {
    if (!game || !idle || game.phase.type === "gameOver") return;
    const target = metropolisTarget(game);
    if (!target || useGameStore.getState().speed === "skip") return;
    for (const p of game.players) {
      if (p.bankrupt || metroWarned.current.has(p.id)) continue;
      const pop = cityStatsOf(game, p.id)?.population ?? 0;
      if (pop < target * 0.8) continue;
      metroWarned.current.add(p.id);
      useHudStore.getState().showMoment(
        p.isBot
          ? { kind: "threat", title: "BOOMTOWN!", subtitle: `${p.name}'s city has ${pop} of ${target} residents!`, color: p.color }
          : { kind: "threat", title: "ALMOST A METROPOLIS!", subtitle: `${pop} of ${target} residents. Keep building homes!`, color: p.color },
        2600,
      );
      break;
    }
  }, [game, idle]);

  // Monopoly threats: recompute whenever the board settles; announce new ones once.
  useEffect(() => {
    if (!game || !idle) return;
    const threats = detectThreats(game);
    const prev = prevThreats.current;
    prevThreats.current = threats;
    useHudStore.getState().setThreats(threats);
    if (!prev || useGameStore.getState().speed === "skip") return;
    const fresh = newThreats(prev, threats)[0];
    if (!fresh) return;
    const player = playerOf(game, fresh.playerId);
    if (!player) return;
    const goal = winReasonTitle(fresh.reason);
    useHudStore.getState().showMoment(
      player.isBot
        ? { kind: "threat", title: "WATCH OUT!", subtitle: `${player.name} is one ${fresh.noun} from ${goal}!`, color: player.color }
        : { kind: "threat", title: "SO CLOSE!", subtitle: `One ${fresh.noun} from ${goal}. Go get it!`, color: player.color },
      2600,
    );
    const other = game.players.find((p) => p.isBot && !p.bankrupt && p.id !== fresh.playerId);
    if (other && limiter.current.allow(performance.now(), other.id, "threat", "normal")) {
      const botIndex = game.players.filter((p) => p.isBot).findIndex((p) => p.id === other.id);
      useHudStore.getState().say(other.id, pickQuip(personalityFor(other.name, botIndex), "threat", fresh.missingTile), QUIP_MOOD.threat);
    }
  }, [game, idle]);
}
