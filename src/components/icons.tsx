import { useId } from 'react';
/** Small hand-drawn line icons (1.5px strokes) used across the interface. */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export const StarIcon = (p: P) => (
  <svg {...base} viewBox="0 0 24 24" {...p}>
    <path d="M12 2.5l1.6 6.2 6.4 1.3-5.4 3.4.9 6.4L12 16l-3.5 3.8.9-6.4L4 10l6.4-1.3z" fill="currentColor" stroke="none" />
  </svg>
);
export const SparkIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.2 2.2M15.8 15.8L18 18M6 18l2.2-2.2M15.8 8.2L18 6" />
  </svg>
);
export const SoundIcon = ({ muted, ...p }: P & { muted?: boolean }) => (
  <svg {...base} {...p}>
    <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
    {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11" />}
  </svg>
);
export const MusicIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M9 18V6l10-2v12" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="16.5" cy="16" r="2.5" />
  </svg>
);
export const MoonIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M19.5 14.5A8 8 0 019.5 4.5a8 8 0 1010 10z" />
  </svg>
);
export const SunIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </svg>
);
export const ShareIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 15V3.5M7.5 8L12 3.5 16.5 8" />
    <path d="M5 12.5V19a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 19v-6.5" />
  </svg>
);
export const MenuIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="5.5" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="18.5" cy="12" r="1.2" fill="currentColor" />
  </svg>
);
export const CloseIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const ArrowRight = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 12h15M14 7l5 5-5 5" />
  </svg>
);
export const ArrowLeft = (p: P) => (
  <svg {...base} {...p}>
    <path d="M20 12H5M10 7l-5 5 5 5" />
  </svg>
);
export const PlusIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const MinusIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 12h14" />
  </svg>
);
export const EnvelopeIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3" y="5.5" width="18" height="13" rx="1.5" />
    <path d="M3.5 6.5l8.5 6.5 8.5-6.5" />
  </svg>
);
export const LinkIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
  </svg>
);

/** The burgundy wax seal with an embossed D. */
export function WaxSeal({ className, color = '#7a2533' }: { className?: string; color?: string }) {
  const gid = `wax${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="-50 -50 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id={gid} cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#b84a5c" />
          <stop offset="55%" stopColor={color} />
          <stop offset="100%" stopColor="#3e0f19" />
        </radialGradient>
      </defs>
      <path
        d="M0,-46 C10,-47 16,-41 25,-40 C35,-38 38,-30 42,-22 C47,-12 45,-4 47,5 C48,15 42,22 37,30 C31,39 22,41 13,45 C4,48 -6,46 -15,44 C-25,41 -32,36 -38,28 C-44,19 -47,10 -46,0 C-46,-11 -43,-20 -36,-29 C-29,-38 -20,-42 -10,-45 C-6,-46 -3,-46 0,-46 Z"
        fill={`url(#${gid})`}
      />
      <circle r="31" fill="none" stroke="#3e0f19" strokeOpacity="0.45" strokeWidth="2.5" />
      <circle r="31" fill="none" stroke="#e8a3ad" strokeOpacity="0.25" strokeWidth="1" transform="translate(-1 -1)" />
      <text y="13" textAnchor="middle" fontFamily="Cormorant Garamond Variable, Georgia, serif" fontStyle="italic" fontSize="40" fill="#3e0f19" fillOpacity="0.55">
        D
      </text>
      <text y="12" x="-1" textAnchor="middle" fontFamily="Cormorant Garamond Variable, Georgia, serif" fontStyle="italic" fontSize="40" fill="#e8a3ad" fillOpacity="0.28">
        D
      </text>
    </svg>
  );
}
