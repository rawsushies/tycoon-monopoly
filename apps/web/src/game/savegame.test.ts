import { describe, expect, it } from "vitest";
import type { GameState } from "@dd/engine";
import { applyAction, chooseBotAction, createMatch } from "./engineAdapter";
import { recordHistory, type HistoryPoint } from "./history";
import { newRecord, parseSave, replaySave, serializeSave, type SaveRecord } from "./savegame";
import { playersFromSetup } from "./setup";

/** Plays `steps` bot actions (every seat driven by a bot) and records them. */
function playSome(seed: number, steps: number): { state: GameState; record: SaveRecord } {
  const players = playersFromSetup({ playerName: "Ada", bots: ["normal", "hard", "easy"], seed: "", perk: "patron" }, seed);
  let state = createMatch(seed, players);
  const record = newRecord(state, state.map.id);
  for (let i = 0; i < steps && state.phase.type !== "gameOver"; i++) {
    const action = chooseBotAction(state, state.players[state.current]?.botLevel ?? "normal");
    const result = applyAction(state, action);
    if (!result.ok) throw new Error(result.error);
    record.actions.push(action);
    state = result.state;
  }
  return { state, record };
}

const players = (s: GameState) => s.players.map((p) => p.perk);

const parseOk = (text: string) => {
  const parsed = parseSave(text);
  if (!parsed?.ok) throw new Error("expected a valid save");
  return parsed.save;
};

describe("save & resume", () => {
  it("replaying the stored actions rebuilds the identical state", () => {
    const { state, record } = playSome(11, 60);
    expect(state.phase.type).not.toBe("gameOver");
    const text = serializeSave(record, state);
    const result = replaySave(parseOk(text));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state).toEqual(state);
    expect(result.state.players.map((p) => p.perk)).toEqual(players(state));
    expect(result.state.players[0]!.perk).toBe("patron");
    expect(result.record.actions).toHaveLength(record.actions.length);
  });

  it("rebuilds the per-round history while replaying", () => {
    const { state, record } = playSome(3, 60);
    let history: HistoryPoint[] = [];
    replaySave(parseOk(serializeSave(record, state)), (s) => (history = recordHistory(history, s)));
    expect(history[0]?.round).toBe(1);
    expect(history[history.length - 1]?.round).toBe(state.round);
    expect(history.map((h) => h.round)).toEqual([...new Set(history.map((h) => h.round))]);
    expect(Object.keys(history[0]!.worth)).toHaveLength(state.players.length);
  });

  it("returns null when nothing is stored", () => {
    expect(parseSave(null)).toBeNull();
  });

  it("rejects corrupt, foreign-version and different-rules saves", () => {
    const { state, record } = playSome(5, 30);
    const good = JSON.parse(serializeSave(record, state)) as Record<string, unknown>;
    expect(parseSave("{not json")).toEqual({ ok: false, error: "unreadable" });
    expect(parseSave(JSON.stringify({ ...good, v: 0 }))?.ok).toBe(false);
    expect(parseSave(JSON.stringify({ ...good, balance: "default:other" }))?.ok).toBe(false);
    expect(parseSave(JSON.stringify({ ...good, mapId: "nowhere" }))?.ok).toBe(false);
    expect(parseSave(JSON.stringify({ ...good, actions: "x" }))?.ok).toBe(false);
  });

  it("rejects a replay that does not end where the save says", () => {
    const { state, record } = playSome(5, 40);
    const tampered = JSON.parse(serializeSave(record, state)) as { check: { cash: number[] } };
    tampered.check.cash[0] = (tampered.check.cash[0] ?? 0) + 1;
    const result = replaySave(parseOk(JSON.stringify(tampered)));
    expect(result).toEqual({ ok: false, error: "replay diverged" });
  });

  it("rejects an illegal action in the log", () => {
    const { state, record } = playSome(5, 10);
    const bad = { ...record, actions: [...record.actions, { type: "declareBankruptcy", playerId: "p9" }] } as SaveRecord;
    const result = replaySave(parseOk(serializeSave(bad, state)));
    expect(result.ok).toBe(false);
  });
});
