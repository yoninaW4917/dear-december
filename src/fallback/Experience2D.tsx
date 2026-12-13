import { motion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ORNAMENTS } from '../../supabase/functions/_shared/catalog';
import { audio } from '../audio/engine';
import { ArrowLeft, ArrowRight } from '../components/icons';
import { describeSlot } from '../flow/slots';
import { view as sharedView } from '../flow/view';
import { fromLabel, sealedLabel } from '../lib/labels';
import { OrnamentSvg } from '../ornaments/OrnamentSvg';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import { DETAIL, generateTree } from '../tree/generator';
import { GLOW_TINT, LIGHT_PALETTES, litFraction } from '../tree/lights';
import { getSlots, spotOf } from '../tree/shape';
import type { Appearance, PublicOrnament, SceneMode } from '../types';
import { paintTree, project, projectLights, type ProjectedLight, type View2D } from './paintTree';

const TAU = Math.PI * 2;
/** Ornament height in world units for the flat view (a touch larger than 3D, for fingers). */
const ORNAMENT_H = 0.19 * 1.45;

const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const nearestAngle = (from: number, to: number) => from + ((((to - from) % TAU) + TAU + Math.PI) % TAU) - Math.PI;

interface Props {
  appearance: Appearance;
  sceneMode: SceneMode;
  reducedMotion: boolean;
  paused: boolean;
}

/**
 * The lightweight experience: the same procedural tree painted onto a canvas,
 * with ornaments as real buttons. Used on devices without (good) WebGL.
 */
