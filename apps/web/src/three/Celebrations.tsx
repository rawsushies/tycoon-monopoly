import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, CanvasTexture, Vector3, type Mesh, type MeshBasicMaterial } from "three";
import type { GameEvent } from "@dd/engine";
import { onBeatShown } from "../game/fx";
import { useGameStore } from "../game/store";
import type { BoardView } from "../game/view";
import { burst } from "./Particles";
import { PALETTE } from "./palette";
import { addTrauma, cameraFx, nowS, react, tokenRegistry, useQuality } from "./quality";
import { TILE_TOP } from "./Tile";
import { CONSTRUCT_S, constructionMarks } from "./Scaffold";

interface Beam {
  id: number;
  x: number;
  z: number;
  color: string;
  born: number;
}

let beamId = 1;

function beamTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.55, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,1)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 128);
  }
  return new CanvasTexture(c);
}

const BEAM_S = 2.2;

/** Landmark moment: a column of light shooting up with a shockwave ring at its foot. */
function LightBeam({ beam, alpha }: { beam: Beam; alpha: CanvasTexture }) {
  const column = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  useFrame(() => {
    const t = Math.min(1, (nowS() - beam.born) / BEAM_S);
    const c = column.current;
    if (c) {
      const grow = Math.min(1, t / 0.15);
      c.scale.set(1 - t * 0.5, grow, 1 - t * 0.5);
      (c.material as MeshBasicMaterial).opacity = 0.85 * (1 - t) * grow;
    }
    const r = ring.current;
    if (r) {
      const k = Math.min(1, t / 0.5);
      r.scale.setScalar(0.3 + k * 2.4);
      (r.material as MeshBasicMaterial).opacity = 0.9 * (1 - k);
    }
  });
  return (
    <group position={[beam.x, TILE_TOP, beam.z]}>
      <mesh ref={column} position={[0, 3, 0]} renderOrder={4} raycast={() => null}>
        <cylinderGeometry args={[0.32, 0.5, 6, 20, 1, true]} />
        <meshBasicMaterial color={beam.color} alphaMap={alpha} transparent depthWrite={false} blending={AdditiveBlending} side={2} toneMapped={false} />
      </mesh>
      <mesh ref={ring} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4} raycast={() => null}>
        <ringGeometry args={[0.4, 0.5, 40]} />
        <meshBasicMaterial color="#fff6c8" transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Game over: fireworks popping over the island in the players' colours. */
function Fireworks({ colors }: { colors: string[] }) {
  const next = useRef(0);
  const i = useRef(0);
  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    if (now < next.current) return;
    next.current = now + 0.35 + Math.random() * 0.4;
    const color = colors[i.current++ % colors.length] ?? PALETTE.gold;
    burst.firework((Math.random() - 0.5) * 7, 2.6 + Math.random() * 1.8, (Math.random() - 0.5) * 6 - 0.5, color);
    if (i.current % 3 === 0) burst.confetti((Math.random() - 0.5) * 6, 3.2, (Math.random() - 0.5) * 5, 18, undefined, 0.6);
  });
  return null;
}

/** Juice scheduled for later (seconds on the performance clock), e.g. after construction. */
const queued: { at: number; run: () => void }[] = [];
function later(delayS: number, run: () => void) {
  queued.push({ at: nowS() + delayS, run });
}
function LaterRunner() {
  useFrame(() => {
    if (queued.length === 0) return;
    const t = nowS();
    for (let i = queued.length - 1; i >= 0; i--) {
      const q = queued[i];
      if (q && q.at <= t) {
        queued.splice(i, 1);
        q.run();
      }
    }
  });
  return null;
}

const _a = new Vector3();
const _b = new Vector3();

/**
 * Listens to the presentation beat bus and turns big moments into juice: confetti,
 * coin streams, light beams, smoke, token reactions and camera nudges.
 */
