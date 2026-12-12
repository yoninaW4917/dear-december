import * as THREE from 'three';

/**
 * Uniforms shared by several scene materials, updated once per frame by the
 * <Director>. Keeping them module-level avoids React re-renders in the loop.
 */
export const sceneUniforms = {
  uTime: { value: 0 },
  /** 0..1 — how far the illumination wave has climbed the tree. */
  uIllum: { value: 0 },
  /** Overall warm light intensity (rises with contributions). */
  uGlow: { value: 1 },
  /** 0 = night, 1 = day. */
  uDay: { value: 0 },
  /** Frosting on outer needle tips. */
  uSnow: { value: 1 },
  /** Sparkle wave (0..1) after a new ornament arrives. */
  uSparkle: { value: 0 },
  uLightColor: { value: new THREE.Color('#ffb36b') },
};

export { GLOW_TINT, LIGHT_PALETTES, litFraction } from '../tree/lights';

export const ORNAMENT_SCALE = 0.25;

/** When the lighting ceremony began (reset when the scene mounts). */
export const director = { introStart: performance.now() };
