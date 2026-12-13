import { useEffect } from "react";
import { OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";


/**
 * Frames the board for the current aspect ratio (phones get pulled back so the whole
 * ring fits between the HUD bars) and allows a gentle, limited orbit.
 */
export function CameraRig({ boardSpan }: { boardSpan: number }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const aspect = size.width / Math.max(1, size.height);
  // Landscape: height-bound (leave room for the HUD bars). Portrait: width-bound.
  const landscape = aspect >= 1.25;
  // Matches the CSS breakpoint where the action panel moves to a side column.
  const sidePanel = landscape && size.width >= 1100;
  // Phones look down more steeply so the width-bound board uses more of the tall screen.
  const elevation = landscape ? 0.95 : 1.12;
  const base = boardSpan * (sidePanel ? 2.2 : 2.4);
  const distance = landscape ? base : base * Math.min(2, 1.2 / Math.pow(aspect, 0.8));
  // Aim a little in front of the centre so the board sits above the bottom action panel.
  const targetZ = sidePanel ? boardSpan * 0.06 : landscape ? boardSpan * 0.15 : boardSpan * 0.04;

  useEffect(() => {
    camera.position.set(0, Math.sin(elevation) * distance, targetZ + Math.cos(elevation) * distance);
    camera.lookAt(0, 0, targetZ);
    camera.updateProjectionMatrix();
  }, [camera, distance, targetZ, elevation]);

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
