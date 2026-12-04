// The wizard. "custom" mode is the customisable wizard drawn in code (deterministic SVG, written fresh for this app).
// "painted" mode (only when the look explicitly says avatarMode: 'painted') shows one of four fixed painted portraits,
// with the drawn wizard as the fallback if the image cannot load. Exports and props stay backward compatible.
import type { Look } from '../services/storage.ts';
import { PaintedWizard } from './avatar/PaintedWizard.tsx';
import { resolveAvatar } from './avatar/painted.ts';
import type { AvatarLook, WizardPose } from './avatar/painted.ts';

const SKIN = { porcelain: '#f1d9c8', sand: '#e0b88f', bronze: '#bd8250', umber: '#8a5a38', ebony: '#5a3a2a', rose: '#e5a99a' } as const;
const HAIR = { black: '#17120f', brown: '#4d2f1c', silver: '#cfcfd8', copper: '#b5532a', gold: '#d9b45a', violet: '#7450b0' } as const;
const ROBE = {
  oxblood: { main: '#6d1f2a', dark: '#44121a', trim: '#e6b655' },
  ink: { main: '#223056', dark: '#131b36', trim: '#9fc3ff' },
  bone: { main: '#cbbfa6', dark: '#9d927d', trim: '#6d1f2a' },
  forest: { main: '#2a5234', dark: '#18321f', trim: '#d9c36a' },
} as const;
const HEIGHT = { short: 0.9, average: 1, tall: 1.08 } as const;
const BUILD = { slender: 0.88, average: 1, broad: 1.14 } as const;

interface Props {
  look: Look | AvatarLook;
  panic?: boolean;
  /** Optional reaction: 'cast' (staff flourish), 'hit' or 'panic' (stress face). Defaults to idle, or panic when `panic`. */
  pose?: WizardPose;
  /** `full` shows the whole figure with staff; `bust` crops to head and shoulders for portraits. */
  view?: 'full' | 'bust';
  /** Mirror so the wizard faces left (toward a rival on the left) or right. Default faces right. */
  flip?: boolean;
  title?: string;
  className?: string;
}

function Hair({ style, color }: { style: Look['hairStyle']; color: string }) {
  switch (style) {
    case 'shaved':
      return <path d="M43 50 Q43 33 60 33 Q77 33 77 50 Q72 38 60 38 Q48 38 43 50Z" fill={color} opacity="0.35" />;
    case 'curls':
      return <g fill={color}>{[[44, 42], [50, 33], [60, 30], [70, 33], [76, 42], [43, 52], [77, 52]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="7.5" />)}</g>;
    case 'braids':
      return (
        <g fill={color}>
          <path d="M42 52 Q40 31 60 31 Q80 31 78 52 Q74 40 60 40 Q46 40 42 52Z" />
          <path d="M43 50 L40 84 L46 84 L48 52Z" /><path d="M77 50 L80 84 L74 84 L72 52Z" />
          <circle cx="43" cy="86" r="3.5" /><circle cx="77" cy="86" r="3.5" />
        </g>
      );
    case 'long':
      return (
        <g fill={color}>
          <path d="M41 56 Q38 29 60 29 Q82 29 79 56 L82 100 Q60 108 38 100Z" />
        </g>
      );
    default:
      return <path d="M42 52 Q40 30 60 30 Q80 30 78 52 Q72 40 60 41 Q48 40 42 52Z" fill={color} />;
  }
}

function StaffHead({ kind }: { kind: Look['staff'] }) {
  if (kind === 'ember') return <g><circle cx="98" cy="42" r="12" fill="#ff9a3c" opacity="0.28" /><circle cx="98" cy="42" r="7" fill="#ffb347" /><circle cx="98" cy="42" r="3" fill="#fff3c4" /></g>;
  if (kind === 'moon') return <g><circle cx="98" cy="42" r="9" fill="#dfe8ff" /><circle cx="102" cy="39" r="8" style={{ fill: 'var(--bg, #0b0a08)' }} /></g>;
  return <g fill="none" stroke="#3a2a1f" strokeWidth="2.5" strokeLinecap="round"><path d="M98 52 Q90 44 98 38 Q106 32 98 24" /><path d="M95 40 L89 38 M101 33 L107 32 M98 27 L92 22" /></g>;
}

export function WizardSvg(props: Props) {
  const { look, panic = false, view = 'full', flip = false, title, className, pose = 'idle' } = props;
  const a = resolveAvatar(look as AvatarLook);
  const drawn = <DrawnWizard {...props} panic={panic || pose === 'hit' || pose === 'panic'} />;
  if (a.mode !== 'painted') return drawn;
  return <PaintedWizard portrait={a.portrait} view={view} pose={pose} panic={panic} flip={flip} title={title ?? a.portrait.name} className={className} fallback={drawn} />;
}

