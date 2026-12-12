/** Chooses how much rendering this device can comfortably afford. */
export type RenderTier = 'high' | 'medium' | 'low' | '2d';

export interface DeviceProfile {
  tier: RenderTier;
  mobile: boolean;
  reducedMotion: boolean;
  reason: string;
}

function webglInfo(): { ok: boolean; software: boolean; renderer: string } {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) as WebGL2RenderingContext | null) ??
      (canvas.getContext('webgl', { failIfMajorPerformanceCaveat: true }) as WebGLRenderingContext | null);
    if (!gl) return { ok: false, software: false, renderer: 'none' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const software = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { ok: true, software, renderer };
  } catch {
    return { ok: false, software: false, renderer: 'error' };
  }
}

export function detectDevice(preferLite = false): DeviceProfile {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const ua = navigator.userAgent;
  const mobile = /Android|iPhone|iPad|iPod|Mobi/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  const forced = new URLSearchParams(window.location.search).get('quality');
  if (forced === 'high' || forced === 'medium' || forced === 'low' || forced === '2d') {
    return { tier: forced, mobile, reducedMotion, reason: 'forced by ?quality' };
  }
  if (preferLite) return { tier: '2d', mobile, reducedMotion, reason: 'visitor chose the lighter view' };

  const gl = webglInfo();
  if (!gl.ok) return { tier: '2d', mobile, reducedMotion, reason: 'WebGL unavailable' };
  if (gl.software) return { tier: '2d', mobile, reducedMotion, reason: `software renderer (${gl.renderer})` };

  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  if (mobile) {
    if (cores <= 4 || memory <= 2) return { tier: 'low', mobile, reducedMotion, reason: 'modest mobile device' };
    return { tier: 'medium', mobile, reducedMotion, reason: 'capable mobile device' };
  }
  if (cores <= 4 && /intel/i.test(gl.renderer)) return { tier: 'medium', mobile, reducedMotion, reason: 'integrated graphics' };
  return { tier: 'high', mobile, reducedMotion, reason: gl.renderer };
}
