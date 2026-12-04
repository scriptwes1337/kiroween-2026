// Engraved card motifs, drawn in code (SVG). 64x64 viewBox; ink strokes plus one accent fill.
import type { ReactNode } from 'react';
import { MOTIF_ACCENT, ornamentAngles } from './motifs.ts';
import type { MotifId } from './motifs.ts';

const INK = '#ece2cc';

function shape(id: MotifId, a: string): ReactNode {
  const s = { stroke: INK, strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (id) {
    case 'hex': return <g><path d="M32 12 L50 44 L14 44 Z" {...s} /><path d="M32 52 L14 20 L50 20 Z" {...s} /><circle cx="32" cy="32" r="5" fill={a} /></g>;
    case 'wisp': return <g><path d="M32 10 C19 10 16 25 18 35 C20 45 14 50 19 55 C24 50 27 55 32 51 C37 55 40 50 45 55 C50 50 44 45 46 35 C48 25 45 10 32 10 Z" fill={a} fillOpacity="0.35" {...s} /><circle cx="26" cy="28" r="3" fill={INK} /><circle cx="38" cy="28" r="3" fill={INK} /><path d="M27 38 Q32 42 37 38" {...s} /></g>;
    case 'candle': return <g><rect x="24" y="30" width="16" height="24" rx="2" {...s} /><path d="M24 34 Q28 37 31 33" {...s} /><path d="M32 8 C26 16 26 22 32 26 C38 22 38 16 32 8 Z" fill={a} {...s} /><path d="M32 26 L32 30" {...s} /><path d="M18 56 L46 56" {...s} /></g>;
    case 'lantern': return <g><path d="M26 12 Q32 6 38 12" {...s} /><rect x="20" y="14" width="24" height="6" rx="1" {...s} /><rect x="22" y="20" width="20" height="28" rx="2" {...s} /><path d="M29 20 L29 48 M35 20 L35 48" {...s} strokeWidth={1.4} /><path d="M32 26 C28 32 28 36 32 40 C36 36 36 32 32 26 Z" fill={a} /><rect x="20" y="48" width="24" height="6" rx="1" {...s} /></g>;
    case 'note': return <g><path d="M22 14 Q32 10 42 14 L44 40 Q32 46 20 40 Z" fill={a} fillOpacity="0.3" {...s} /><path d="M20 40 L44 40" {...s} /><circle cx="32" cy="48" r="4" fill={a} {...s} /><path d="M14 22 L10 18 M50 22 L54 18 M14 32 L8 32 M50 32 L56 32" {...s} strokeWidth={1.6} /></g>;
    case 'fang': return <g><path d="M10 20 Q32 34 54 20" {...s} /><path d="M20 26 L25 48 L30 29 Z" fill={a} {...s} /><path d="M34 29 L39 48 L44 26 Z" fill={a} {...s} /><circle cx="25" cy="52" r="1.8" fill="#a83a2c" /><circle cx="39" cy="52" r="1.8" fill="#a83a2c" /></g>;
    case 'grave': return <g><path d="M18 54 L18 26 Q18 12 32 12 Q46 12 46 26 L46 54 Z" fill={a} fillOpacity="0.25" {...s} /><path d="M32 20 L32 40 M25 27 L39 27" {...s} /><path d="M10 56 L54 56" {...s} /><path d="M14 56 Q16 50 20 56 M44 56 Q48 50 50 56" {...s} strokeWidth={1.6} /></g>;
    case 'bone': return <g transform="rotate(-35 32 32)"><path d="M18 28 L46 28 M18 36 L46 36" {...s} /><circle cx="15" cy="27" r="5" fill={a} {...s} /><circle cx="15" cy="37" r="5" fill={a} {...s} /><circle cx="49" cy="27" r="5" fill={a} {...s} /><circle cx="49" cy="37" r="5" fill={a} {...s} /></g>;
    case 'seal': return <g><circle cx="32" cy="32" r="20" fill={a} fillOpacity="0.35" {...s} /><circle cx="32" cy="32" r="13" {...s} strokeWidth={1.6} /><path d="M30 10 L34 22 L28 30 L36 38 L31 54" {...s} stroke="#1b1206" strokeWidth={3} /><path d="M30 10 L34 22 L28 30 L36 38 L31 54" {...s} /></g>;
    case 'halo': return <g><ellipse cx="32" cy="18" rx="16" ry="5" {...s} stroke={a} strokeWidth={3} /><path d="M32 26 L32 54 M22 34 L42 34" {...s} /><path d="M14 30 L8 26 M50 30 L56 26 M16 42 L10 44 M48 42 L54 44" {...s} strokeWidth={1.6} /></g>;
    case 'star': return <g><path d="M12 12 L30 30 M8 22 L26 36 M20 8 L36 26" {...s} strokeWidth={1.6} /><path d="M44 30 L47 39 L56 40 L49 46 L51 55 L44 50 L37 55 L39 46 L32 40 L41 39 Z" fill={a} {...s} /></g>;
    case 'hand': return <g><path d="M22 56 L24 38 L20 22 M28 38 L28 14 M34 38 L35 12 M40 38 L42 18 M44 42 L50 30" {...s} /><path d="M22 56 L44 56 L46 40 L22 38 Z" fill={a} fillOpacity="0.35" {...s} /><path d="M10 58 L54 58" {...s} strokeWidth={1.6} /></g>;
    case 'knot': return <g><circle cx="25" cy="27" r="11" {...s} /><circle cx="39" cy="27" r="11" {...s} stroke={a} /><circle cx="32" cy="39" r="11" {...s} /><path d="M32 50 Q30 56 36 58 M20 36 Q12 44 16 54" {...s} strokeWidth={1.6} /></g>;
    case 'scroll': return <g><rect x="18" y="14" width="28" height="36" {...s} fill={a} fillOpacity="0.25" /><path d="M14 14 Q18 8 22 14 Q18 20 14 14 M42 50 Q46 56 50 50 Q46 44 42 50" {...s} /><path d="M24 24 L40 24 M24 30 L40 30 M24 36 L34 36" {...s} strokeWidth={1.6} /><circle cx="38" cy="42" r="3.5" fill="#a83a2c" /></g>;
    case 'book': return <g><path d="M10 22 Q22 18 32 24 Q42 18 54 22 L54 50 Q42 46 32 52 Q22 46 10 50 Z" fill={a} fillOpacity="0.3" {...s} /><path d="M32 24 L32 52" {...s} /><path d="M32 6 Q26 6 26 14 L24 18 L40 18 L38 14 Q38 6 32 6 Z" {...s} /><circle cx="32" cy="20" r="1.8" fill={INK} /></g>;
    case 'chalice': return <g><path d="M18 12 L46 12 Q46 32 32 34 Q18 32 18 12 Z" fill={a} fillOpacity="0.4" {...s} /><path d="M32 34 L32 48 M22 54 Q32 46 42 54 Z" {...s} /><path d="M24 18 Q32 22 40 18" {...s} strokeWidth={1.6} /></g>;
  }
}

/** One engraved motif. `cardId` seeds four rune ticks so cards that share a motif still look different. */
export function Motif({ motif, cardId, className, title }: { motif: MotifId; cardId: string; className?: string; title?: string }) {
  const accent = MOTIF_ACCENT[motif];
  return (
    <svg className={className} viewBox="0 0 64 64" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title} data-motif={motif}>
      <g fill="none">{shape(motif, accent)}</g>
      {ornamentAngles(cardId).map((deg, i) => (
        <path key={i} d="M32 2 L32 6" stroke={accent} strokeWidth="2" strokeLinecap="round" transform={`rotate(${deg.toFixed(1)} 32 32)`} />
      ))}
    </svg>
  );
}