export default function Experience2D({ appearance, sceneMode, reducedMotion, paused }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const treeCanvas = useRef<HTMLCanvasElement>(null);
  const lightCanvas = useRef<HTMLCanvasElement>(null);
  const snowCanvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [rot, setRot] = useState(0);
  const [moving, setMoving] = useState(false);
  const rotRef = useRef(0);
  const anim = useRef(0);

  const ornaments = useTreeStore((s) => s.ornaments);
  const season = useTreeStore((s) => s.season);
  const lastArrival = useTreeStore((s) => s.lastArrival);
  const phase = useExperience((s) => s.phase);
  const hanging = useExperience((s) => s.hanging);
  const chosen = useExperience((s) => s.chosenSlot);
  const draft = useExperience((s) => s.draft);
  const selectedId = useExperience((s) => s.selectedId);
  const revealMode = useExperience((s) => s.revealMode);
  const sparkleAt = useExperience((s) => s.sparkleAt);
  const blizzardUntil = useExperience((s) => s.blizzardUntil);
  const focusAngle = useExperience((s) => s.focusAngle);
  const day = sceneMode === 'day';
  const model = useMemo(() => generateTree(DETAIL.paint), []);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(() => {
    const { w, h } = size;
    const k = Math.max(40, Math.min((h - 220) / 5.6, (w - 12) / 4.4, 150));
    const boxW = Math.ceil(4.6 * k);
    const boxH = Math.ceil(5.7 * k);
    const top = Math.max(56, 64 + (h - 64 - 170 - boxH) / 2);
    return { k, boxW, boxH, left: (w - boxW) / 2, top };
  }, [size]);

  const view2d: View2D = useMemo(() => ({ rot, k: layout.k, cx: layout.boxW / 2, groundY: layout.boxH - 0.12 * layout.k }), [rot, layout]);

  // ── Rotation (buttons, swipes, keyboard focus) ────────────────────────────
  const rotateTo = (to: number, animate = true) => {
    cancelAnimationFrame(anim.current);
    const from = rotRef.current;
    if (!animate || reducedMotion) {
      rotRef.current = to;
      sharedView.azimuth = to;
      setRot(to);
      return;
    }
    const start = performance.now();
    setMoving(true);
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / 520);
      const e = 1 - Math.pow(1 - t, 3);
      const v = from + (to - from) * e;
      rotRef.current = v;
      sharedView.azimuth = v;
      setRot(v);
      if (t < 1) anim.current = requestAnimationFrame(step);
      else setMoving(false);
    };
    anim.current = requestAnimationFrame(step);
  };
  const turn = (dir: 1 | -1) => {
    audio.play('whoosh');
    rotateTo(rotRef.current + (dir * TAU) / 8);
  };

  useEffect(() => {
    if (focusAngle) rotateTo(nearestAngle(rotRef.current, focusAngle.angle));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusAngle]);
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  const drag = useRef<{ x: number; rot: number; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, rot: rotRef.current, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 8) {
      d.moved = true;
      setMoving(true);
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    if (d.moved) rotateTo(d.rot - dx / (layout.k * 1.6), false);
  };
  const onPointerUp = () => {
    if (drag.current?.moved) setMoving(false);
    window.setTimeout(() => (drag.current = null), 0);
  };
  const wasDrag = () => drag.current?.moved === true;

  // ── Paint the tree ────────────────────────────────────────────────────────
  useLayoutEffect(() => {
    const canvas = treeCanvas.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = layout.boxW * dpr;
    canvas.height = layout.boxH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, layout.boxW, layout.boxH);
    paintTree(ctx, model, view2d, {
      day,
      glow: hexToRgb(GLOW_TINT[appearance.lights]),
      stride: moving ? 3 : 1,
      topper: appearance.topper,
      garland: appearance.garland,
    });
  }, [model, view2d, layout, day, appearance.lights, appearance.topper, appearance.garland, moving, dpr]);

  // ── Fairy lights: their own small canvas so twinkling never repaints needles
  const lit = litFraction(ornaments.length);
  const projectedLights = useMemo<ProjectedLight[]>(() => projectLights(model, view2d, LIGHT_PALETTES[appearance.lights], lit), [model, view2d, appearance.lights, lit]);
  const boostUntil = useRef(0);
  useEffect(() => {
    if (sparkleAt || lastArrival) boostUntil.current = performance.now() + 2600;
  }, [sparkleAt, lastArrival]);

  useEffect(() => {
    const canvas = lightCanvas.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = layout.boxW * dpr;
    canvas.height = layout.boxH * dpr;
    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, layout.boxW, layout.boxH);
      ctx.globalCompositeOperation = 'lighter';
      const t = now / 1000;
      const boost = Math.max(0, (boostUntil.current - now) / 2600);
      const r = Math.max(2, layout.k * 0.075);
      for (const l of projectedLights) {
        if (!l.lit) continue;
        const tw = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(t * (1.4 + boost * 6) + l.phase * 6.28);
        const a = (day ? 0.35 : 0.9) * (0.25 + 0.75 * l.front) * tw * (1 + boost * 0.8);
        const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, r * (1 + boost * 0.6));
        g.addColorStop(0, `rgba(255,250,235,${Math.min(1, a)})`);
        g.addColorStop(0.25, l.color + 'cc');
        g.addColorStop(1, l.color + '00');
        ctx.globalAlpha = Math.min(1, a);
        ctx.fillStyle = g;
        ctx.fillRect(l.x - r * 1.6, l.y - r * 1.6, r * 3.2, r * 3.2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const fast = now < boostUntil.current;
      if (now - last < (fast ? 33 : 80)) return;
      last = now;
      draw(now);
    };
    draw(performance.now());
    if (!reducedMotion && !paused) raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [projectedLights, layout, dpr, reducedMotion, paused, day]);

  // ── Snow ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = snowCanvas.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || reducedMotion || appearance.snow === 'still') {
      ctx?.clearRect(0, 0, canvas?.width ?? 0, canvas?.height ?? 0);
      return;
    }
    const { w, h } = size;
    canvas.width = w;
    canvas.height = h;
    const base = Math.min(110, Math.round((w * h) / 9000));
    const count = appearance.snow === 'flurry' ? base * 1.6 : base;
    const flakes = Array.from({ length: Math.round(count * 1.8) }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.6 + Math.random() * 1.9,
      s: 14 + Math.random() * 30,
      p: Math.random() * TAU,
      on: i < count,
    }));
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      if (dt < 1 / 32) return;
      last = now;
      const storm = now < blizzardUntil;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = day ? 'rgba(255,255,255,0.85)' : 'rgba(240,244,255,0.8)';
      for (const f of flakes) {
        if (!f.on && !storm) continue;
        f.y += f.s * dt * (storm ? 2.6 : 1);
        f.x += Math.sin(now / 1400 + f.p) * 8 * dt + (storm ? 40 * dt : 0);
        if (f.y > h + 4) {
          f.y = -4;
          f.x = Math.random() * w;
        }
        if (f.x > w + 4) f.x = -4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, TAU);
        ctx.fill();
      }
    };
    if (!paused) raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [size, reducedMotion, appearance.snow, paused, day, blizzardUntil]);

  // ── Ornaments as buttons ──────────────────────────────────────────────────
  const slots = getSlots();
  const seen = useRef<Set<string> | null>(null);
  if (seen.current === null) seen.current = new Set(ornaments.map((o) => o.id));
  const list: PublicOrnament[] = hanging && !ornaments.some((o) => o.slot === hanging.slot) ? [...ornaments, hanging] : ornaments;
  const taken = new Set(ornaments.map((o) => o.slot));
  const placing = phase === 'place';

  const placed = list
    .map((o) => {
      const s = spotOf(o);
      const p = project(view2d, s.x, s.y, s.z);
      const front = p.depth / (s.radius || 1);
      return { o, p, front };
    })
    .filter((v) => v.front > -0.25)
    .sort((a, b) => a.p.depth - b.p.depth);

  const selected = placed.find((v) => v.o.id === selectedId);
  const hPx = ORNAMENT_H * layout.k;

  const freeSlots = placing
    ? slots
        .filter((s) => !taken.has(s.id))
        .map((s) => ({ s, p: project(view2d, s.x, s.y, s.z) }))
        .filter((v) => v.p.depth / (v.s.radius || 1) > 0.3)
    : [];
  const chosenSlot = chosen !== null ? slots[chosen] : null;
  const chosenP = chosenSlot ? project(view2d, chosenSlot.x, chosenSlot.y, chosenSlot.z) : null;

  useEffect(() => {
    for (const o of ornaments) seen.current?.add(o.id);
  }, [ornaments]);

  const groundTop = layout.top + view2d.groundY - 0.32 * layout.k;

  return (
    <div ref={host} className="flat" aria-label="Christmas tree (lightweight view)">
      <div className={`flat__sky flat__sky--night`} style={{ opacity: day ? 0 : 1 }} />
      <div className={`flat__sky flat__sky--day`} style={{ opacity: day ? 1 : 0 }} />
      {!day && <div className="flat__moon" aria-hidden />}
      <div
        className="flat__ground"
        style={{
          top: groundTop,
          height: 'auto',
          bottom: 0,
          background: day ? undefined : 'linear-gradient(180deg, #46506b 0%, #2a3149 38%, #161c2e 100%)',
          transition: 'background 1.2s',
        }}
        aria-hidden
      />
      {!day && <div className="flat__glow" style={{ top: groundTop - layout.k * 0.6, bottom: 'auto' }} aria-hidden />}

      <div
        className="flat__tree"
        style={{ left: layout.left, top: layout.top, width: layout.boxW, height: layout.boxH, translate: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <canvas ref={treeCanvas} aria-hidden style={{ position: 'absolute', inset: 0 }} />
        <canvas ref={lightCanvas} aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />

        {placed.map(({ o, p, front }) => {
          const pending = o === hanging;
          const fresh = !seen.current?.has(o.id);
          const w = hPx * p.p;
          return (
            <motion.button
              key={o.id}
              type="button"
              tabIndex={-1}
              aria-hidden
              className="flat__ornament"
              initial={fresh || pending ? { y: -hPx * 2.5, opacity: 0 } : false}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 120, damping: 11 }}
              style={{
                left: p.x,
                top: p.y,
                width: w,
                padding: 0,
                border: 0,
                background: 'none',
                zIndex: 100 + Math.round(p.depth * 40),
                filter: `brightness(${(0.55 + 0.45 * Math.max(0, Math.min(1, 0.5 + front * 0.5))) * (day ? 1.05 : 1)})`,
                ['--sway' as string]: `${4 + (o.slot % 5) * 0.6}s`,
                pointerEvents: placing ? 'none' : 'auto',
                cursor: 'pointer',
              }}
              onClick={() => {
                if (wasDrag() || placing) return;
                const exp = useExperience.getState();
                if (exp.revealMode) {
                  audio.play('select');
                  exp.openLetter(o.id);
                  return;
                }
                audio.play('hover');
                exp.setSelected(exp.selectedId === o.id ? null : o.id);
              }}
            >
              <OrnamentSvg kind={o.kind} color={o.color} finish={o.finish} size="100%" hook />
            </motion.button>
          );
        })}

        {selected && !placing && (
          <div className="flat__label" style={{ left: selected.p.x, top: selected.p.y + hPx * 1.05 }}>
            <div className="ornament-label" role="status">
              <span className="ornament-label__name">{ORNAMENTS[selected.o.kind].name}</span>
              <span className="ornament-label__from">{fromLabel(selected.o.display_name)}</span>
              <span className="ornament-label__seal">{revealMode ? 'Tap to open the letter' : sealedLabel(season?.unlock_at, season?.timezone)}</span>
            </div>
          </div>
        )}

        {placing &&
          freeSlots.map(({ s, p }) => (
            <button
              key={s.id}
              type="button"
              className="flat__slot"
              aria-pressed={chosen === s.id}
              aria-label={`Hang it here, ${describeSlot(s.id)}`}
              style={{ left: p.x, top: p.y + 0.06 * layout.k, zIndex: 400, border: 0, padding: 0 }}
              onClick={() => {
                if (wasDrag()) return;
                audio.play('select');
                useExperience.getState().chooseSlot(s.id);
              }}
            />
          ))}

        {placing && chosenP && (
          <div className="flat__ornament" style={{ left: chosenP.x, top: chosenP.y, width: hPx * chosenP.p, opacity: 0.85, zIndex: 450, pointerEvents: 'none' }} aria-hidden>
            <OrnamentSvg kind={draft.kind} color={draft.color} finish={draft.finish} size="100%" hook />
          </div>
        )}
      </div>

      {(phase === 'explore' || placing) && (
        <>
          <button type="button" className="icon-btn flat__turn" style={{ left: 'max(10px, env(safe-area-inset-left))', zIndex: 12 }} onClick={() => turn(-1)} aria-label="Turn the tree left">
            <ArrowLeft />
          </button>
          <button type="button" className="icon-btn flat__turn" style={{ right: 'max(10px, env(safe-area-inset-right))', zIndex: 12 }} onClick={() => turn(1)} aria-label="Turn the tree right">
            <ArrowRight />
          </button>
        </>
      )}
      <canvas ref={snowCanvas} aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 6 }} />
    </div>
  );
}
