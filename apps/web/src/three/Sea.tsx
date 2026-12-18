import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, ShaderMaterial, Vector4, type MeshBasicMaterial } from "three";
import { frameGeometry } from "./geo";
import { useAmbient } from "./quality";

export const SEA_LEVEL = -0.44;
const MAX_SHADOWS = 10;

/**
 * Soft shadow blobs cast on the water (x, z, radius, strength). Clouds, the balloon and
 * anything else airborne write here every frame; unused slots have strength 0.
 */
export const seaShadows: Vector4[] = Array.from({ length: MAX_SHADOWS }, () => new Vector4(0, 0, 1, 0));
let shadowCursor = 0;
/** Reset at the start of each frame by the sea, then filled by flyers. */
export function castSeaShadow(x: number, z: number, radius: number, strength: number): void {
  const v = seaShadows[shadowCursor % MAX_SHADOWS];
  if (v) v.set(x, z, radius, strength);
  shadowCursor++;
}

/** Shared "how late in the day is it" value (0 = noon, ~0.9 = golden hour). */
export const worldTime = { dusk: 0, morning: 0 };

const vertex = /* glsl */ `
  uniform float uTime;
  varying vec2 vXZ;
  varying float vWave;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float w = sin(wp.x * 0.42 + uTime * 0.9) * 0.05 + sin(wp.z * 0.37 - uTime * 0.75) * 0.045
            + sin((wp.x + wp.z) * 0.9 + uTime * 1.6) * 0.015;
    wp.y += w;
    vWave = w;
    vXZ = wp.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform float uHalf;
  uniform float uDusk;
  uniform vec3 uShallow;
  uniform vec3 uMid;
  uniform vec3 uDeep;
  uniform vec3 uFoam;
  uniform vec3 uDuskTint;
  uniform vec4 uShadows[${MAX_SHADOWS}];
  varying vec2 vXZ;
  varying float vWave;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float sdRound(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    float d = sdRound(vXZ, vec2(uHalf), 0.45);
    float n = noise(vXZ * 0.45 + vec2(uTime * 0.06, -uTime * 0.04));

    // Shallow turquoise lagoon near the beach, deepening to soft blue further out (stepped, toon-like).
    float depth = d + n * 1.2;
    vec3 col = uShallow;
    col = mix(col, uMid, smoothstep(1.2, 1.5, depth));
    col = mix(col, uDeep, smoothstep(5.0, 6.5, depth) * 0.85);

    // Light from the wave slope gives a gentle shimmer.
    col *= 0.96 + vWave * 1.4;

    // Stylised wavelets: short bright dashes drifting with the current.
    vec2 wp = vXZ * vec2(0.55, 1.1) + vec2(uTime * 0.25, 0.0);
    float wl = sin(wp.x * 2.2 + n * 6.0) * sin(wp.y * 1.6 + uTime * 0.5 + n * 3.0);
    float dash = smoothstep(0.86, 0.92, wl) * smoothstep(1.6, 3.0, d);
    col = mix(col, uFoam, dash * 0.55);

    // Foam hugging the island, plus ripples rolling outward.
    float wob = (noise(vXZ * 2.2 + uTime * 0.5) - 0.5) * 0.18;
    float lap = 0.05 * sin(uTime * 1.4 + n * 4.0);
    float foam = 1.0 - smoothstep(0.16, 0.24, d + wob - lap);
    float ripple = smoothstep(0.72, 0.9, sin(d * 4.2 - uTime * 1.7 + n * 1.5)) * (1.0 - smoothstep(0.35, 1.7, d));
    col = mix(col, uFoam, max(foam, ripple * 0.75) * step(-0.2, d));

    // Twinkling sun glints.
    vec2 g = vXZ * 1.3 + vec2(uTime * 0.12, 0.0);
    vec2 cell = floor(g);
    float h = hash(cell);
    float tw = pow(0.5 + 0.5 * sin(uTime * 2.4 + h * 60.0), 6.0);
    float glint = step(0.9, h) * smoothstep(0.16, 0.0, length(fract(g) - 0.5)) * tw * smoothstep(1.5, 3.5, d);
    col += glint * 0.55;

    // Drifting cloud / balloon shadows.
    float shade = 0.0;
    for (int i = 0; i < ${MAX_SHADOWS}; i++) {
      vec4 s = uShadows[i];
      float k = length(vXZ - s.xy) / max(0.001, s.z);
      shade += (1.0 - smoothstep(0.35, 1.0, k)) * s.w;
    }
    col *= 1.0 - min(0.4, shade * 0.2);

    // Golden-hour tint.
    col = mix(col, col * uDuskTint + vec3(0.06, 0.02, 0.03), uDusk);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

function ShaderSea({ half }: { half: number }) {
  const { pace } = useAmbient();
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
          uTime: { value: 0 },
          uHalf: { value: half },
          uDusk: { value: 0 },
          uShallow: { value: new Color("#8ff0ea") },
          uMid: { value: new Color("#6fd3ee") },
          uDeep: { value: new Color("#5bb8ee") },
          uFoam: { value: new Color("#ffffff") },
          uDuskTint: { value: new Color("#ffd9c8") },
          uShadows: { value: seaShadows },
        },
      }),
    [half],
  );
  useFrame((_, dt) => {
    const u = material.uniforms;
    if (u.uTime) u.uTime.value += Math.min(dt, 0.1) * pace;
    if (u.uDusk) u.uDusk.value = worldTime.dusk;
    // Shadows were written by flyers during the previous frame; start a fresh list.
    for (let i = shadowCursor; i < MAX_SHADOWS; i++) seaShadows[i]?.setW(0);
    shadowCursor = 0;
  }, -2);
  return (
    <mesh position={[0, SEA_LEVEL, 0]} rotation={[-Math.PI / 2, 0, 0]} material={material}>
      <planeGeometry args={[220, 220, 110, 110]} />
    </mesh>
  );
}

/** LOW_FX: flat water plus a static foam ring. */
const FLAT_DAY = new Color("#7fdcef");
const FLAT_DUSK = new Color("#a9b8ee");

function FlatSea({ half }: { half: number }) {
  const foam = useMemo(() => frameGeometry(half + 0.35, half - 0.1, 0.8, 0.45), [half]);
  const water = useRef<MeshBasicMaterial>(null);
  // Cheap day cycle for LOW_FX: the flat water drifts towards a dusky lilac.
  useFrame(() => {
    water.current?.color.copy(FLAT_DAY).lerp(FLAT_DUSK, worldTime.dusk * 0.7);
  });
  return (
    <group>
      <mesh position={[0, SEA_LEVEL, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[220, 220]} />
        <meshBasicMaterial ref={water} color="#7fdcef" />
      </mesh>
      <mesh position={[0, SEA_LEVEL + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={foam}>
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

/** Stylised toy sea around the island: lagoon bands, foam ring, ripples, glints, shadows. */
export function Sea({ half }: { half: number }) {
  const { tier } = useAmbient();
  return tier === 0 ? <FlatSea half={half} /> : <ShaderSea half={half} />;
}