export function Celebrations({ positionOf }: { positionOf: (tile: number) => [number, number] }) {
  const tier = useQuality((s) => s.tier);
  const reduced = useGameStore((s) => s.reducedMotion);
  const over = useGameStore((s) => s.game?.phase.type === "gameOver");
  const colors = useGameStore((s) => s.game?.players.map((p) => p.color).join(",") ?? "");
  const [beams, setBeams] = useState<Beam[]>([]);
  const alpha = useMemo(() => beamTexture(), []);
  const posRef = useRef(positionOf);
  useEffect(() => {
    posRef.current = positionOf;
  }, [positionOf]);

  useEffect(() => {
    const colorOf = (id: string) => useGameStore.getState().game?.players.find((p) => p.id === id)?.color ?? PALETTE.gold;
    const tokenPos = (id: string, out: Vector3, view: BoardView): Vector3 => {
      const obj = tokenRegistry.get(id);
      if (obj) return obj.getWorldPosition(out).setY(TILE_TOP + 0.45);
      const [x, z] = posRef.current(view.positions[id] ?? 0);
      return out.set(x, TILE_TOP + 0.45, z);
    };
    const tilePos = (tile: number, out: Vector3, y = TILE_TOP + 0.5) => {
      const [x, z] = posRef.current(tile);
      return out.set(x, y, z);
    };

    const isHuman = (id: string) => useGameStore.getState().game?.players.find((p) => p.id === id)?.isBot === false;
    const focusOn = (x: number, z: number) => {
      cameraFx.focus = { x, z, until: nowS() + 1.4, zoom: 0.74 };
    };
    const handle = (e: GameEvent, view: BoardView) => {
      const { speed, game } = useGameStore.getState();
      if (speed === "skip" || !game) return;
      const fx = useQuality.getState().tier > 0;
      const calm = useGameStore.getState().reducedMotion;
      const n = (count: number) => (fx ? Math.round(count * (calm ? 0.4 : 1)) : 0);
      const startCash = game.balance.startingCash || 1;
      switch (e.type) {
        case "propertyBought": {
          react(e.playerId, "cheer");
          tilePos(e.tile, _a);
          burst.confetti(_a.x, _a.y, _a.z, n(22), [colorOf(e.playerId), "#ffffff", PALETTE.gold], 0.8);
          break;
        }
        case "built": {
          tilePos(e.tile, _a);
          const { x, y, z } = _a;
          // The lot shows scaffolding first (Building), so the cheer lands when it pops.
          const wait = calm ? 0 : CONSTRUCT_S;
          if (!calm) constructionMarks.set(e.tile, nowS());
          burst.smoke(x, TILE_TOP + 0.05, z, n(6), "#efe3d0");
          if (e.level >= 4) {
            const color = colorOf(e.playerId);
            if (!calm) cameraFx.focus = { x, z, until: nowS() + 1.5 + wait, zoom: 0.78 };
            later(wait, () => {
              react(e.playerId, "bigCheer");
              burst.confetti(x, y + 0.6, z, n(120), undefined, 1.3);
              burst.sparkle(x, y, z, n(30));
              if (fx) setBeams((b) => [...b.filter((q) => nowS() - q.born < BEAM_S), { id: beamId++, x, z, color: "#ffe27a", born: nowS() }]);
              addTrauma(0.35);
            });
            // Landmark fireworks over the parcel (not with reduced motion).
            if (fx && !calm) {
              const shells = [color, PALETTE.gold, "#ffffff", color, PALETTE.pink];
              shells.forEach((c, i) => later(wait + 0.25 + i * 0.32, () => burst.firework(x + (Math.random() - 0.5) * 0.9, y + 1.9 + Math.random() * 0.7, z + (Math.random() - 0.5) * 0.9, c, 30)));
            }
          } else {
            later(wait, () => {
              react(e.playerId, "cheer");
              burst.confetti(x, y, z, n(30 + e.level * 10), [colorOf(e.playerId), "#ffffff", PALETTE.gold, PALETTE.pink], 0.9);
            });
            if (!calm && isHuman(e.playerId)) focusOn(x, z);
          }
          break;
        }
        case "rezoned": {
          tilePos(e.tile, _a);
          burst.confetti(_a.x, _a.y, _a.z, n(18), ["#c9bfb4", "#ffffff", colorOf(e.playerId)], 0.6);
          if (!calm && isHuman(e.playerId)) focusOn(_a.x, _a.z);
          break;
        }
        case "zoned": {
          // The human's own zoning: a brief look at the new parcel, then back.
          tilePos(e.tile, _a);
          if (!calm && isHuman(e.playerId)) focusOn(_a.x, _a.z);
          break;
        }
        case "tollPaid": {
          const ratio = e.amount / startCash;
          const big = ratio >= 0.12;
          react(e.from, big ? "sad" : "shock");
          if (big) react(e.to, "love");
          tokenPos(e.from, _a, view);
          tokenPos(e.to, _b, view);
          burst.coinArc(_a, _b, n(Math.max(5, Math.min(26, Math.round(ratio * 80)))));
          if (big) addTrauma(Math.min(0.45, 0.15 + ratio * 0.5));
          break;
        }
        case "takenOver": {
          react(e.playerId, "wow");
          react(e.from, "shock");
          tilePos(e.tile, _a);
          burst.confetti(_a.x, _a.y + 0.3, _a.z, n(40), [colorOf(e.playerId), "#ffffff"], 1);
          burst.smoke(_a.x, TILE_TOP + 0.1, _a.z, n(10));
          addTrauma(0.2);
          break;
        }
        case "playerBankrupt": {
          tokenPos(e.playerId, _a, view);
          burst.smoke(_a.x, _a.y - 0.1, _a.z, n(22), "#e6e0ef");
          burst.smoke(_a.x, _a.y + 0.2, _a.z, n(10), "#cfc6de");
          if (e.creditor) react(e.creditor, "wow");
          addTrauma(0.3);
          break;
        }
        case "salaryPaid": {
          react(e.playerId, "love");
          tokenPos(e.playerId, _a, view);
          burst.coinFountain(_a.x, _a.y, _a.z, n(8));
          break;
        }
        case "taxPaid":
          react(e.playerId, "sad");
          break;
        case "fortuneDrawn":
          react(e.playerId, "puzzled");
          break;
        case "diceRolled":
          if (e.doubles) react(e.playerId, "wow");
          break;
        case "leftIsland":
          react(e.playerId, "cheer");
          break;
        case "galaMoved":
          tilePos(e.tile, _a, TILE_TOP + 0.2);
          burst.sparkle(_a.x, _a.y, _a.z, n(26), "#ff9fc0");
          burst.confetti(_a.x, _a.y + 0.4, _a.z, n(30), ["#ff7b9c", PALETTE.gold, "#ffffff", "#b78cff"], 0.8);
          break;
        case "propertySold":
          tilePos(e.tile, _a, TILE_TOP + 0.1);
          burst.smoke(_a.x, _a.y, _a.z, n(10));
          break;
        case "gameOver":
          react(e.winner, "bigCheer");
          break;
        default:
          break;
      }
    };
    return onBeatShown(handle);
  }, []);

  return (
    <group>
      {beams.map((b) => (
        <LightBeam key={b.id} beam={b} alpha={alpha} />
      ))}
      {over && tier > 0 && !reduced && <Fireworks colors={colors.split(",")} />}
      <BeamJanitor beams={beams} setBeams={setBeams} />
      <LaterRunner />
    </group>
  );
}

/** Removes finished beams (checked twice a second, not every frame). */
function BeamJanitor({ beams, setBeams }: { beams: Beam[]; setBeams: (fn: (b: Beam[]) => Beam[]) => void }) {
  const last = useRef(0);
  useFrame(({ clock }) => {
    if (beams.length === 0 || clock.elapsedTime - last.current < 0.5) return;
    last.current = clock.elapsedTime;
    if (beams.some((b) => nowS() - b.born > BEAM_S)) setBeams((bs) => bs.filter((b) => nowS() - b.born <= BEAM_S));
  });
  return null;
}

