import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, type DirectionalLight, type HemisphereLight } from "three";
import { worldTime } from "./Sea";

const NOON = { sky: new Color("#fff8f0"), ground: new Color("#ffe0c8"), sun: new Color("#fff3e2"), fill: new Color("#d9e6ff") };
const MORNING = { sky: new Color("#eef4ff"), ground: new Color("#ffe6e0"), sun: new Color("#ffe9f0"), fill: new Color("#cfe4ff") };
const DUSK = { sky: new Color("#ffe3d2"), ground: new Color("#ffc4c8"), sun: new Color("#ffc489"), fill: new Color("#c9b8ff") };

/**
 * Pastel toy-diorama lighting: warm hemisphere fill, one soft key light with shadows and a
 * cool rim. `dusk` (0..1, from match progress) eases everything towards golden hour.
 */
export function Atmosphere({ dusk, morning = 0, shadows }: { dusk: number; morning?: number; shadows: boolean }) {
  const hemi = useRef<HemisphereLight>(null);
  const sun = useRef<DirectionalLight>(null);
  const fill = useRef<DirectionalLight>(null);
  useFrame((_, dt) => {
    // Ease towards the target so the tint drifts in slowly as rounds pass.
    worldTime.dusk += (dusk - worldTime.dusk) * Math.min(1, dt * 0.8);
    worldTime.morning += (morning - worldTime.morning) * Math.min(1, dt * 0.8);
    const d = worldTime.dusk;
    // Morning: a cool, pinkish first light that warms to noon over the first rounds.
    const m = worldTime.morning * 0.6;
    if (hemi.current) {
      hemi.current.color.copy(NOON.sky).lerp(MORNING.sky, m).lerp(DUSK.sky, d);
      hemi.current.groundColor.copy(NOON.ground).lerp(MORNING.ground, m).lerp(DUSK.ground, d);
      hemi.current.intensity = 1.2 - d * 0.12 - m * 0.08;
    }
    if (sun.current) {
      sun.current.color.copy(NOON.sun).lerp(MORNING.sun, m).lerp(DUSK.sun, d);
      sun.current.intensity = 2.0 - d * 0.2 - m * 0.15;
    }
    if (fill.current) fill.current.color.copy(NOON.fill).lerp(MORNING.fill, m).lerp(DUSK.fill, d);
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={["#fff8f0", "#ffe0c8", 1.2]} />
      <directionalLight
        ref={sun}
        position={[6, 12, 7]}
        intensity={2.0}
        color="#fff3e2"
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-camera-near={4}
        shadow-camera-far={30}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
        shadow-radius={4}
      />
      <directionalLight ref={fill} position={[-6, 5, -4]} intensity={0.45} color="#d9e6ff" />
    </>
  );
}
