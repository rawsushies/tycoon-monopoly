import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  SRGBColorSpace,
  SphereGeometry,
  Euler,
  Vector3,
  type Group,
  type Mesh,
} from "three";
import type { GameEvent, GameState, PlayerId } from "@dd/engine";
import { CELL } from "../game/boardLayout";
import { onBeatShown } from "../game/fx";
import { useGameStore } from "../game/store";
import type { BoardView } from "../game/view";
import { Building } from "./Building";
import { cityShowFor, ghostsOf, metropolisBeacon, parcelsOf, roofHeight, type Ghost } from "./cityEventsModel";
import { FONT_STACK, PALETTE } from "./palette";
import { burst } from "./Particles";
import { nowS, useQuality } from "./quality";
import { RBox } from "./RBox";
import { lotTransform, TILE_TOP, type TileModel } from "./Tile";
import { Toy } from "./Toy";

/**
 * City events in the 3D world, driven by engine events on the beat bus and by the shown board:
 * - Boom Town: coin fountains and fireworks over the drawer's parcels.
 * - Tourist Wave: a little tour bus laps the ring lane, stopping at the drawer's parcels.
 * - Smog Audit: grey clouds gather over their industrial parcels, drift and dissipate.
 * - Street Fair: balloons and bunting over their civic parcels.
 * - Bankruptcy: the player's buildings stay as dimmed "for sale" shells until someone buys the lot.
 * - Metropolis approach (≥80% of target): a beacon on the leader's tallest building.
 * - Metropolis win: searchlights sweeping the winner's skyline.
 * Pooled instanced meshes (hidden when idle, so no draw calls at rest). LOW_FX: fewer pieces,
 * no searchlights. Reduced motion: no drifting/sweeping, just appear and fade. Skip speed: no shows.
 */

// ---------------------------------------------------------------- pooled pieces

type PieceKind = "puff" | "balloon" | "flag" | "coin";
interface Piece {
  on: boolean;
  born: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  s: number;
  seed: number;
  rot: number;
  calm: boolean;
}

const CAP: Record<PieceKind, number> = { puff: 72, balloon: 48, flag: 84, coin: 96 };
const pools: Record<PieceKind, Piece[]> = { puff: [], balloon: [], flag: [], coin: [] };
const colorQueue: { kind: PieceKind; index: number; color: string }[] = [];
for (const k of Object.keys(CAP) as PieceKind[])
  for (let i = 0; i < CAP[k]; i++) pools[k].push({ on: false, born: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, seed: 0, rot: 0, calm: false });

function spawn(kind: PieceKind, p: Partial<Piece> & { x: number; y: number; z: number; life: number }, color?: string, delay = 0): void {
  const pool = pools[kind];
  let index = pool.findIndex((q) => !q.on);
  if (index < 0) index = 0;
  const q = pool[index]!;
  Object.assign(q, { vx: 0, vy: 0, vz: 0, s: 1, seed: Math.random() * 10, rot: 0, calm: false }, p, { on: true, born: nowS() + delay });
  if (color) colorQueue.push({ kind, index, color });
}

const puffGeo = new IcosahedronGeometry(1, 1);
const balloonGeo = new SphereGeometry(1, 10, 8);
const flagGeo = new ConeGeometry(1, 1, 3);
const coinGeo = new CylinderGeometry(1, 1, 0.25, 12);
coinGeo.rotateX(Math.PI / 2);
flagGeo.rotateX(Math.PI); // point down, like a pennant
const puffMat = new MeshLambertMaterial({ color: "#a39fab", transparent: true, opacity: 0.9, depthWrite: false });
const coinMat = new MeshLambertMaterial({ color: PALETTE.gold, emissive: "#8a5a00", emissiveIntensity: 0.5 });
const balloonMat = new MeshLambertMaterial({ emissive: "#2a2030" });
const flagMat = new MeshLambertMaterial({ side: DoubleSide });

const _m = new Matrix4();
const _q = new Quaternion();
const _e = new Euler();
const _p = new Vector3();
const _s = new Vector3();
const _c = new Color();
const HIDE = new Matrix4().makeScale(0, 0, 0);

