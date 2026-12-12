/**
 * Illustrated (2D) versions of every ornament — used in the ornament box,
 * letters, the dashboard and the 2D tree. Lit from the upper left to match
 * the 3D scene.
 */
import { memo, useId, type ReactNode } from 'react';
import type { ColorKey, FinishKey, OrnamentKind } from '../types';
import { ACCENT, COLORS } from './palette';
import { crescentPoints, PATHS, pointsToPath, profileToPath, PROFILES, smoothProfile, starPoints } from './shapes';

interface Props {
  kind: OrnamentKind;
  color: ColorKey;
  finish: FinishKey;
  size?: number | string;
  className?: string;
  title?: string;
  /** Draw the short hook wire above the loop. */
  hook?: boolean;
}

interface Paint {
  body: string;
  sheen: string;
  gold: string;
  goldFlat: string;
  spec: string;
  glitter: string;
  pearl: string;
  base: string;
  light: string;
  deep: string;
  finish: FinishKey;
}

const smoothPath = (profile: Parameters<typeof smoothProfile>[0]) => profileToPath(smoothProfile(profile, 5));
const TEARDROP = smoothPath(PROFILES.teardrop);
const BELL = smoothPath(PROFILES.bell);
const MUSHROOM_CAP = smoothPath(PROFILES.mushroomCap);
const MUSHROOM_STEM = smoothPath(PROFILES.mushroomStem);
const ACORN_NUT = smoothPath(PROFILES.acornNut);
const ACORN_CAP = smoothPath(PROFILES.acornCap);
const BALLOON = smoothPath(PROFILES.balloon);
const STAR = starPoints(0, 54, 46, 19);
const CRESCENT = pointsToPath(crescentPoints());

/** Overlay that sells the finish: specular, glitter, pearl, velvet rim. */
function FinishOverlay({ p, shape }: { p: Paint; shape: ReactNode }) {
  return (
    <>
      {p.finish === 'glitter' && <g fill={p.glitter}>{shape}</g>}
      {p.finish === 'pearl' && <g fill={p.pearl}>{shape}</g>}
      {(p.finish === 'glass' || p.finish === 'metallic' || p.finish === 'pearl') && <g fill={p.sheen}>{shape}</g>}
      {p.finish === 'velvet' && <g fill="none" stroke={p.light} strokeOpacity={0.35} strokeWidth={1.4}>{shape}</g>}
    </>
  );
}

function Cap({ p, y, w = 15, h = 8 }: { p: Paint; y: number; w?: number; h?: number }) {
  return (
    <g>
      <ellipse cx={0} cy={y - 7} rx={5} ry={6} fill="none" stroke={p.goldFlat} strokeWidth={1.8} />
      <rect x={-w / 2} y={y} width={w} height={h} rx={1.6} fill={p.gold} />
      <rect x={-w / 2} y={y + h * 0.42} width={w} height={1} fill={ACCENT.goldDeep} opacity={0.5} />
    </g>
  );
}

function Loop({ p, y }: { p: Paint; y: number }) {
  return <ellipse cx={0} cy={y} rx={4.5} ry={5.5} fill="none" stroke={p.goldFlat} strokeWidth={1.8} />;
}

