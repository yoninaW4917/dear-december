import { useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import type { Appearance, SceneMode } from '../types';
import { director, GLOW_TINT, sceneUniforms } from './sceneState';

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Drives the shared uniforms: illumination wave, day/night blend, sparkles. */
export function Director({ appearance, sceneMode, reducedMotion }: { appearance: Appearance; sceneMode: SceneMode; reducedMotion: boolean }) {
  useEffect(() => {
    director.introStart = performance.now();
    sceneUniforms.uIllum.value = 0;
    sceneUniforms.uDay.value = sceneMode === 'day' ? 1 : 0;
    const done = window.setTimeout(() => useExperience.getState().finishIntro(), reducedMotion ? 600 : 4800);
    return () => window.clearTimeout(done);
    // Only on mount: the opening plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, delta) => {
    const now = performance.now();
    sceneUniforms.uTime.value += Math.min(delta, 0.1);

    const t = (now - director.introStart) / 1000;
    sceneUniforms.uIllum.value = reducedMotion ? Math.min(1, t / 0.8) : smooth(Math.min(1, Math.max(0, (t - 1.4) / 3.6)));

    const dayTarget = sceneMode === 'day' ? 1 : 0;
    sceneUniforms.uDay.value += (dayTarget - sceneUniforms.uDay.value) * Math.min(1, delta * 1.8);

    const count = useTreeStore.getState().ornaments.length;
    sceneUniforms.uGlow.value = 0.8 + 0.45 * Math.min(1, count / 60);
    sceneUniforms.uLightColor.value.set(GLOW_TINT[appearance.lights]);
    sceneUniforms.uSnow.value = appearance.snow === 'still' ? 0.75 : 1;

    // A sparkle wave climbs the tree when an ornament arrives (or on request).
    const arrival = useTreeStore.getState().lastArrival?.at ?? 0;
    const at = Math.max(arrival, useExperience.getState().sparkleAt);
    const s = (now - at) / 1600;
    sceneUniforms.uSparkle.value = at > 0 && s >= 0 && s < 1 ? Math.max(0.0011, s) : 0;
  });

  return null;
}