/** 0→1 pop in, hold, 1→0 at the end. */
function envelope(t: number, life: number, inS: number, outS: number): number {
  if (t < 0) return 0;
  const a = Math.min(1, t / inS);
  const b = Math.min(1, Math.max(0, (life - t) / outS));
  return Math.min(1 - Math.pow(1 - a, 3), b);
}

function PiecePools() {
  const meshes = useRef<Record<PieceKind, InstancedMesh | null>>({ puff: null, balloon: null, flag: null, coin: null });
  useFrame(() => {
    const now = nowS();
    for (const kind of Object.keys(pools) as PieceKind[]) {
      const mesh = meshes.current[kind];
      if (!mesh) continue;
      let alive = 0;
      const pool = pools[kind];
      for (let i = 0; i < pool.length; i++) {
        const q = pool[i]!;
        if (!q.on) {
          mesh.setMatrixAt(i, HIDE);
          continue;
        }
        const t = now - q.born;
        if (t > q.life) {
          q.on = false;
          mesh.setMatrixAt(i, HIDE);
          continue;
        }
        alive++;
        const m = q.calm ? 0 : 1;
        if (kind === "puff") {
          const k = envelope(t, q.life, 0.7, 1.6);
          const grow = 0.75 + 0.35 * Math.min(1, t / q.life);
          _p.set(q.x + q.vx * t * m + Math.sin(t * 1.3 + q.seed) * 0.04 * m, q.y + Math.sin(t * 0.9 + q.seed) * 0.04 * m + (t > q.life - 1.6 ? (t - q.life + 1.6) * 0.25 * m : 0), q.z);
          _s.setScalar(Math.max(0.0001, q.s * k * grow));
          _q.identity();
        } else if (kind === "balloon") {
          const k = envelope(t, q.life, 0.35, 0.6);
          const rise = m * (1 - Math.exp(-t * 0.7)) * 0.6 + m * Math.max(0, t - 3.5) * 0.45;
          _p.set(q.x + Math.sin(t * 1.6 + q.seed) * 0.06 * m, q.y + rise, q.z + Math.cos(t * 1.3 + q.seed) * 0.05 * m);
          _s.set(q.s * k, q.s * 1.2 * k, q.s * k);
          _q.setFromEuler(_e.set(Math.sin(t * 2 + q.seed) * 0.15 * m, 0, 0));
        } else if (kind === "coin") {
          // Fountain: up and out, gravity, spinning; calm: a gentle pop in place.
          const k = envelope(t, q.life, 0.1, 0.3);
          _p.set(q.x + q.vx * t * m, q.y + (q.vy * t - 3.6 * t * t) * m + (1 - m) * 0.2, q.z + q.vz * t * m);
          _s.setScalar(q.s * k);
          _q.setFromEuler(_e.set(0, t * 9 + q.seed, 0));
        } else {
          const k = envelope(t, q.life, 0.4, 0.5);
          _p.set(q.x, q.y, q.z);
          _s.set(q.s * 0.06 * k, q.s * 0.11 * k, q.s * 0.012 * k);
          _q.setFromEuler(_e.set(Math.sin(t * 6 + q.seed) * 0.35 * m, q.rot, 0));
        }
        mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = alive > 0;
    }
    if (colorQueue.length > 0) {
      for (const c of colorQueue) meshes.current[c.kind]?.setColorAt(c.index, _c.set(c.color));
      colorQueue.length = 0;
      for (const kind of ["balloon", "flag"] as const) {
        const mesh = meshes.current[kind];
        if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  });
  const init = (kind: PieceKind) => (mesh: InstancedMesh | null) => {
    meshes.current[kind] = mesh;
    if (!mesh) return;
    for (let i = 0; i < CAP[kind]; i++) {
      mesh.setMatrixAt(i, HIDE);
      if (kind === "balloon" || kind === "flag") mesh.setColorAt(i, _c.set("#ffffff"));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = false;
  };
  return (
    <>
      <instancedMesh ref={init("puff")} args={[puffGeo, puffMat, CAP.puff]} frustumCulled={false} renderOrder={3} raycast={() => null} />
      <instancedMesh ref={init("balloon")} args={[balloonGeo, balloonMat, CAP.balloon]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={init("flag")} args={[flagGeo, flagMat, CAP.flag]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={init("coin")} args={[coinGeo, coinMat, CAP.coin]} frustumCulled={false} raycast={() => null} />
    </>
  );
}

// ---------------------------------------------------------------- tour bus

interface Tour {
  born: number;
  path: [number, number][];
  stops: number[];
  calm: boolean;
}
const TOUR_S = 8;
const LANE_IN = 0.78;
const tour: { current: Tour | null } = { current: null };

/** A spot on the lawn lane just inside the ring, in front of a tile. */
function laneSpot(t: TileModel, half: number): [number, number] {
  const eps = 0.05;
  const x = Math.abs(t.x) > half - eps ? t.x - Math.sign(t.x) * LANE_IN : t.x;
  const z = Math.abs(t.z) > half - eps ? t.z - Math.sign(t.z) * LANE_IN : t.z;
  return [x, z];
}

function TourBus() {
  const ref = useRef<Group>(null);
  const lastStop = useRef(-1);
  useFrame(() => {
    const g = ref.current;
    const tr = tour.current;
    if (!g) return;
    if (!tr) {
      g.visible = false;
      return;
    }
    const t = nowS() - tr.born;
    if (t > TOUR_S || t < 0) {
      g.visible = t < 0 ? false : (tour.current = null, false);
      lastStop.current = -1;
      return;
    }
    g.visible = true;
    const n = tr.path.length;
    const pop = Math.min(1, t / 0.3, (TOUR_S - t) / 0.4);
    g.scale.setScalar(Math.max(0.001, pop));
    const u = tr.calm ? 0 : (t / TOUR_S) * n;
    const i = Math.floor(u) % n;
    const f = u - Math.floor(u);
    const a = tr.path[i]!;
    const b = tr.path[(i + 1) % n]!;
    g.position.set(a[0] + (b[0] - a[0]) * f, TILE_TOP - 0.1 + (tr.calm ? 0 : Math.abs(Math.sin(t * 18)) * 0.012), a[1] + (b[1] - a[1]) * f);
    if (!tr.calm && (b[0] !== a[0] || b[1] !== a[1])) {
      const want = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2;
      let d = want - g.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      g.rotation.y += d * 0.25;
    }
    // Tourists cheer (sparkles) as the bus passes each of the drawer's parcels.
    if (tr.stops.includes(i) && lastStop.current !== i) {
      lastStop.current = i;
      burst.sparkle(g.position.x, g.position.y + 0.3, g.position.z, 8, "#ffe27a");
      for (let c = 0; c < 5; c++) spawn("coin", { x: g.position.x, y: g.position.y + 0.3, z: g.position.z, life: 1, vx: Math.cos(c * 1.3) * 0.3, vz: Math.sin(c * 1.3) * 0.3, vy: 2.2, s: 0.06 }, undefined, c * 0.04);
    }
  });
  return (
    <group ref={ref} visible={false}>
      <group scale={1.35}>
      <RBox args={[0.42, 0.17, 0.2]} radius={0.05} position={[0, 0.13, 0]}>
        <Toy color="#ffcc3d" />
      </RBox>
      <RBox args={[0.36, 0.06, 0.205]} radius={0.02} position={[0.01, 0.17, 0]}>
        <Toy color="#bfe8ff" emissive="#bfe8ff" glow={0.25} />
      </RBox>
      <RBox args={[0.2, 0.03, 0.16]} radius={0.015} position={[-0.04, 0.235, 0]}>
        <Toy color="#ff7b9c" />
      </RBox>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------- shows

function roofOf(t: TileModel): [number, number, number] {
  const lot = lotTransform(t.lot);
  const b = t.building;
  return [t.x + lot.x, TILE_TOP + roofHeight(b?.level ?? 0, b?.landmark ?? false, !!b?.zone), t.z + lot.z];
}

function useCityShows(tilesRef: React.RefObject<TileModel[]>, halfRef: React.RefObject<number>) {
  useEffect(() => {
    const handle = (e: GameEvent, view: BoardView) => {
      if (e.type !== "fortuneDrawn") return;
      const { speed, game } = useGameStore.getState();
      if (speed === "skip" || !game) return;
      const show = cityShowFor(e.card);
      if (!show) return;
      const tiles = tilesRef.current ?? [];
      const tier = useQuality.getState().tier;
      const calm = useGameStore.getState().reducedMotion;
      const lots = (zone?: "industrial" | "civic") => parcelsOf(game, view.properties, e.playerId, zone).slice(0, 8);
      const color = game.players.find((p) => p.id === e.playerId)?.color ?? PALETTE.gold;
      const few = tier === 0 ? 0.6 : 1;
      switch (show) {
        case "boom": {
          lots().forEach((tile, i) => {
            const t = tiles[tile];
            if (!t) return;
            const [x, y, z] = roofOf(t);
            const d = calm ? 0 : i * 0.18;
            const coins = Math.round(9 * few);
            for (let c = 0; c < coins; c++) {
              const a = (c / coins) * Math.PI * 2 + i;
              spawn("coin", { x, y, z, life: 1.3, vx: Math.cos(a) * 0.45, vz: Math.sin(a) * 0.45, vy: 2.6 + (c % 3) * 0.35, s: 0.075, calm }, undefined, d + c * 0.03);
            }
            setTimeout(() => {
              burst.sparkle(x, y, z, Math.round(10 * few));
              if (!calm && tier > 0) burst.firework(x, y + 1.2 + Math.random() * 0.5, z, i % 2 ? color : PALETTE.gold, 26);
            }, d * 1000);
          });
          break;
        }
        case "smog": {
          lots("industrial").forEach((tile) => {
            const t = tiles[tile];
            if (!t) return;
            const [x, y, z] = roofOf(t);
            const puffs = tier === 0 ? 3 : 7;
            for (let k = 0; k < puffs; k++) {
              const a = (k / puffs) * Math.PI * 2;
              spawn("puff", { x: x + Math.cos(a) * 0.22 - 0.1, y: y + 0.35 + (k % 2) * 0.08, z: z + Math.sin(a) * 0.16, life: 4.6, vx: 0.16, s: 0.16 + (k % 3) * 0.04, calm }, undefined, k * 0.05);
            }
          });
          break;
        }
        case "fair": {
          const hues = ["#ff7b9c", "#ffd34d", "#5bc8ff", "#7ad39a", "#b48cff", "#ff9f43"];
          lots("civic").forEach((tile, j) => {
            const t = tiles[tile];
            if (!t) return;
            const n = tier === 0 ? 3 : 6;
            for (let k = 0; k < n; k++)
              spawn("balloon", { x: t.x + (Math.random() - 0.5) * 0.5, y: TILE_TOP + 0.35 + Math.random() * 0.15, z: t.z + (Math.random() - 0.5) * 0.4, life: 5.5, s: 0.12, calm }, hues[(k + j) % hues.length], k * 0.12);
            // Bunting: a sagging string of pennants across the lot, along the row.
            const alongX = Math.abs(Math.abs(t.z) - (halfRef.current ?? 0)) < 0.05;
            const flags = tier === 0 ? 5 : 9;
            for (let k = 0; k < flags; k++) {
              const u = k / (flags - 1) - 0.5;
              const sag = (0.25 - u * u) * 0.35;
              const off = u * 0.9;
              spawn("flag", { x: alongX ? t.x + off : t.x, y: TILE_TOP + 0.5 - sag, z: alongX ? t.z : t.z + off, life: 6, rot: alongX ? 0 : Math.PI / 2, s: 1.5, calm }, hues[k % hues.length], k * 0.04);
            }
          });
          break;
        }
        case "tour": {
          const mine = new Set(lots());
          if (mine.size === 0) break;
          const half = halfRef.current ?? 0;
          const first = Math.min(...mine);
          const ring = tiles.length;
          const path: [number, number][] = [];
          const stops: number[] = [];
          for (let k = 0; k < ring; k++) {
            const t = tiles[(first + k) % ring];
            if (!t) continue;
            if (mine.has(t.index)) stops.push(path.length);
            path.push(laneSpot(t, half));
          }
          tour.current = { born: nowS(), path, stops, calm };
          break;
        }
      }
    };
    return onBeatShown(handle);
  }, [tilesRef, halfRef]);
}

// ---------------------------------------------------------------- bankrupt shells

let saleTex: CanvasTexture | null = null;
let saleMat: MeshBasicMaterial | null = null;
function saleMaterial(): MeshBasicMaterial {
  if (saleMat) return saleMat;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.roundRect?.(6, 6, 244, 116, 18);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#e0445f";
    ctx.stroke();
    ctx.fillStyle = "#e0445f";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 50px ${FONT_STACK}`;
    ctx.fillText("FOR SALE", 128, 66);
  }
  saleTex = new CanvasTexture(c);
  saleTex.colorSpace = SRGBColorSpace;
  saleMat = new MeshBasicMaterial({ map: saleTex, transparent: true, alphaTest: 0.4, side: DoubleSide, toneMapped: false });
  return saleMat;
}

const GHOST_GREY = "#a59fb2";

function Shell({ ghost, tile, full }: { ghost: Ghost; tile: TileModel; full: boolean }) {
  const lot = lotTransform(tile.lot);
  return (
    <group position={[tile.x, 0, tile.z]}>
      <group position={[lot.x, TILE_TOP - 0.03, lot.z]} rotation={[0, lot.rot, 0]} scale={[0.96, 0.92, 0.96]}>
        {full ? (
          <Building level={ghost.level} color={GHOST_GREY} zone={ghost.zone} landmark={ghost.landmark} animate={false} />
        ) : (
          // LOW_FX: one dim block standing in for the empty shell.
          <mesh position={[0, 0.1 + ghost.level * 0.08, 0]} raycast={() => null}>
            <boxGeometry args={[0.4, 0.2 + ghost.level * 0.16, 0.34]} />
            <meshLambertMaterial color={GHOST_GREY} />
          </mesh>
        )}
      </group>
      {/* Sign planted at the front of the tile, facing the default camera. */}
      <group position={[lot.x * -0.3, TILE_TOP, lot.z === 0 ? 0.2 : 0.28]}>
        <mesh position={[0, 0.2, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.018, 0.018, 0.4, 6]} />
          <Toy color="#7a5a3a" />
        </mesh>
        <mesh material={saleMaterial()} position={[0, 0.4, 0.02]} rotation={[-0.45, 0, 0]} raycast={() => null}>
          <planeGeometry args={[0.56, 0.28]} />
        </mesh>
      </group>
    </group>
  );
}

function useBankruptShells(): Ghost[] {
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  useEffect(
    () =>
      useGameStore.subscribe((s, prev) => {
        const v = s.view;
        const pv = prev.view;
        if (!v || !s.game) {
          setGhosts((g) => (g.length ? [] : g));
          return;
        }
        if (s.game.seed !== prev.game?.seed || s.game.round < (prev.game?.round ?? 0)) {
          setGhosts((g) => (g.length ? [] : g));
        }
        if (v !== pv && pv) {
          const fresh: Ghost[] = [];
          for (const p of s.game.players)
            if (v.bankrupt[p.id] && !pv.bankrupt[p.id]) fresh.push(...ghostsOf(s.game, pv.properties, p.id));
          setGhosts((g) => {
            const kept = g.filter((h) => !v.properties[h.tile] && !fresh.some((f) => f.tile === h.tile));
            const next = [...kept, ...fresh];
            return next.length === g.length && kept.length === g.length ? g : next;
          });
        }
      }),
    [],
  );
  return ghosts;
}

// ---------------------------------------------------------------- beacon + light show

let beamAlpha: CanvasTexture | null = null;
function beamTexture(): CanvasTexture {
  if (beamAlpha) return beamAlpha;
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(255,255,255,1)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 128);
  }
  beamAlpha = new CanvasTexture(c);
  return beamAlpha;
}

function MetroBeacon({ at, color, progress, motion, sweep }: { at: [number, number, number]; color: string; progress: number; motion: boolean; sweep: boolean }) {
  const spot = useRef<Group>(null);
  const shaft = useRef<Mesh>(null);
  const alpha = useMemo(() => beamTexture(), []);
  const heat = Math.min(1, (progress - 0.8) / 0.2);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (spot.current) spot.current.rotation.y = motion ? t * 1.1 : 0.6;
    const m = shaft.current?.material as MeshBasicMaterial | undefined;
    if (m) m.opacity = 0.35 + heat * 0.25 + (motion ? Math.sin(t * 3) * 0.08 : 0);
  });
  return (
    <group position={at}>
      <mesh position={[0, 0.06, 0]} raycast={() => null}>
        <sphereGeometry args={[0.07, 12, 10]} />
        <meshBasicMaterial color="#fff6c8" toneMapped={false} />
      </mesh>
      <mesh ref={shaft} position={[0, 1.6, 0]} renderOrder={4} raycast={() => null}>
        <cylinderGeometry args={[0.1 + heat * 0.06, 0.05, 3.2, 14, 1, true]} />
        <meshBasicMaterial color={color} alphaMap={alpha} transparent depthWrite={false} blending={AdditiveBlending} side={DoubleSide} toneMapped={false} />
      </mesh>
      {sweep && (
        <group ref={spot}>
          <mesh position={[0.5, 0.82, 0]} rotation={[0, 0, Math.PI / 2 + 1.03]} renderOrder={4} raycast={() => null}>
            <coneGeometry args={[0.28, 1.9, 16, 1, true]} />
            <meshBasicMaterial color="#fff2b0" transparent opacity={0.22} depthWrite={false} blending={AdditiveBlending} side={DoubleSide} toneMapped={false} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Metropolis win: searchlights sweeping up from the winner's tallest buildings. */
function LightShow({ spots, color, motion }: { spots: [number, number, number][]; color: string; motion: boolean }) {
  const refs = useRef<(Group | null)[]>([]);
  const alpha = useMemo(() => beamTexture(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    refs.current.forEach((g, i) => {
      if (!g) return;
      const k = motion ? t * (0.7 + i * 0.13) + i * 1.7 : i * 1.1;
      g.rotation.set(Math.sin(k) * 0.45, 0, Math.cos(k * 0.8) * 0.45);
    });
  });
  return (
    <>
      {spots.map((p, i) => (
        <group
          key={i}
          position={p}
          ref={(g) => {
            refs.current[i] = g;
          }}
        >
          <mesh position={[0, 2.4, 0]} renderOrder={4} raycast={() => null}>
            <cylinderGeometry args={[0.26, 0.05, 4.8, 12, 1, true]} />
            <meshBasicMaterial color={i % 2 ? "#fff2b0" : color} alphaMap={alpha} transparent opacity={0.36} depthWrite={false} blending={AdditiveBlending} side={DoubleSide} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- root

export function CityEvents({ game, view, tiles }: { game: GameState; view: BoardView; tiles: TileModel[] }) {
  const tier = useQuality((s) => s.tier);
  const reduced = useGameStore((s) => s.reducedMotion);
  const motion = !reduced;
  const tilesRef = useRef(tiles);
  tilesRef.current = tiles;
  const halfRef = useRef(0);
  halfRef.current = (game.map.sideLength / 2) * CELL;
  useCityShows(tilesRef, halfRef);
  const ghosts = useBankruptShells();

  const over = game.phase.type === "gameOver";
  const beacon = useMemo(() => (over ? null : metropolisBeacon(game, view.properties, view.bankrupt)), [game, view.properties, view.bankrupt, over]);
  const colorOf = (id: PlayerId) => game.players.find((p) => p.id === id)?.color ?? PALETTE.gold;
  const show = useMemo(() => {
    const w = game.winner;
    if (!over || !w || w.reason !== "metropolis") return null;
    const spots = parcelsOf(game, view.properties, w.playerId)
      .sort((a, b) => (view.properties[b]?.level ?? 0) - (view.properties[a]?.level ?? 0) || (view.properties[b]?.value ?? 0) - (view.properties[a]?.value ?? 0))
      .slice(0, 6)
      .map((t) => tiles[t])
      .filter((t): t is TileModel => !!t)
      .map(roofOf);
    return { spots, color: colorOf(w.playerId) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- colours come from the same game
  }, [over, game, view.properties, tiles]);

  const beaconTile = beacon ? tiles[beacon.tile] : undefined;
  return (
    <>
      <PiecePools />
      <TourBus />
      {ghosts.map((g) => {
        const t = tiles[g.tile];
        return t && !t.building ? <Shell key={g.tile} ghost={g} tile={t} full={tier > 0} /> : null;
      })}
      {beacon && beaconTile && <MetroBeacon at={roofOf(beaconTile)} color={colorOf(beacon.owner)} progress={beacon.progress} motion={motion} sweep={tier > 0} />}
      {show && tier > 0 && show.spots.length > 0 && <LightShow spots={show.spots} color={show.color} motion={motion} />}
    </>
  );
}
