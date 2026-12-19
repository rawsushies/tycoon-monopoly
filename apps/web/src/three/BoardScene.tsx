import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { advanceBoard } from "../game/boardLoad";
import type { GameState } from "@dd/engine";
import { CELL, tilePlacement, tokenOffset } from "../game/boardLayout";
import { pickableTiles, turnInfo } from "../game/selectors";
import { selectIdle, useGameStore } from "../game/store";
import { beatDuration } from "../game/view";
import { CameraRig } from "./CameraRig";
import { Dice } from "./Dice";
import { Effects } from "./Effects";
import { Atmosphere } from "./Atmosphere";
import { DPR_FLOOR, LOW_FX, PROBE_SAMPLE_S, PROBE_SKIP_S, duskFor, morningFor, probeVerdict, useQuality } from "./quality";
import { Scenery } from "./Scenery";
import { OwnerGlowPulse, Tile, TileBases, TILE_TOP } from "./Tile";
import { Celebrations } from "./Celebrations";
import { Particles } from "./Particles";
import { buildTileModels } from "./tileModels";
import { Token } from "./Token";
import { CityLife } from "./CityLife";
import { CityTraffic } from "./CityTraffic";
import { ZoneWindowGlow } from "./ZoneBuildings";
import { Districts } from "./Districts";
import { Metro } from "./Metro";
import { CityEvents } from "./CityEvents";

function BoardContents({ game, dusk }: { game: GameState; dusk: number }) {
  const view = useGameStore((s) => s.view);
  const fx = useGameStore((s) => s.fx);
  const speed = useGameStore((s) => s.speed);
  const reduced = useGameStore((s) => s.reducedMotion);
  const idle = useGameStore(selectIdle);
  const inspectTile = useGameStore((s) => s.inspectTile);
  const motion = !reduced;
  const tier = useQuality((s) => s.tier);

  const pickable = useMemo(() => {
    if (!idle) return null;
    const info = turnInfo(game);
    return info.humanTurn ? pickableTiles(game, info.legal) : null;
  }, [game, idle]);

  // Highlight the tile being inspected, or the one the current decision is about.
  const phase = game.phase;
  const focusTile =
    inspectTile ?? (idle && (phase.type === "awaitBuild" || phase.type === "awaitTakeover") ? phase.tile : null);
  const tiles = useMemo(
    () => (view ? buildTileModels(game, view, pickable, focusTile) : []),
    [game, view, pickable, focusTile],
  );

  const tileCount = game.map.tiles.length;
  const basePositions = useMemo(
    () => Array.from({ length: tileCount }, (_, i): [number, number] => {
      const p = tilePlacement(i, game.map.sideLength);
      return [p.x, p.z];
    }),
    [tileCount, game.map.sideLength],
  );

  const onPick = useCallback(
    (tile: number) => {
      const { dispatch, inspect, game: now } = useGameStore.getState();
      if (!now) return;
      const actor = now.players[now.current];
      if (pickable?.has(tile) && actor) {
        const type = now.phase.type === "awaitJetTarget" ? "jet" : "gala";
        dispatch({ type, playerId: actor.id, tile });
        return;
      }
      inspect(tile);
    },
    [pickable],
  );

  const positionOf = useCallback(
    (tile: number): [number, number] => {
      const p = tilePlacement(tile, game.map.sideLength);
      return [p.x, p.z];
    },
    [game.map.sideLength],
  );

  if (!view) return null;
  const hopMs = beatDuration({ kind: "hop", playerId: "", to: 0, teleport: false }, speed, reduced) * 0.95;
  // Bot hops run at the bot pace (see store pump) so the token lands when its beat ends.
  const botHopMs = beatDuration({ kind: "hop", playerId: "", to: 0, teleport: false }, speed, reduced, { bot: speed === "1x" }) * 0.95;
  const botJetMs = beatDuration({ kind: "hop", playerId: "", to: 0, teleport: true }, speed, reduced, { bot: speed === "1x" }) * 0.95;
  const jetMs = beatDuration({ kind: "hop", playerId: "", to: 0, teleport: true }, speed, reduced) * 0.95;
  const diceMs = beatDuration({ kind: "event", event: { type: "diceRolled", playerId: "", dice: [1, 1], doubles: false } }, speed, reduced);
  const alive = game.players.filter((p) => !view.bankrupt[p.id]);
  const current = game.players[game.current];
  const over = game.phase.type === "gameOver";
  const watchId = over ? (game.winner?.playerId ?? null) : (view.activePlayer ?? current?.id ?? null);

  return (
    <>
      <Scenery sideLength={game.map.sideLength} dusk={dusk} />
      <TileBases positions={basePositions} />
      <Districts game={game} properties={view.properties} motion={motion} />
      {tiles.map((t) => (
        <Tile key={t.index} tile={t} motion={motion} onPick={onPick} />
      ))}
      {game.players.map((p) => {
        const tile = view.positions[p.id] ?? 0;
        const mates = alive.filter((q) => (view.positions[q.id] ?? 0) === tile);
        const [ox, oz] = tokenOffset(mates.findIndex((q) => q.id === p.id), mates.length);
        const [x, z] = positionOf(tile);
        const teleport = view.teleport[p.id] ?? false;
        const active = view.activePlayer ? view.activePlayer === p.id : current?.id === p.id;
        return (
          <Token
            key={p.id}
            playerId={p.id}
            color={p.color}
            x={x + ox}
            z={z + 0.14 + oz * 0.6}
            baseY={TILE_TOP}
            travelMs={p.isBot ? (teleport ? botJetMs : botHopMs) : teleport ? jetMs : hopMs}
            teleport={teleport}
            active={active && game.phase.type !== "gameOver"}
            bankrupt={view.bankrupt[p.id] ?? false}
            napping={view.onIsland[p.id] ?? false}
            motion={motion}
            watchId={watchId}
            outline={tier >= 2}
            winner={over && game.winner?.playerId === p.id}
          />
        );
      })}
      {view.dice && <Dice values={view.dice.values} rollId={view.dice.rollId} motion={motion} durationMs={diceMs} />}
      <Effects fx={fx} positionOf={positionOf} />
      <OwnerGlowPulse motion={motion} />
      <ZoneWindowGlow />
      <CityLife tiles={tiles} />
      <CityTraffic tiles={tiles} sideLength={game.map.sideLength} />
      <Metro game={game} view={view} />
      <CityEvents game={game} view={view} tiles={tiles} />
      {tier > 0 && <Particles />}
      <Celebrations positionOf={positionOf} />
    </>
  );
}