function Highlight({ cx, cy, rx, ry, rotate = -30, opacity = 0.55 }: { cx: number; cy: number; rx: number; ry: number; rotate?: number; opacity?: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fff" opacity={opacity} transform={`rotate(${rotate} ${cx} ${cy})`} />;
}

function art(kind: OrnamentKind, p: Paint, color: ColorKey): ReactNode {
  const c = COLORS[color];
  const glossy = p.finish === 'glass' || p.finish === 'metallic' || p.finish === 'pearl';
  switch (kind) {
    case 'glass-bauble': {
      const shape = <circle cx={0} cy={56} r={40} />;
      return (
        <>
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          {glossy && <Highlight cx={-15} cy={38} rx={11} ry={6} />}
          <Cap p={p} y={10} />
        </>
      );
    }
    case 'ribbed-bauble': {
      const shape = <ellipse cx={0} cy={55} rx={41} ry={38} />;
      return (
        <>
          <g fill={p.body}>{shape}</g>
          {[-30, -18, -6, 6, 18, 30].map((x) => (
            <ellipse key={x} cx={0} cy={55} rx={Math.abs(x) + 0.5} ry={38} fill="none" stroke={p.deep} strokeOpacity={0.28} strokeWidth={1.2} />
          ))}
          <FinishOverlay p={p} shape={shape} />
          {glossy && <Highlight cx={-16} cy={37} rx={9} ry={5} />}
          <Cap p={p} y={11} w={14} />
        </>
      );
    }
    case 'teardrop': {
      const shape = <path d={TEARDROP} />;
      return (
        <>
          <g fill={p.body}>{shape}</g>
          <path d="M-8,30 C-14,46 -12,70 -4,96" fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" />
          <path d="M0,28 C10,50 9,80 2,110" fill="none" stroke={p.deep} strokeOpacity={0.25} strokeWidth={1.2} />
          <FinishOverlay p={p} shape={shape} />
          <Cap p={p} y={9} w={12} h={7} />
        </>
      );
    }
    case 'golden-star': {
      const facets = STAR.map((pt, i) => {
        const next = STAR[(i + 1) % STAR.length];
        const lightSide = i % 2 === 0;
        return (
          <path
            key={i}
            d={`M0,54 L${pt[0]},${pt[1]} L${next[0]},${next[1]} Z`}
            fill={lightSide ? p.light : p.deep}
            opacity={lightSide ? 0.55 : 0.45}
          />
        );
      });
      const shape = <path d={pointsToPath(STAR)} />;
      return (
        <>
          <Loop p={p} y={4.5} />
          <g fill={p.body}>{shape}</g>
          {facets}
          <FinishOverlay p={p} shape={shape} />
        </>
      );
    }
    case 'velvet-bow': {
      const parts = (
        <>
          <path d={PATHS.bowTailLeft} />
          <path d={PATHS.bowTailRight} />
          <path d={PATHS.bowLoopLeft} />
          <path d={PATHS.bowLoopRight} />
        </>
      );
      return (
        <>
          <g fill={p.body}>{parts}</g>
          <path d="M-8,40 C-18,33 -32,30 -36,35" fill="none" stroke={p.deep} strokeOpacity={0.45} strokeWidth={1.4} />
          <path d="M8,40 C18,33 32,30 36,35" fill="none" stroke={p.deep} strokeOpacity={0.45} strokeWidth={1.4} />
          <FinishOverlay p={p} shape={parts} />
          <rect x={-7} y={36} width={14} height={13} rx={4} fill={p.body} stroke={p.deep} strokeOpacity={0.35} />
          <Loop p={p} y={30} />
          <line x1={0} y1={34} x2={0} y2={37} stroke={p.goldFlat} strokeWidth={1.6} />
        </>
      );
    }
    case 'snowflake': {
      const arms = Array.from({ length: 6 }, (_, i) => i * 60);
      return (
        <>
          <Loop p={p} y={5} />
          <g transform="translate(0 52)" stroke={p.body} strokeLinecap="round" fill="none">
            {arms.map((a) => (
              <g key={a} transform={`rotate(${a})`}>
                <line x1={0} y1={0} x2={0} y2={-42} strokeWidth={5} />
                <line x1={0} y1={-22} x2={-10} y2={-31} strokeWidth={3.6} />
                <line x1={0} y1={-22} x2={10} y2={-31} strokeWidth={3.6} />
                <line x1={0} y1={-33} x2={-6.5} y2={-39} strokeWidth={3} />
                <line x1={0} y1={-33} x2={6.5} y2={-39} strokeWidth={3} />
              </g>
            ))}
            <circle r={7} fill={p.body} stroke="none" />
            {p.finish !== 'glass' && (
              <g stroke={p.light} strokeOpacity={0.7} strokeWidth={1.2}>
                {arms.map((a) => (
                  <line key={a} transform={`rotate(${a})`} x1={-0.8} y1={-6} x2={-0.8} y2={-38} />
                ))}
              </g>
            )}
          </g>
        </>
      );
    }
    case 'crescent-moon': {
      const shape = <path d={CRESCENT} />;
      return (
        <>
          <Loop p={p} y={7} />
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          <path d="M-28,40 C-34,58 -26,78 -8,88" fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={2.4} strokeLinecap="round" />
        </>
      );
    }
    case 'gingerbread-house': {
      return (
        <>
          <Loop p={p} y={7} />
          <rect x={-31} y={52} width={62} height={46} rx={3} fill={ACCENT.ginger} stroke={ACCENT.gingerDeep} strokeOpacity={0.4} />
          <rect x={-31} y={52} width={14} height={46} rx={3} fill={ACCENT.gingerDeep} opacity={0.18} />
          <path d="M-40,56 L0,16 L40,56 L33,60 L0,27 L-33,60 Z" fill={p.body} />
          <path d="M-40,56 L0,16 L40,56" fill="none" stroke={ACCENT.ivory} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
          {[-28, -18, -8, 8, 18, 28].map((x) => (
            <circle key={x} cx={x} cy={60 - Math.abs(x) * 0.15} r={2.2} fill={ACCENT.ivory} />
          ))}
          <rect x={-7} y={74} width={14} height={24} rx={7} fill={ACCENT.gingerDeep} />
          <circle cx={3.5} cy={87} r={1.3} fill={ACCENT.gold} />
          <rect x={-25} y={64} width={11} height={11} rx={1.5} fill={ACCENT.window} />
          <rect x={14} y={64} width={11} height={11} rx={1.5} fill={ACCENT.window} />
          <path d="M-19.5,64 V75 M-25,69.5 H-14 M19.5,64 V75 M14,69.5 H25" stroke={ACCENT.ivory} strokeWidth={1.4} />
          <path d="M-31,96 Q-26,92 -21,96 T-11,96 T-1,96 T9,96 T19,96 T31,96" fill="none" stroke={ACCENT.ivory} strokeWidth={2} />
          <rect x={16} y={24} width={9} height={18} fill={p.body} />
          <rect x={14.5} y={22} width={12} height={4} rx={1.5} fill={ACCENT.ivory} />
        </>
      );
    }
    case 'candy-cane': {
      const d = 'M-8,112 L-8,34 C-8,14 26,14 26,34 L26,40';
      return (
        <>
          <path d={d} fill="none" stroke={ACCENT.ivory} strokeWidth={12} strokeLinecap="round" />
          <path d={d} fill="none" stroke={p.body} strokeWidth={12} strokeLinecap="butt" strokeDasharray="5 6" />
          <path d={d} fill="none" stroke={p.deep} strokeOpacity={0.25} strokeWidth={12} strokeDasharray="1.5 9.5" strokeDashoffset={-3.5} />
          <path d="M-11,108 L-11,36 C-11,22 4,15 15,18" fill="none" stroke="#fff" strokeOpacity={glossy ? 0.55 : 0.3} strokeWidth={2.2} strokeLinecap="round" />
          {p.finish === 'glitter' && <path d={d} fill="none" stroke={p.glitter} strokeWidth={12} />}
        </>
      );
    }
    case 'bell': {
      const shape = <path d={BELL} />;
      return (
        <>
          <circle cx={0} cy={84} r={6} fill={p.gold} />
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          <path d="M-6,26 C-9,40 -12,56 -22,68" fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={2.4} strokeLinecap="round" />
          <ellipse cx={0} cy={79} rx={35} ry={3} fill={p.deep} opacity={0.5} />
          <path d="M-2,16 C-10,8 -20,10 -16,16 C-13,20 -6,18 -2,16 Z M2,16 C10,8 20,10 16,16 C13,20 6,18 2,16 Z" fill={COLORS.burgundy.base} />
          <Loop p={p} y={8} />
        </>
      );
    }
    case 'tiny-present': {
      const ribbon = color === 'champagne' || color === 'ivory' ? COLORS.burgundy.base : ACCENT.gold;
      const shape = <rect x={-30} y={38} width={60} height={56} rx={2.5} />;
      return (
        <>
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          <rect x={-30} y={38} width={60} height={8} fill="#000" opacity={0.12} />
          <rect x={-5} y={38} width={10} height={56} fill={ribbon} />
          <rect x={-30} y={60} width={60} height={10} fill={ribbon} />
          <path d="M-1,36 C-10,22 -26,22 -22,32 C-20,38 -10,38 -1,36 Z M1,36 C10,22 26,22 22,32 C20,38 10,38 1,36 Z" fill={ribbon} />
          <circle cx={0} cy={35} r={4} fill={ribbon} />
          <Loop p={p} y={24} />
        </>
      );
    }
    case 'heart': {
      const shape = <path d={PATHS.heart} />;
      return (
        <>
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          {glossy && <Highlight cx={-24} cy={28} rx={9} ry={5} rotate={-40} />}
          <Cap p={p} y={14} w={10} h={7} />
        </>
      );
    }
    case 'cat': {
      const shape = <path d={PATHS.cat} />;
      const eye = color === 'midnight' ? '#e7c66a' : '#5d8a5e';
      return (
        <>
          <Loop p={p} y={14} />
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          <path d="M-14,50.5 C-6,54 6,54 14,50.5" fill="none" stroke={p.deep} strokeOpacity={0.4} strokeWidth={1.4} />
          <ellipse cx={-7} cy={35} rx={2.6} ry={3.6} fill={eye} />
          <ellipse cx={7} cy={35} rx={2.6} ry={3.6} fill={eye} />
          <ellipse cx={-7} cy={35} rx={0.9} ry={2.8} fill={ACCENT.ink} />
          <ellipse cx={7} cy={35} rx={0.9} ry={2.8} fill={ACCENT.ink} />
          <path d="M-2,41 L2,41 L0,43.5 Z" fill="#c98a8a" />
          <path d="M-14,52 C-6,57 6,57 14,52" fill="none" stroke={COLORS.burgundy.base} strokeWidth={3} />
          <circle cx={0} cy={57} r={3} fill={ACCENT.gold} />
        </>
      );
    }
    case 'teddy-bear': {
      const muzzle = c.light;
      return (
        <>
          <Loop p={p} y={6} />
          <circle cx={-15} cy={20} r={8} fill={p.body} />
          <circle cx={15} cy={20} r={8} fill={p.body} />
          <circle cx={-15} cy={20} r={4.2} fill={muzzle} />
          <circle cx={15} cy={20} r={4.2} fill={muzzle} />
          <ellipse cx={-23} cy={64} rx={8} ry={13} fill={p.body} transform="rotate(25 -23 64)" />
          <ellipse cx={23} cy={64} rx={8} ry={13} fill={p.body} transform="rotate(-25 23 64)" />
          <ellipse cx={0} cy={70} rx={23} ry={25} fill={p.body} />
          <ellipse cx={0} cy={73} rx={13} ry={15} fill={muzzle} opacity={0.75} />
          <ellipse cx={-13} cy={93} rx={10} ry={8} fill={p.body} />
          <ellipse cx={13} cy={93} rx={10} ry={8} fill={p.body} />
          <ellipse cx={-13} cy={94} rx={5.5} ry={4.5} fill={muzzle} />
          <ellipse cx={13} cy={94} rx={5.5} ry={4.5} fill={muzzle} />
          <circle cx={0} cy={33} r={20} fill={p.body} />
          <ellipse cx={0} cy={39} rx={9} ry={7} fill={muzzle} />
          <ellipse cx={0} cy={36} rx={3.4} ry={2.4} fill={ACCENT.ink} />
          <path d="M0,38.5 V41.5 M-3,43 Q0,45 3,43" stroke={ACCENT.ink} strokeWidth={1} fill="none" />
          <circle cx={-7} cy={29} r={2} fill={ACCENT.ink} />
          <circle cx={7} cy={29} r={2} fill={ACCENT.ink} />
          <circle cx={-6.4} cy={28.4} r={0.6} fill="#fff" />
          <circle cx={7.6} cy={28.4} r={0.6} fill="#fff" />
          <path d="M-1,51 C-9,44 -16,48 -13,53 C-11,56 -5,54 -1,51 Z M1,51 C9,44 16,48 13,53 C11,56 5,54 1,51 Z" fill={COLORS.burgundy.base} />
          <circle cx={0} cy={51} r={2.6} fill={COLORS.burgundy.light} />
          <g fill="none" stroke={c.light} strokeOpacity={0.25} strokeWidth={1.2}>
            <circle cx={0} cy={33} r={19.4} />
            <ellipse cx={0} cy={70} rx={22.4} ry={24.4} />
          </g>
        </>
      );
    }
    case 'rocking-horse': {
      const shape = <path d={PATHS.horse} />;
      return (
        <>
          <Loop p={p} y={26} />
          <path d={PATHS.rocker} fill={p.gold} />
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          <path d="M-26,5 C-20,8 -15,14 -12,26 C-11,30 -14,32 -16,28 C-18,20 -22,12 -27,8 Z" fill={p.deep} opacity={0.55} />
          <path d={PATHS.horseSaddle} fill={color === 'burgundy' ? ACCENT.gold : COLORS.burgundy.base} />
          <circle cx={-32} cy={12} r={1.6} fill={ACCENT.ink} />
          <path d="M37,40 C44,40 47,46 46,52" fill="none" stroke={p.deep} strokeOpacity={0.5} strokeWidth={1.4} />
        </>
      );
    }
    case 'envelope': {
      return (
        <>
          <Loop p={p} y={10} />
          <line x1={0} y1={15} x2={0} y2={30} stroke={p.goldFlat} strokeWidth={1.4} />
          <rect x={-38} y={30} width={76} height={54} rx={2.5} fill={p.body} />
          <path d="M-38,84 L0,58 L38,84" fill="none" stroke={p.deep} strokeOpacity={0.3} strokeWidth={1.2} />
          <path d="M-38,32 L0,62 L38,32 L38,30 L-38,30 Z" fill={c.light} stroke={p.deep} strokeOpacity={0.3} strokeWidth={1} />
          <circle cx={0} cy={60} r={9.5} fill={color === 'midnight' || color === 'evergreen' ? ACCENT.gold : COLORS.burgundy.base} />
          <circle cx={0} cy={60} r={6.5} fill="none" stroke="#000" strokeOpacity={0.18} strokeWidth={1.4} />
          <text x={0} y={63.6} textAnchor="middle" fontSize={10} fontFamily="Cormorant Garamond Variable, serif" fontStyle="italic" fill="#000" fillOpacity={0.35}>
            D
          </text>
        </>
      );
    }
    case 'pearl': {
      const shape = <circle cx={0} cy={52} r={34} />;
      const strand = (tilt: number) =>
        Array.from({ length: 22 }, (_, i) => {
          const a = (i / 22) * Math.PI * 2;
          const x = Math.cos(a) * 35;
          const y = Math.sin(a) * 35 * Math.cos(tilt);
          const front = Math.sin(a) > -0.2;
          return front ? <circle key={i} cx={x * Math.cos(tilt * 0.4)} cy={52 + y + x * Math.sin(tilt * 0.4) * 0.5} r={2.6} fill={`url(#pearl-dot)`} /> : null;
        });
      return (
        <>
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          <Highlight cx={-12} cy={38} rx={9} ry={6} opacity={0.5} />
          <g>{strand(1.1)}</g>
          <g transform="rotate(64 0 52)">{strand(1.1)}</g>
          {[92, 99, 106].map((y) => (
            <circle key={y} cx={0} cy={y - 2} r={2.7} fill="url(#pearl-dot)" />
          ))}
          <ellipse cx={0} cy={112} rx={5} ry={6.5} fill="url(#pearl-dot)" />
          <Cap p={p} y={12} w={13} h={7} />
        </>
      );
    }
    case 'snow-globe': {
      return (
        <>
          <Cap p={p} y={9} w={10} h={6} />
          <circle cx={0} cy={50} r={33} fill="#dce8f1" opacity={0.2} />
          <ellipse cx={0} cy={70} rx={24} ry={9} fill="#f6f8fb" />
          <path d="M0,36 L-11,62 L11,62 Z" fill={COLORS.evergreen.base} />
          <path d="M0,44 L-13,68 L13,68 Z" fill={COLORS.evergreen.light} opacity={0.9} />
          <circle cx={0} cy={35} r={2.2} fill={ACCENT.gold} />
          {[[-16, 40], [14, 32], [-6, 26], [20, 52], [-22, 56], [8, 50]].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r={1.4} fill="#fff" />
          ))}
          <circle cx={0} cy={50} r={33} fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={1.2} />
          <path d="M-22,32 C-26,40 -26,50 -22,58" fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={3} strokeLinecap="round" />
          <path d="M-27,78 L27,78 L31,96 L-31,96 Z" fill={p.body} />
          <rect x={-29} y={76} width={58} height={5} rx={2} fill={p.gold} />
          <rect x={-31} y={94} width={62} height={4} rx={2} fill={p.gold} />
        </>
      );
    }
    case 'pinecone': {
      const rows = [];
      for (let r = 0; r < 9; r++) {
        const y = 24 + r * 8.5;
        const w = Math.sin(((r + 0.8) / 9.6) * Math.PI) * 25 + 4;
        const n = Math.max(2, Math.round(w / 7));
        for (let i = 0; i < n; i++) {
          const x = -w + (2 * w * (i + (r % 2 ? 0.5 : 0.25))) / n;
          rows.push(<path key={`${r}-${i}`} d={`M${x - 6},${y} Q${x},${y + 11} ${x + 6},${y} Q${x},${y + 3} ${x - 6},${y} Z`} fill={p.body} stroke={p.deep} strokeOpacity={0.55} strokeWidth={0.9} />);
        }
      }
      return (
        <>
          <ellipse cx={0} cy={60} rx={25} ry={40} fill={p.deep} />
          {rows}
          {p.finish === 'glitter' && <ellipse cx={0} cy={60} rx={25} ry={40} fill={p.glitter} />}
          <Cap p={p} y={13} w={12} h={7} />
        </>
      );
    }
    case 'mushroom': {
      const cap = <path d={MUSHROOM_CAP} />;
      return (
        <>
          <path d={MUSHROOM_STEM} fill={COLORS.ivory.base} />
          <path d="M-6,52 C-7,64 -6,78 -4,88" stroke="#fff" strokeOpacity={0.6} strokeWidth={2} fill="none" />
          <g fill={p.body}>{cap}</g>
          <FinishOverlay p={p} shape={cap} />
          {[[-22, 30, 3.6], [-6, 22, 3], [12, 26, 3.8], [26, 36, 2.8], [-30, 40, 2.4], [3, 37, 3.2], [18, 41, 2.2], [-16, 41, 2.6]].map(([x, y, r]) => (
            <ellipse key={`${x}${y}`} cx={x} cy={y} rx={r} ry={r * 0.82} fill={ACCENT.ivory} />
          ))}
          <Loop p={p} y={7} />
        </>
      );
    }
    case 'icicle': {
      const shape = <path d="M-11,14 L11,14 C10,40 6,80 0,124 C-6,80 -10,40 -11,14 Z" />;
      return (
        <>
          <g fill={p.body}>{shape}</g>
          {[22, 34, 46, 58, 70, 82, 94, 106].map((y, i) => {
            const w = 10.5 * (1 - (y - 14) / 112);
            return <path key={y} d={`M${-w},${y} Q0,${y + 5 + (i % 2)} ${w},${y - 2}`} fill="none" stroke={p.deep} strokeOpacity={0.35} strokeWidth={1.1} />;
          })}
          <FinishOverlay p={p} shape={shape} />
          <path d="M-6,20 C-6,50 -4,80 -1,108" stroke="#fff" strokeOpacity={0.6} strokeWidth={1.8} fill="none" strokeLinecap="round" />
          <Cap p={p} y={7} w={12} h={7} />
        </>
      );
    }
    case 'lantern': {
      return (
        <>
          <Loop p={p} y={5} />
          <circle cx={0} cy={13} r={3.2} fill={p.body} />
          <path d="M-20,30 L0,14 L20,30 Z" fill={p.body} />
          <rect x={-22} y={29} width={44} height={5} rx={1.5} fill={p.body} />
          <rect x={-17} y={34} width={34} height={46} fill="#f5d9a0" opacity={0.18} />
          <ellipse cx={0} cy={58} rx={20} ry={22} fill="url(#lantern-glow)" />
          <rect x={-4} y={60} width={8} height={18} rx={1} fill={ACCENT.ivory} />
          <path d="M0,46 C-4,52 -3.5,57 0,59 C3.5,57 4,52 0,46 Z" fill="#ffd27a" />
          <path d="M0,50 C-1.8,53 -1.5,56 0,57 C1.5,56 1.8,53 0,50 Z" fill="#fff6dc" />
          {[-18, 15].map((x) => (
            <rect key={x} x={x} y={34} width={3} height={46} fill={p.body} />
          ))}
          <rect x={-1.5} y={34} width={3} height={46} fill={p.body} opacity={0.35} />
          <rect x={-22} y={80} width={44} height={6} rx={1.5} fill={p.body} />
          <rect x={-18} y={86} width={36} height={4} rx={1.5} fill={p.deep} />
          {p.finish === 'metallic' && <rect x={-22} y={29} width={44} height={61} fill={p.sheen} opacity={0.6} />}
        </>
      );
    }
    case 'stocking': {
      const shape = <path d={PATHS.stocking} />;
      return (
        <>
          <Loop p={p} y={3} />
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          <path d={PATHS.stockingToe} fill={COLORS.ivory.base} opacity={0.92} />
          {[40, 52].map((y) => (
            <path key={y} d={`M-15,${y} L15,${y}`} stroke={COLORS.ivory.base} strokeOpacity={0.55} strokeWidth={2.4} strokeDasharray="3 3" />
          ))}
          <path d={PATHS.stockingCuff} fill={COLORS.ivory.base} />
          <path d={PATHS.stockingCuff} fill="url(#fuzz)" />
        </>
      );
    }
    case 'mitten': {
      const shape = <path d={PATHS.mitten} />;
      return (
        <>
          <Loop p={p} y={4} />
          <g fill={p.body}>{shape}</g>
          <FinishOverlay p={p} shape={shape} />
          <path d={PATHS.mittenHeart} fill={COLORS.ivory.base} />
          <path d={PATHS.mittenCuff} fill={COLORS.ivory.base} />
          {[-16, -8, 0, 8, 16, 24].map((x) => (
            <line key={x} x1={x} y1={11} x2={x} y2={28} stroke={COLORS.ivory.deep} strokeOpacity={0.5} strokeWidth={1.2} />
          ))}
        </>
      );
    }
    case 'acorn': {
      const nut = <path d={ACORN_NUT} />;
      return (
        <>
          <g fill={p.body}>{nut}</g>
          <FinishOverlay p={p} shape={nut} />
          <path d="M-14,50 C-18,62 -16,76 -8,88" fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={2.2} strokeLinecap="round" />
          <path d={ACORN_CAP} fill={p.deep} />
          <g stroke={p.base} strokeOpacity={0.45} strokeWidth={0.9}>
            {[-24, -16, -8, 0, 8, 16, 24].map((x) => (
              <path key={x} d={`M${x - 6},28 L${x + 6},45 M${x + 6},28 L${x - 6},45`} />
            ))}
          </g>
          <path d="M0,16 C1,12 4,8 8,6" stroke={ACCENT.wood} strokeWidth={3} fill="none" strokeLinecap="round" />
          <Loop p={p} y={8} />
        </>
      );
    }
    case 'hot-air-balloon': {
      const shape = <path d={BALLOON} />;
      return (
        <>
          <Loop p={p} y={4} />
          <g fill={p.body}>{shape}</g>
          <clipPath id="balloon-clip">
            <path d={BALLOON} />
          </clipPath>
          <g clipPath="url(#balloon-clip)" fill={ACCENT.ivory}>
            <path d="M-6,0 C-22,30 -22,60 -6,100 L6,100 C-6,60 -6,30 6,0 Z" opacity={0.92} />
            <path d="M24,0 C40,30 40,60 20,100 L34,100 C50,60 50,30 38,0 Z" opacity={0.92} />
            <path d="M-24,0 C-40,30 -40,60 -20,100 L-34,100 C-50,60 -50,30 -38,0 Z" opacity={0.92} />
          </g>
          <FinishOverlay p={p} shape={shape} />
          <path d="M-30,46 C-30,60 -26,70 -18,78" fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={2.4} strokeLinecap="round" />
          <path d="M-9,88 L-7,99 M9,88 L7,99" stroke={ACCENT.goldDeep} strokeWidth={1} />
          <rect x={-9} y={99} width={18} height={11} rx={2} fill={ACCENT.wood} />
          <path d="M-9,103 H9 M-9,106.5 H9" stroke={ACCENT.gold} strokeOpacity={0.5} strokeWidth={0.8} />
          <rect x={-10} y={98} width={20} height={2.5} rx={1} fill={p.gold} />
        </>
      );
    }
  }
}