/** The code-drawn wizard (custom mode). A hit or panic pose shows the panic face. */
function DrawnWizard({ look, panic = false, view = 'full', flip = false, title, className, pose = 'idle' }: Props) {
  const robe = ROBE[look.robe];
  const skin = SKIN[look.skin];
  const hair = HAIR[look.hairColor];
  const sx = BUILD[look.build];
  const sy = HEIGHT[look.height];
  const viewBox = view === 'bust' ? '26 20 68 66' : '0 0 120 200';
  const hooded = look.gear === 'hood';
  return (
    <svg className={className} viewBox={viewBox} role="img" aria-label={title ?? 'Your wizard'} preserveAspectRatio="xMidYMid meet"
      data-avatar="custom" data-pose={pose} data-panic={panic ? 'true' : 'false'} style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <title>{title ?? 'Your wizard'}</title>
      <g transform={`translate(60 190) scale(1 ${sy}) translate(-60 -190)`}>
        {/* staff (behind the body, to the side). v6: raised while preparing, swung toward the rival on release. */}
        <g transform={pose === 'prepare' ? 'translate(0 -14) rotate(-6 98 130)' : pose === 'release' ? 'rotate(12 98 130)' : undefined} data-staff={pose === 'prepare' || pose === 'release' ? pose : undefined}>
          <rect x="96" y="48" width="4" height="142" rx="2" fill="#5b4430" />
          <StaffHead kind={look.staff} />
          {pose === 'prepare' ? <circle cx="98" cy="46" r="9" fill="#e8a54b" opacity="0.45" /> : null}
          {pose === 'release' ? <g fill="#f1e6c8" opacity="0.85"><circle cx="98" cy="44" r="6" /><path d="M98 30 L101 40 L111 44 L101 48 L98 58 L95 48 L85 44 L95 40Z" /></g> : null}
        </g>
        <g transform={`translate(60 0) scale(${sx} 1) translate(-60 0)`}>
          {look.hairStyle === 'long' && <Hair style="long" color={hair} />}
          {hooded && <path d="M38 62 Q36 26 60 26 Q84 26 82 62 L88 92 L32 92Z" fill={robe.dark} />}
          {/* robe */}
          <path d="M36 190 L40 92 Q60 80 80 92 L84 190Z" fill={robe.main} />
          <path d="M60 86 L60 190" stroke={robe.dark} strokeWidth="2" />
          <path d="M37 182 L83 182" stroke={robe.trim} strokeWidth="3" />
          <rect x="41" y="122" width="38" height="5" fill={robe.trim} />
          {/* arms and hands. v6: preparing = off hand gathering power at the chest, staff hand raised; release = staff arm thrust out. */}
          {pose === 'prepare' ? (
            <g data-arms="prepare">
              <path d="M40 92 L44 118 L55 113 L49 98Z" fill={robe.dark} />
              <path d="M80 92 L93 110 L87 118 L74 108Z" fill={robe.dark} />
              <circle cx="53" cy="114" r="5" fill={skin} /><circle cx="53" cy="114" r="8" fill="#e8a54b" opacity="0.35" /><circle cx="92" cy="114" r="5" fill={skin} />
            </g>
          ) : pose === 'release' ? (
            <g data-arms="release">
              <path d="M40 92 L26 150 L36 154 L48 112Z" fill={robe.dark} />
              <path d="M80 92 L108 106 L105 116 L76 110Z" fill={robe.dark} />
              <circle cx="31" cy="154" r="5" fill={skin} /><circle cx="108" cy="111" r="5" fill={skin} />
            </g>
          ) : (
            <g>
              <path d="M40 92 L26 150 L36 154 L48 112Z" fill={robe.dark} />
              <path d="M80 92 L94 126 L88 134 L74 112Z" fill={robe.dark} />
              <circle cx="31" cy="154" r="5" fill={skin} /><circle cx="94" cy="130" r="5" fill={skin} />
            </g>
          )}
          {look.gear === 'pauldron' && <g fill="#6a6f78" stroke="#2a2d33" strokeWidth="1.5"><ellipse cx="40" cy="92" rx="10" ry="7" /><ellipse cx="80" cy="92" rx="10" ry="7" /></g>}
          {/* neck and head */}
          <rect x="54" y="66" width="12" height="16" fill={skin} />
          <circle cx="60" cy="52" r="17" fill={skin} />
          {look.hairStyle !== 'long' && !hooded && <Hair style={look.hairStyle} color={hair} />}
          {look.hairStyle === 'long' && <path d="M43 50 Q60 32 77 50 Q72 38 60 40 Q48 38 43 50Z" fill={hair} />}
          {hooded && <path d="M42 56 Q42 34 60 34 Q78 34 78 56 Q78 40 60 41 Q42 40 42 56Z" fill={robe.dark} />}
          {look.hairStyle !== 'long' && hooded && <path d="M44 48 Q60 38 76 48 Q70 42 60 42 Q50 42 44 48Z" fill={hair} opacity="0.9" />}
          {look.gear === 'circlet' && <path d="M43 42 Q60 35 77 42" fill="none" stroke="#e6b655" strokeWidth="3" strokeLinecap="round" />}
          {look.gear === 'circlet' && <circle cx="60" cy="38.5" r="2.4" fill="#4fd1c1" />}
          {/* face */}
          {panic ? (
            <g>
              <path d="M49 43 L56 40 M71 43 L64 40" stroke="#1b1206" strokeWidth="2" strokeLinecap="round" />
              <circle cx="53" cy="49" r="4" fill="#fff" /><circle cx="67" cy="49" r="4" fill="#fff" />
              <circle cx="53" cy="50" r="1.6" fill="#1b1206" /><circle cx="67" cy="50" r="1.6" fill="#1b1206" />
              <ellipse cx="60" cy="60.5" rx="4" ry="5" fill="#2b0d10" />
              <path d="M76 44 q2 4 0 6 q-2 -2 0 -6z" fill="#7fd0ff" />
            </g>
          ) : (
            <g>
              <path d="M49 45 L56 44.5 M64 44.5 L71 45" stroke="#1b1206" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="53" cy="50" r="2" fill="#1b1206" /><circle cx="67" cy="50" r="2" fill="#1b1206" />
              <path d="M54 60 Q60 63.5 66 60" fill="none" stroke="#1b1206" strokeWidth="1.8" strokeLinecap="round" />
            </g>
          )}
        </g>
      </g>
    </svg>
  );
}
