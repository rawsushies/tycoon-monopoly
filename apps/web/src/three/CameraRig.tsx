import { useEffect, useRef } from "react";
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3 } from "three";
import { useGameStore } from "../game/store";
import { cameraFx, LOW_FX, nowS, tokenRegistry } from "./quality";

const _goal = new Vector3();
/** Length of the match-start establishing orbit (seconds). */
const INTRO_S = 3.4;
const _tok = new Vector3();
const _delta = new Vector3();
const _offset = new Vector3();

interface Controls {
  target: Vector3;
}

/**
 * Frames the board for the current aspect ratio (phones get pulled back so the whole
 * ring fits between the HUD bars) and allows a gentle, limited orbit. During moves the
 * camera drifts a little towards the moving token and eases back afterwards; big moments
 * can request a brief focus and a small rotational shake (never under reduced motion).
 */
export function CameraRig({ boardSpan }: { boardSpan: number }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const aspect = size.width / Math.max(1, size.height);
  // Landscape: height-bound (leave room for the HUD bars). Portrait: width-bound.
  const landscape = aspect >= 1.25;
  // Matches the CSS breakpoint where the action panel moves to a side column.
  const sidePanel = landscape && size.width >= 1100;
  // Phones look down more steeply so the width-bound board uses more of the tall screen.
  const elevation = landscape ? 0.95 : 1.18;
  const base = boardSpan * (sidePanel ? 2.3 : 2.4);
  const distance = landscape ? base : base * Math.min(1.84, 1.2 / Math.pow(aspect, 0.8));
  // Aim a little in front of the centre so the board sits above the bottom action panel.
  const targetZ = sidePanel ? boardSpan * 0.06 : landscape ? boardSpan * 0.15 : boardSpan * 0.04;
  const rig = useRef({ zoom: 1, settleAt: 0, follow: 0 });
  /**
   * Establishing shot at match start: a slow sweep from a high, rotated vantage into the
   * play view. Any tap, wheel or key fast-forwards it; never under reduced motion or LOW_FX.
   */
  const intro = useRef<{ p: number; rate: number } | null>(null);
  useEffect(() => {
    const { game, reducedMotion, speed } = useGameStore.getState();
    if (LOW_FX || reducedMotion || speed === "skip" || !game || game.round > 1 || game.current !== 0) return;
    intro.current = { p: 0, rate: 1 / INTRO_S };
    const skip = () => {
      if (intro.current) intro.current.rate = 1 / 0.45;
    };
    window.addEventListener("pointerdown", skip);
    window.addEventListener("wheel", skip, { passive: true });
    window.addEventListener("keydown", skip);
    return () => {
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("wheel", skip);
      window.removeEventListener("keydown", skip);
    };
  }, []);

  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    // Dev-only handle for screenshot tooling and draw-call checks (stripped from prod builds).
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__ddThree = { camera, gl, controls, scene };
  }, [camera, gl, controls, scene]);

  useEffect(() => {
    camera.position.set(0, Math.sin(elevation) * distance, targetZ + Math.cos(elevation) * distance);
    camera.lookAt(0, 0, targetZ);
    camera.updateProjectionMatrix();
    rig.current.zoom = 1;
  }, [camera, distance, targetZ, elevation]);

  useFrame((_, rawDt) => {
    if (!controls) return;
    if (import.meta.env.DEV && (window as unknown as Record<string, unknown>).__ddCamHold) return;
    const dt = Math.min(rawDt, 0.05);
    const r = rig.current;
    const ii = intro.current;
    if (ii) {
      ii.p = Math.min(1, ii.p + Math.min(rawDt, 0.25) * ii.rate);
      // Ease-in-out, staying inside the OrbitControls limits (azimuth ±0.7, distance ≤ 1.25×).
      const e = ii.p * ii.p * (3 - 2 * ii.p);
      const k = 1 - e;
      const polar = Math.PI / 2 - elevation - Math.min(0.28, Math.PI / 2 - elevation - 0.32) * k;
      const az = -0.66 * k;
      const rad = distance * (1 + 0.22 * k);
      controls.target.set(0, 0, targetZ);
      camera.position.set(rad * Math.sin(polar) * Math.sin(az), rad * Math.cos(polar), targetZ + rad * Math.sin(polar) * Math.cos(az));
      camera.lookAt(controls.target);
      if (ii.p >= 1) intro.current = null;
      return;
    }
    const { view, playing, beats, reducedMotion, speed } = useGameStore.getState();
    const now = nowS();
    let wantZoom = 1;
    _goal.set(0, 0, targetZ);
    if (!reducedMotion && speed !== "skip") {
      const focus = cameraFx.focus && cameraFx.focus.until > now ? cameraFx.focus : null;
      const mover = view?.activePlayer ? tokenRegistry.get(view.activePlayer) : undefined;
      const busy = playing || beats.length > 0;
      if (busy) r.settleAt = now + 0.9;
      // Portrait phones: the board already fills the width, so follow only gently and
      // never zoom in, or the far edge of the board slides off-screen.
      const pan = landscape ? 1 : 0.35;
      if (focus) {
        _goal.lerp(_tok.set(focus.x, 0, focus.z), 0.55 * pan);
        wantZoom = landscape ? focus.zoom : Math.max(focus.zoom, 0.95);
      } else if (mover && now < r.settleAt) {
        mover.getWorldPosition(_tok);
        _goal.lerp(_tok.setY(0), 0.32 * pan);
        wantZoom = landscape ? 0.88 : 1;
      }
    }
    // Pan the orbit pivot (and the camera with it) towards the goal.
    const k = 1 - Math.exp(-dt * 2.2);
    _delta.copy(_goal).sub(controls.target).multiplyScalar(k);
    controls.target.add(_delta);
    camera.position.add(_delta);
    // Dolly relative to whatever distance the player chose.
    const nextZoom = r.zoom + (wantZoom - r.zoom) * (1 - Math.exp(-dt * 1.8));
    if (Math.abs(nextZoom - r.zoom) > 1e-5) {
      _offset.copy(camera.position).sub(controls.target).multiplyScalar(nextZoom / r.zoom);
      camera.position.copy(controls.target).add(_offset);
      r.zoom = nextZoom;
    }
    // Rotational trauma shake (applied after OrbitControls has aimed the camera).
    if (cameraFx.trauma > 0) {
      const s = cameraFx.trauma * cameraFx.trauma;
      const t = now * 31;
      camera.rotateZ(Math.sin(t) * 0.035 * s);
      camera.rotateX(Math.sin(t * 1.3 + 1) * 0.02 * s);
      cameraFx.trauma = Math.max(0, cameraFx.trauma - dt * 1.4);
    }
  });

  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.12}
      minPolarAngle={0.3}
      maxPolarAngle={1.05}
      minAzimuthAngle={-0.7}
      maxAzimuthAngle={0.7}
      minDistance={distance * 0.55}
      maxDistance={distance * 1.25}
      rotateSpeed={0.6}
      target={[0, 0, targetZ]}
    />
  );
}
