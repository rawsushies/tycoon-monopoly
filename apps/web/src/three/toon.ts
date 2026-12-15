import { DataTexture, NearestFilter, RedFormat, UnsignedByteType } from "three";

/**
 * Soft cel-shading ramp shared by every toon material: a deep-but-warm shadow band, a
 * mid band and a broad lit band. NearestFilter keeps the bands crisp.
 */
function makeRamp(): DataTexture {
  const steps = [128, 168, 214, 242, 255];
  const tex = new DataTexture(new Uint8Array(steps), steps.length, 1, RedFormat, UnsignedByteType);
  tex.minFilter = NearestFilter;
  tex.magFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export const TOON_RAMP = makeRamp();
