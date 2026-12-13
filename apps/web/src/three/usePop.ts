import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";

/** Springy "boing" scale whenever `key` changes. Returns a ref for the group to animate. */
export function usePop(key: unknown, enabled = true, durationS = 0.6) {
  const ref = useRef<Group>(null);
  const state = useRef({ key, start: -1 });
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    if (state.current.key !== key) state.current = { key, start: enabled ? clock.elapsedTime : -1 };
    const start = state.current.start;
    if (start < 0) {
      g.scale.setScalar(1);
      return;
    }
    const t = (clock.elapsedTime - start) / durationS;
    if (t >= 1) {
      g.scale.setScalar(1);
      state.current.start = -1;
      return;
    }
    // Overshooting elastic ease-out.
    const s = 1 - Math.cos(t * Math.PI * 3.5) * Math.exp(-t * 5.5);
    g.scale.set(1 + (s - 1) * 0.6, s, 1 + (s - 1) * 0.6);
  });
  return ref;
}
