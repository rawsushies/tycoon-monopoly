import { useCallback, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import type { GameState } from "@dd/engine";
import { CELL, tilePlacement, tokenOffset } from "../game/boardLayout";
import { pickableTiles, turnInfo } from "../game/selectors";
import { selectIdle, useGameStore } from "../game/store";
import { beatDuration } from "../game/view";
import { CameraRig } from "./CameraRig";
import { Dice } from "./Dice";
import { Effects } from "./Effects";
import { Scenery } from "./Scenery";
import { Tile, TILE_TOP } from "./Tile";
import { buildTileModels } from "./tileModels";
import { Token } from "./Token";

/**
 * Cheap rendering (no shadows, 1x DPR, no MSAA) for automated browsers and `?lowfx`.
 * CI runners have no GPU, and software WebGL at full quality is too slow to play a match.
 */
const LOW_FX =
  typeof window !== "undefined" &&
  (navigator.webdriver || new URLSearchParams(window.location.search).has("lowfx"));

function Lights() {
  return (
    <>
      <hemisphereLight args={["#ffffff", "#ffe2c4", 1.25]} />
      <ambientLight intensity={0.25} />
      <directionalLight
        position={[6, 12, 7]}
        intensity={1.35}
        color="#fff6ea"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-bias={-0.0004}
        shadow-radius={6}
      />
      <directionalLight position={[-6, 5, -4]} intensity={0.35} color="#dfe9ff" />
    </>
  );
}

function BoardContents({ game }: { game: GameState }) {
  const view = useGameStore((s) => s.view);
  const fx = useGameStore((s) => s.fx);
  const speed = useGameStore((s) => s.speed);
  const reduced = useGameStore((s) => s.reducedMotion);
  const idle = useGameStore(selectIdle);
  const inspectTile = useGameStore((s) => s.inspectTile);
  const motion = !reduced;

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

  return (
    <>
      <Scenery sideLength={game.map.sideLength} />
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
          />
        );
      })}
      {view.dice && <Dice values={view.dice.values} rollId={view.dice.rollId} motion={motion} durationMs={diceMs} />}
      <Effects fx={fx} positionOf={positionOf} />
    </>
  );
}

/** The lazily-loaded 3D board. */
export default function BoardScene() {
  const game = useGameStore((s) => s.game);
  if (!game) return null;
  return (
    <Canvas
      className="board-canvas"
      data-testid="board-canvas"
      shadows={LOW_FX ? false : "percentage"}
      flat
      dpr={LOW_FX ? 1 : [1, 2]}
      camera={{ fov: 34, near: 0.1, far: 200, position: [0, 12, 10] }}
      gl={{ antialias: !LOW_FX, alpha: true }}
      onPointerMissed={() => useGameStore.getState().inspect(null)}
    >
      <Lights />
      <CameraRig boardSpan={game.map.sideLength * CELL} />
      <BoardContents game={game} />
    </Canvas>
  );
}