/** Render-resolution range. Below ~2x the board turns soft on 3x phone screens; the performance fallback sheds effects, not sharpness. */
const MAX_DPR = 2.5;
const clampDpr = (want: number, floor = useQuality.getState().dprFloor) =>
  Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.max(floor, Math.round(want * 4) / 4));

/**
 * Measures frame time for the first seconds (with requestAnimationFrame, outside the render
 * loop, so no state is set from useFrame) and sheds effects early on slow devices such as
 * phones, instead of stuttering until the PerformanceMonitor catches up. Runs once per mount.
 */
function useQualityProbe(enabled: boolean, onDpr: (dpr: number) => void) {
  useEffect(() => {
    if (!enabled) return;
    const samples: number[] = [];
    let start = -1;
    let last = -1;
    let raf = 0;
    const step = (now: number) => {
      if (start < 0) start = now;
      const t = (now - start) / 1000;
      if (last >= 0 && t >= PROBE_SKIP_S && !document.hidden) samples.push(now - last);
      last = now;
      if (t < PROBE_SKIP_S + PROBE_SAMPLE_S) {
        raf = requestAnimationFrame(step);
        return;
      }
      const q = useQuality.getState();
      const v = probeVerdict(samples, q.tier);
      if (v.dprFloor !== null) q.setDprFloor(v.dprFloor);
      if (v.tier !== null) q.setTier(v.tier);
      if (v.tier !== null || v.dprFloor !== null) onDpr(clampDpr(v.dprFloor ?? DPR_FLOOR, v.dprFloor ?? DPR_FLOOR));
      if (import.meta.env.DEV) console.info(`[quality] probe median ${v.medianMs.toFixed(1)} ms, tier ${useQuality.getState().tier}`);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [enabled, onDpr]);
}

/** Marks the first painted frame (ref-free: runs once, no React state). */
function FirstFrame() {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    advanceBoard("painted");
  });
  return null;
}

/** The lazily-loaded 3D board. */
export default function BoardScene() {
  const game = useGameStore((s) => s.game);
  const round = useGameStore((s) => s.game?.round ?? 1);
  const limit = useGameStore((s) => s.game?.balance.turnLimit ?? 30);
  const setTier = useQuality((s) => s.setTier);
  const tier = useQuality((s) => s.tier);
  const [dpr, setDpr] = useState(() => (LOW_FX ? 1 : Math.min(MAX_DPR, window.devicePixelRatio || 1)));
  useQualityProbe(!LOW_FX && !!game, setDpr);
  if (!game) return null;
  const dusk = duskFor(round, limit);
  return (
    <Canvas
      className="board-canvas"
      data-testid="board-canvas"
      shadows={LOW_FX ? false : "percentage"}
      flat
      dpr={dpr}
      camera={{ fov: 34, near: 0.1, far: 200, position: [0, 12, 10] }}
      gl={{ antialias: !LOW_FX, alpha: true, powerPreference: "high-performance" }}
      onPointerMissed={() => useGameStore.getState().inspect(null)}
      onCreated={({ gl, scene }) => {
        advanceBoard("canvas");
        // Dev-only handles for checking draw calls (`gl.info.render.calls`) and the scene from the console.
        if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __ddGl: gl, __ddScene: scene });
      }}
    >
      {!LOW_FX && (
        <PerformanceMonitor
          bounds={(refresh) => (refresh > 90 ? [50, 80] : [42, 58])}
          flipflops={3}
          onChange={({ factor }) => {
            const floor = useQuality.getState().dprFloor;
            setDpr(clampDpr(floor + (MAX_DPR - floor) * factor));
          }}
          onFallback={() => {
            // Shed effects (outlines, extras, shadows), not sharpness: a 1x canvas on a ~2.5x
            // phone screen looks visibly blurry.
            setTier(1);
            setDpr(clampDpr(useQuality.getState().dprFloor));
          }}
        />
      )}
      <Atmosphere dusk={dusk} morning={morningFor(round, limit)} shadows={!LOW_FX && tier >= 2} />
      <FirstFrame />
      <CameraRig boardSpan={game.map.sideLength * CELL} />
      <BoardContents game={game} dusk={dusk} />
    </Canvas>
  );
}
