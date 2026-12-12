/** The winter clearing: sky, stars, moon, snowy ground, distant forest, tree skirt. */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createRng } from '../lib/rng';
import { sceneUniforms } from './sceneState';
import { glowTexture, moonTexture } from './textures';

const NIGHT = {
  zenith: new THREE.Color('#050913'),
  mid: new THREE.Color('#0d1730'),
  horizon: new THREE.Color('#2a2440'),
  glow: new THREE.Color('#5a3a3c'),
  fog: new THREE.Color('#141a2e'),
};
const DAY = {
  zenith: new THREE.Color('#8ea6be'),
  mid: new THREE.Color('#c3cfdb'),
  horizon: new THREE.Color('#efe7da'),
  glow: new THREE.Color('#f6e2c8'),
  fog: new THREE.Color('#d9dde2'),
};

function Sky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uDay: sceneUniforms.uDay,
          uNightZenith: { value: NIGHT.zenith },
          uNightMid: { value: NIGHT.mid },
          uNightHorizon: { value: NIGHT.horizon },
          uNightGlow: { value: NIGHT.glow },
          uDayZenith: { value: DAY.zenith },
          uDayMid: { value: DAY.mid },
          uDayHorizon: { value: DAY.horizon },
          uDayGlow: { value: DAY.glow },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uDay;
          uniform vec3 uNightZenith, uNightMid, uNightHorizon, uNightGlow;
          uniform vec3 uDayZenith, uDayMid, uDayHorizon, uDayGlow;
          varying vec3 vDir;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          void main() {
            float h = clamp(vDir.y, -0.2, 1.0);
            vec3 night = mix(uNightHorizon, uNightMid, smoothstep(0.0, 0.25, h));
            night = mix(night, uNightZenith, smoothstep(0.2, 0.85, h));
            night += uNightGlow * exp(-abs(h) * 12.0) * 0.35;
            vec3 day = mix(uDayHorizon, uDayMid, smoothstep(0.0, 0.3, h));
            day = mix(day, uDayZenith, smoothstep(0.25, 0.95, h));
            day += uDayGlow * exp(-abs(h) * 10.0) * 0.2;
            vec3 col = mix(night, day, uDay);
            col += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // dither away banding
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  return (
    <mesh material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[90, 32, 16]} />
    </mesh>
  );
}

