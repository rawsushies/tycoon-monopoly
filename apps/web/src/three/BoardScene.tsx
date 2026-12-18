import { useCallback, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import type { GameState } from "@dd/engine";
import { CELL, tilePlacement, tokenOffset } from "../game/boardLayout";
import { pickableTiles, turnInfo } from "../game/selectors";
import { selectIdle, useGameStore } from "../game/store";
import { beatDuration } from "../game/view";
import { CameraRig } from "./CameraRig";
import { Dice } from "./Dice";
import { Effects } from "./Effects";
import { Atmosphere } from "./Atmosphere";
import { LOW_FX, duskFor, morningFor, useQuality } from "./quality";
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
            travelMs={teleport ? jetMs : hopMs}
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
      {tier > 0 && <Particles />}
      <Celebrations positionOf={positionOf} />
    </>
  );
}

/** Render-resolution range. Below ~1.5x the board turns soft on high-density phone screens. */
const MIN_DPR = 1.5;
const MAX_DPR = 2;
const clampDpr = (want: number) =>
  Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.max(MIN_DPR, Math.round(want * 4) / 4));

/** The lazily-loaded 3D board. */
export default function BoardScene() {
  const game = useGameStore((s) => s.game);
  const round = useGameStore((s) => s.game?.round ?? 1);
  const limit = useGameStore((s) => s.game?.balance.turnLimit ?? 30);
  const setTier = useQuality((s) => s.setTier);
  const tier = useQuality((s) => s.tier);
  const [dpr, setDpr] = useState(() => (LOW_FX ? 1 : Math.min(MAX_DPR, window.devicePixelRatio || 1)));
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
        // Dev-only handles for checking draw calls (`gl.info.render.calls`) and the scene from the console.
        if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __ddGl: gl, __ddScene: scene });
      }}
    >
      {!LOW_FX && (
        <PerformanceMonitor
          bounds={(refresh) => (refresh > 90 ? [50, 80] : [42, 58])}
          flipflops={3}
          onChange={({ factor }) => setDpr(clampDpr(MIN_DPR + (MAX_DPR - MIN_DPR) * factor))}
          onFallback={() => {
            // Shed effects (outlines, extras, shadows), not sharpness: a 1x canvas on a ~2.5x
            // phone screen looks visibly blurry.
            setTier(1);
            setDpr(clampDpr(MIN_DPR));
          }}
        />
      )}
      <Atmosphere dusk={dusk} morning={morningFor(round, limit)} shadows={!LOW_FX && tier >= 2} />
      <CameraRig boardSpan={game.map.sideLength * CELL} />
      <BoardContents game={game} dusk={dusk} />
    </Canvas>
  );
}