/** Per-kind vertical extent of the art, for a tidy viewBox. */
const EXTENT: Partial<Record<OrnamentKind, [number, number]>> = {
  teardrop: [-6, 128],
  icicle: [-6, 130],
  'candy-cane': [10, 120],
  pearl: [-6, 122],
  'velvet-bow': [18, 104],
};

export const OrnamentSvg = memo(function OrnamentSvg({ kind, color, finish, size = 96, className, title, hook = false }: Props) {
  const uid = useId().replace(/:/g, '');
  const c = COLORS[color];
  const id = (name: string) => `${uid}-${name}`;
  const p: Paint = {
    body: `url(#${id('body')})`,
    sheen: `url(#${id('sheen')})`,
    gold: `url(#${id('gold')})`,
    goldFlat: ACCENT.gold,
    spec: `url(#${id('spec')})`,
    glitter: `url(#${id('glitter')})`,
    pearl: `url(#${id('pearl')})`,
    base: c.base,
    light: c.light,
    deep: c.deep,
    finish,
  };
  const [top, bottom] = EXTENT[kind] ?? [-4, 112];
  const height = bottom - top;
  const metallic = finish === 'metallic';
  const velvet = finish === 'velvet';

  const body = art(kind, p, color);

  return (
    <svg
      viewBox={`-60 ${top} 120 ${height}`}
      width={size}
      height={typeof size === 'number' ? (size * height) / 120 : undefined}
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      style={{ overflow: 'visible' }}
    >
      <defs>
        <radialGradient id={id('body')} cx="34%" cy="30%" r={velvet ? '85%' : '75%'}>
          <stop offset="0%" stopColor={velvet ? c.base : c.light} />
          <stop offset={metallic ? '30%' : '45%'} stopColor={c.base} />
          <stop offset="100%" stopColor={c.deep} />
        </radialGradient>
        <linearGradient id={id('sheen')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity={metallic ? 0.55 : 0.35} />
          <stop offset="28%" stopColor="#fff" stopOpacity={0} />
          <stop offset="62%" stopColor="#fff" stopOpacity={0} />
          <stop offset="78%" stopColor="#fff" stopOpacity={metallic ? 0.22 : 0.1} />
          <stop offset="100%" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <linearGradient id={id('gold')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f6e2ad" />
          <stop offset="50%" stopColor={ACCENT.gold} />
          <stop offset="100%" stopColor={ACCENT.goldDeep} />
        </linearGradient>
        <pattern id={id('glitter')} width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="2" r="0.8" fill="#fff" opacity="0.9" />
          <circle cx="6" cy="1" r="0.5" fill="#fff" opacity="0.6" />
          <circle cx="4" cy="5.5" r="0.7" fill="#fff" opacity="0.75" />
          <circle cx="8" cy="7" r="0.45" fill="#fff" opacity="0.5" />
          <circle cx="1" cy="8" r="0.55" fill="#fff" opacity="0.65" />
        </pattern>
        <linearGradient id={id('pearl')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffd9e6" stopOpacity="0.35" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#c9f0ee" stopOpacity="0.32" />
        </linearGradient>
      </defs>
      <SharedDefs />
      {hook && <line x1={0} y1={top} x2={0} y2={top + 4} stroke={ACCENT.gold} strokeWidth={1.2} />}
      {body}
    </svg>
  );
});

/** Defs that are identical for every instance (safe to duplicate ids). */
function SharedDefs() {
  return (
    <defs>
      <radialGradient id="pearl-dot" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="60%" stopColor="#efe6d8" />
        <stop offset="100%" stopColor="#b9a98f" />
      </radialGradient>
      <radialGradient id="lantern-glow">
        <stop offset="0%" stopColor="#ffd37a" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#ffd37a" stopOpacity="0" />
      </radialGradient>
      <pattern id="fuzz" width="4" height="4" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r="0.7" fill="#fff" opacity="0.7" />
        <circle cx="3" cy="3" r="0.6" fill="#d8ccb6" opacity="0.5" />
      </pattern>
    </defs>
  );
}