function Stars({ count }: { count: number }) {
  const { geometry, material } = useMemo(() => {
    const rng = createRng(404);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const theta = rng.next() * Math.PI * 2;
      const y = 0.06 + Math.pow(rng.next(), 0.7) * 0.94;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(theta) * r * 80, y * 80, Math.sin(theta) * r * 80], i * 3);
      seed[i] = rng.next();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: sceneUniforms.uTime, uDay: sceneUniforms.uDay, uPixel: { value: Math.min(window.devicePixelRatio, 2) } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform float uPixel; varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed * 1.8) + aSeed * 40.0);
          vAlpha = tw * (0.35 + aSeed * 0.65);
          gl_PointSize = (1.0 + aSeed * aSeed * 2.6) * uPixel;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDay; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = (1.0 - smoothstep(0.0, 0.5, d)) * vAlpha * (1.0 - uDay);
          gl_FragColor = vec4(vec3(1.0, 0.96, 0.88) * a, a);
        }`,
    });
    return { geometry, material };
  }, [count]);
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={-9} />;
}

function Moon() {
  const ref = useRef<THREE.Sprite>(null);
  useFrame(() => {
    if (ref.current) (ref.current.material as THREE.SpriteMaterial).opacity = 1 - sceneUniforms.uDay.value * 0.7;
  });
  return (
    <sprite ref={ref} position={[-30, 26, -50]} scale={[14, 14, 1]} renderOrder={-8}>
      <spriteMaterial map={moonTexture()} transparent depthWrite={false} fog={false} toneMapped={false} />
    </sprite>
  );
}

function Ground() {
  const geometry = useMemo(() => {
    const g = new THREE.CircleGeometry(60, 128, 0, Math.PI * 2);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const drift = (Math.sin(x * 0.21) * Math.cos(z * 0.17) + Math.sin(x * 0.07 + z * 0.11) * 1.6) * 0.18;
      const flat = THREE.MathUtils.smoothstep(r, 2.5, 7);
      pos.setY(i, drift * flat + Math.max(0, r - 16) * 0.06);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geometry} receiveShadow={false}>
      <meshStandardMaterial color="#e8edf4" roughness={0.92} metalness={0} envMapIntensity={0.4} />
    </mesh>
  );
}

/** Tiny glints in the snow that catch the tree's light. */
function SnowGlints({ count }: { count: number }) {
  const { geometry, material } = useMemo(() => {
    const rng = createRng(88);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 1.3 + Math.pow(rng.next(), 0.6) * 9;
      const a = rng.next() * Math.PI * 2;
      pos.set([Math.cos(a) * r, 0.015, Math.sin(a) * r], i * 3);
      seed[i] = rng.next();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: sceneUniforms.uTime, uIllum: sceneUniforms.uIllum, uPixel: { value: Math.min(window.devicePixelRatio, 2) } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform float uPixel; uniform float uIllum; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = pow(max(0.0, sin(uTime * (0.4 + aSeed) + aSeed * 60.0)), 18.0) * (0.3 + uIllum * 0.7);
          gl_PointSize = (2.0 + aSeed * 2.5) * uPixel * (6.0 / -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          vec2 p = abs(gl_PointCoord - 0.5);
          float star = max((1.0 - smoothstep(0.0, 0.08, p.x)) * (1.0 - smoothstep(0.0, 0.5, p.y)), (1.0 - smoothstep(0.0, 0.08, p.y)) * (1.0 - smoothstep(0.0, 0.5, p.x)));
          float a = (star + (1.0 - smoothstep(0.0, 0.25, length(p)))) * vA;
          gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * a, a);
        }`,
    });
    return { geometry, material };
  }, [count]);
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

function DistantForest({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const [geometry, material] = useMemo(() => {
    const parts = [0, 1, 2].map((i) => {
      const g = new THREE.ConeGeometry(1 - i * 0.24, 1.3 - i * 0.2, 7, 1);
      g.translate(0, 0.65 + i * 0.55, 0);
      return g.toNonIndexed();
    });
    const merged = new THREE.BufferGeometry();
    const arrays = parts.map((p) => p.attributes.position.array as Float32Array);
    const total = arrays.reduce((n, a) => n + a.length, 0);
    const pos = new Float32Array(total);
    let o = 0;
    for (const a of arrays) {
      pos.set(a, o);
      o += a.length;
    }
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.computeVertexNormals();
    return [merged, new THREE.MeshStandardMaterial({ color: '#0e2019', roughness: 1, flatShading: true })];
  }, []);
  useLayoutEffect(() => {
    const rng = createRng(11);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const mats: THREE.Matrix4[] = [];
    for (let i = 0; i < count; i++) {
      const a = rng.next() * Math.PI * 2;
      // Keep the view behind the tree open and framed.
      const r = 13 + rng.next() * 22;
      const h = rng.range(2.2, 5.5);
      p.set(Math.cos(a) * r, -0.2 + Math.max(0, r - 16) * 0.06, Math.sin(a) * r);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.next() * 6);
      s.set(h * 0.42, h, h * 0.42);
      mats.push(m.compose(p, q, s).clone());
    }
    if (!ref.current) return;
    mats.forEach((mat, i) => ref.current!.setMatrixAt(i, mat));
    ref.current.instanceMatrix.needsUpdate = true;
  }, [count]);
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />;
}

function TreeSkirt() {
  const [geometry, trim] = useMemo(() => {
    const g = new THREE.RingGeometry(0.1, 1.45, 96, 3);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const a = Math.atan2(z, x);
      pos.setY(i, 0.03 + Math.sin(a * 9) * 0.025 * (r / 1.45) - Math.pow(r / 1.45, 3) * 0.02);
    }
    g.computeVertexNormals();
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 200; i++) {
      const a = (i / 200) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 1.45, 0.03 + Math.sin(a * 9) * 0.025 - 0.02, Math.sin(a) * 1.45));
    }
    const trimGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 200, 0.018, 6, true);
    return [g, trimGeo];
  }, []);
  return (
    <group>
      <mesh geometry={geometry}>
        <meshPhysicalMaterial color="#5a1623" roughness={0.95} sheen={1} sheenColor="#b0485a" sheenRoughness={0.4} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={trim}>
        <meshStandardMaterial color="#d9b56e" metalness={1} roughness={0.3} />
      </mesh>
    </group>
  );
}

function LightPool() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!ref.current) return;
    const m = ref.current.material as THREE.MeshBasicMaterial;
    m.opacity = sceneUniforms.uIllum.value * sceneUniforms.uGlow.value * (0.55 - sceneUniforms.uDay.value * 0.4);
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position={[0, 0.05, 0]}>
      <planeGeometry args={[7.5, 7.5]} />
      <meshBasicMaterial
        map={glowTexture('rgba(255,170,90,1)', 'rgba(255,150,70,0)', 256)}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
        opacity={0}
      />
    </mesh>
  );
}

/** Fog, background and lights that follow the day/night blend. */
function Atmosphere() {
  const scene = useThree((s) => s.scene);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);
  const fog = useMemo(() => new THREE.FogExp2(NIGHT.fog.clone(), 0.032), []);
  useLayoutEffect(() => {
    scene.fog = fog;
    scene.background = NIGHT.zenith.clone();
    return () => {
      scene.fog = null;
    };
  }, [scene, fog]);
  const tmp = new THREE.Color();
  useFrame(() => {
    const d = sceneUniforms.uDay.value;
    fog.color.copy(tmp.copy(NIGHT.fog).lerp(DAY.fog, d));
    fog.density = THREE.MathUtils.lerp(0.032, 0.022, d);
    if (hemi.current) {
      hemi.current.intensity = THREE.MathUtils.lerp(0.95, 1.6, d);
      hemi.current.color.set('#3a4a72').lerp(tmp.set('#e6eef6'), d);
      hemi.current.groundColor.set('#1a1410').lerp(tmp.set('#b9ab95'), d);
    }
    if (key.current) {
      key.current.intensity = THREE.MathUtils.lerp(0.9, 2.4, d);
      key.current.color.set('#9fb4e0').lerp(tmp.set('#fff1dc'), d);
      key.current.position.set(THREE.MathUtils.lerp(-6, 6, d), THREE.MathUtils.lerp(9, 10, d), THREE.MathUtils.lerp(-5, 7, d));
    }
  });
  return (
    <>
      <hemisphereLight ref={hemi} />
      <directionalLight ref={key} />
      {/* Warm fill from the lights inside the tree, at three angles. */}
      {[0, 2.09, 4.19].map((a, i) => (
        <WarmFill key={a} angle={a} y={1.2 + i * 1.1} />
      ))}
    </>
  );
}

function WarmFill({ angle, y }: { angle: number; y: number }) {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(() => {
    if (!ref.current) return;
    const flicker = 1 + Math.sin(sceneUniforms.uTime.value * 1.3 + angle * 3) * 0.05;
    ref.current.intensity = sceneUniforms.uIllum.value * sceneUniforms.uGlow.value * (1 - sceneUniforms.uDay.value * 0.6) * 0.9 * flicker;
    ref.current.color.copy(sceneUniforms.uLightColor.value);
  });
  const r = 1.75 - y * 0.25;
  return <pointLight ref={ref} position={[Math.sin(angle) * r, y, Math.cos(angle) * r]} distance={3.4} decay={1.6} />;
}

export function World({ tier }: { tier: 'high' | 'medium' | 'low' }) {
  return (
    <group>
      <Atmosphere />
      <Sky />
      <Stars count={tier === 'high' ? 1400 : tier === 'medium' ? 900 : 600} />
      <Moon />
      <Ground />
      <SnowGlints count={tier === 'low' ? 160 : 360} />
      <DistantForest count={tier === 'low' ? 46 : 80} />
      <TreeSkirt />
      <LightPool />
    </group>
  );
}
