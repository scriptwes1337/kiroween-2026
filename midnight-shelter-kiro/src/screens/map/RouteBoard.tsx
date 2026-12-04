// The route board: original code-drawn ink map (SVG) with the real chapter controls placed over it in the same
// coordinate space, and the player's own wizard on the road. All art here is new deterministic SVG.
import { useLayoutEffect, useRef, useState } from 'react';
import type { ChapterId } from '../../content/index.ts';
import { CHAPTERS } from '../../content/index.ts';
import type { Progress, Wizard } from '../../services/storage.ts';
import type { FlowSend, Act } from '../../app/context.ts';
import { Button } from '../../ui/Button.tsx';
import { BossFace, WizardFace } from '../../ui/Portraits.tsx';
import { MAP_ART_SRC, NODE_AT, REST_AT, SEGMENTS, chapterNumber, nodeRole, pct, segmentD } from './journey.ts';
import type { NodeRole } from './journey.ts';
import type { Journey } from './useJourney.ts';
import styles from '../MapScreen.module.css';

interface Props {
  progress: Progress;
  next: ChapterId | null;
  wizard: Wizard;
  journey: Journey;
  selected: ChapterId;
  onSelect: (c: ChapterId) => void;
  send: (ev: FlowSend, act?: Act) => void;
}

const STATUS: Record<NodeRole, string> = { completed: 'Lock broken', next: 'Next destination', open: 'Open', locked: 'Locked' };

export function RouteBoard({ progress, next, wizard, journey, selected, onSelect, send }: Props) {
  const roles = Object.fromEntries(CHAPTERS.map(c => [c.id, nodeRole(progress, c.id)])) as Record<ChapterId, NodeRole>;
  const { trip, travelling } = journey;
  const art = useMapArt();
  return (
    <div className={styles.board} data-region="map-board" data-map-art={art.state}>
      <div className={styles.stage}>
        {/* The painted map is the background. The code-drawn landscape appears only if the image fails to load. */}
        {art.state === 'fallback' ? null : (
          <img ref={art.ref} className={styles.art} src={MAP_ART_SRC} alt="" aria-hidden="true" draggable={false} decoding="async"
            data-map-art-img onLoad={art.onLoad} onError={art.onError} />
        )}
        {art.state === 'fallback' ? <FallbackLandscape roles={roles} /> : null}
        <RouteLayer roles={roles} trip={travelling ? trip?.to ?? null : null} painted={art.state !== 'fallback'} />
        <div className={styles.town} style={pct(NODE_AT.town)} data-map-node="town">
          <TownIcon />
          <span><span className="label">Start</span><span className={styles.townName}>Kiro Town</span></span>
        </div>
        <ol className={styles.nodes} aria-label="Route through Kiro Town">
          {CHAPTERS.map((c, i) => {
            const role = roles[c.id];
            const won = role === 'completed';
            const open = role !== 'locked';
            const isNext = next === c.id;
            const status = won && c.id === 'devil' ? 'Contract burned' : STATUS[role];
            return (
              <li key={c.id} className={`${styles.node} ${styles[role]}`} style={pct(NODE_AT[c.id])}
                data-chapter={c.id} data-state={won ? 'won' : open ? 'open' : 'locked'} data-node-role={role}
                data-selected={selected === c.id ? 'true' : 'false'}
                onFocus={() => onSelect(c.id)} onMouseEnter={() => onSelect(c.id)} onClick={() => onSelect(c.id)}>
                <div className={styles.nodeRow}>
                  <span className={styles.medal} aria-hidden="true">
                    <BossFace className={styles.nodeFace} boss={c.boss} name={c.bossName} />
                    <span className={styles.badge}><RoleIcon role={role} /></span>
                  </span>
                  <span className={styles.nodeText}>
                    <span className={`label ${styles.who}`}>{c.id === 'devil' ? 'Clock tower' : c.person}</span>
                    <span className={styles.nodeName} id={`map-${c.id}-name`}>{c.bossName}</span>
                    <span className={styles.nodeStatus} id={`map-${c.id}-status`}>{status}</span>
                  </span>
                </div>
                <Button className={styles.go} variant={isNext ? 'primary' : 'ghost'} disabled={!open} autoFocus={isNext || (!next && i === 0)}
                  aria-describedby={`map-${c.id}-name map-${c.id}-status`}
                  onActivate={a => send({ type: 'select-chapter', chapter: c.id }, a)} data-action={`chapter-${c.id}`}>
                  {isNext ? `Continue chapter ${chapterNumber(c.id)}` : won ? 'Play again' : 'Play'}
                </Button>
              </li>
            );
          })}
        </ol>
        <div ref={journey.tokenRef} className={styles.token} style={pct(REST_AT[journey.current])} aria-hidden="true"
          data-map-avatar data-map-at={travelling && trip ? `${trip.from}->${trip.to}` : journey.current}>
          <WizardFace look={wizard} className={styles.tokenFace} />
        </div>
      </div>
    </div>
  );
}

type ArtState = 'loading' | 'loaded' | 'fallback';
/** Load state of the painted map. A cached image can finish before React attaches handlers, so `complete` is checked too. */
function useMapArt() {
  const [state, setState] = useState<ArtState>('loading');
  const ref = useRef<HTMLImageElement | null>(null);
  useLayoutEffect(() => {
    const img = ref.current;
    if (img?.complete) setState(img.naturalWidth > 0 ? 'loaded' : 'fallback');
  }, []);
  return { state, ref, onLoad: () => setState('loaded'), onError: () => setState('fallback') };
}

/** Small state glyphs: broken chain (won), padlock (locked), lantern (next), open ring (open). Shape, not colour alone. */
function RoleIcon({ role }: { role: NodeRole }) {
  if (role === 'completed') return (
    <svg viewBox="0 0 20 20" width="20" height="20"><g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M3 12 a3 3 0 0 1 0-4 l2-2 a3 3 0 0 1 4 0" /><path d="M17 8 a3 3 0 0 1 0 4 l-2 2 a3 3 0 0 1-4 0" /><path d="M9 3 l1 2 M11 17 l-1-2 M14 4 l-1 2" /></g></svg>
  );
  if (role === 'locked') return (
    <svg viewBox="0 0 20 20" width="20" height="20"><path d="M6 9 V6.5 a4 4 0 0 1 8 0 V9" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <rect x="4" y="9" width="12" height="9" rx="1.5" fill="currentColor" /><circle cx="10" cy="13" r="1.6" fill="#0b0a08" /></svg>
  );
  if (role === 'next') return (
    <svg viewBox="0 0 20 20" width="20" height="20"><path d="M7 4 h6 M10 2 v2" stroke="currentColor" strokeWidth="2" />
      <path d="M6 6 h8 l-1 10 h-6 z" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M10 9 q2 2.5 0 4.5 q-2-2 0-4.5" fill="currentColor" /></svg>
  );
  return <svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>;
}

function TownIcon() {
  return (
    <svg className={styles.townIcon} viewBox="0 0 40 32" aria-hidden="true">
      <path d="M2 30 V16 L10 8 L18 16 V30 Z M18 30 V12 L26 4 L34 12 V30 Z" fill="#1e1a14" stroke="var(--line)" strokeWidth="1.5" />
      <rect x="8" y="20" width="4" height="5" fill="var(--candle)" /><rect x="24" y="16" width="4" height="5" fill="var(--candle)" />
    </svg>
  );
}

const PINES: readonly [number, number, number][] = [
  [318, 70, 1], [352, 96, 1.2], [390, 64, 0.9], [424, 104, 1.1], [462, 72, 1], [498, 110, 0.9], [340, 150, 1], [380, 180, 1.2],
  [430, 160, 1], [478, 196, 0.9], [520, 150, 1], [944, 468, 1.1], [972, 520, 1], [930, 560, 1.2], [880, 590, 0.9], [36, 300, 1],
  [70, 260, 1.1], [30, 380, 0.9], [210, 110, 0.9], [250, 60, 1],
];
const STONES: readonly [number, number][] = [[640, 548], [672, 560], [706, 546], [740, 566], [774, 548], [660, 586], [722, 590]];

/**
 * Fallback only (the painted map failed to load): the original code-drawn ink landscape and landmarks.
 * Never drawn over the painted map. Decorative (aria-hidden); every fact is in text.
 */
function FallbackLandscape({ roles }: { roles: Record<ChapterId, NodeRole> }) {
  const lockBroken = (c: ChapterId) => roles[c] === 'completed';
  return (
    <svg className={styles.terrain} viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" data-map-fallback>
      <defs>
        <radialGradient id="map-vellum" cx="50%" cy="45%" r="70%">
          <stop offset="0" stopColor="#2a241b" /><stop offset="0.7" stopColor="#1a1610" /><stop offset="1" stopColor="#0d0b08" />
        </radialGradient>
        <pattern id="map-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0 V8" stroke="#3b3326" strokeWidth="1" />
        </pattern>
        <symbol id="map-pine" viewBox="-12 -34 24 36"><path d="M0 -34 L9 -14 H4 L11 0 H-11 L-4 -14 H-9 Z" fill="#14170f" stroke="#3d4630" strokeWidth="1" /><path d="M-1.5 0 h3 v2 h-3z" fill="#3b2c1d" /></symbol>
      </defs>
      {/* vellum and frame */}
      <rect x="4" y="4" width="992" height="592" rx="10" fill="url(#map-vellum)" opacity="0.93" />
      <rect x="4" y="4" width="992" height="592" rx="10" fill="url(#map-hatch)" opacity="0.35" />
      {/* moon and mist */}
      <circle cx="560" cy="58" r="20" fill="#d9d2bf" opacity="0.5" /><circle cx="569" cy="52" r="18" fill="#1a1610" />
      <path d="M40 230 Q200 210 340 236 T640 230" fill="none" stroke="#3a352c" strokeWidth="10" strokeLinecap="round" opacity="0.35" />
      <path d="M560 410 Q700 392 860 412 T990 404" fill="none" stroke="#3a352c" strokeWidth="8" strokeLinecap="round" opacity="0.3" />
      {/* forests */}
      {PINES.map(([x, y, s], i) => <use key={i} href="#map-pine" x={x - 12 * s} y={y - 34 * s} width={24 * s} height={36 * s} />)}
      {/* Kiro Town: lantern-lit roofs */}
      <g stroke="#7a684d" strokeWidth="1.5" fill="#1e1a14">
        <path d="M30 505 V470 L52 450 L74 470 V505 Z" /><path d="M80 505 V458 L104 436 L128 458 V505 Z" /><path d="M134 505 V475 L154 458 L174 475 V505 Z" />
        <path d="M100 436 V418 h8 V444" />
      </g>
      <g fill="#e8a54b"><rect x="46" y="478" width="8" height="10" /><rect x="98" y="470" width="8" height="12" /><rect x="150" y="482" width="7" height="9" /></g>
      {/* Grinwick's fair: a striped tent with a torn pennant */}
      <g>
        <path d="M150 290 L215 196 L280 290 Z" fill="#2b1d1d" stroke="#7a684d" strokeWidth="2" />
        <path d="M215 196 L190 290 M215 196 L240 290" stroke="#5a2a24" strokeWidth="9" />
        <path d="M215 196 V172 l22 7 l-14 4 l12 6 l-20 -2" fill="#a83a2c" stroke="#7a684d" strokeWidth="1" />
        <path d="M200 290 q15 -30 30 0" fill="#0d0b08" />
      </g>
      {/* The Pallbearer's graveyard: stones and a bent cross */}
      <g fill="#24211b" stroke="#8a7b62" strokeWidth="1.5">
        {STONES.map(([x, y], i) => <path key={i} d={`M${x - 10} ${y + 14} V${y - 4} a10 10 0 0 1 20 0 V${y + 14} Z`} />)}
        <path d="M800 586 V536 M786 550 H814" fill="none" strokeWidth="4" stroke="#8a7b62" />
      </g>
      {/* The Black Veil's archive: a gothic library with stacked ledgers */}
      <g stroke="#8a7b62" strokeWidth="1.5">
        <path d="M548 214 V146 L620 104 L692 146 V214 Z" fill="#1d1a22" />
        <path d="M600 214 V170 a20 20 0 0 1 40 0 V214" fill="#0d0b08" />
        <path d="M566 214 V160 M584 214 V156 M656 214 V156 M674 214 V160" stroke="#5c5244" strokeWidth="3" />
        <path d="M620 104 V86" /><circle cx="620" cy="82" r="4" fill="#c2b0e0" />
        <g fill="#3a2f45"><rect x="604" y="196" width="32" height="6" /><rect x="608" y="190" width="26" height="6" /></g>
      </g>
      {/* The Devil's clock tower: three locks break as the residents are freed */}
      <g stroke="#8a7b62" strokeWidth="2">
        <path d="M906 446 V236 L944 178 L982 236 V446 Z" fill="#1a1512" />
        <path d="M944 178 V150" /><path d="M938 150 h12" />
        <circle cx="944" cy="262" r="20" fill="#2a241b" stroke="#d4b06a" />
        <path d="M944 262 V246 M944 262 L952 256" stroke="#ece2cc" strokeWidth="2.5" strokeLinecap="round" />
        {(['miso', 'rattle', 'moth'] as const).map((c, i) => (
          <g key={c} transform={`translate(944 ${310 + i * 40})`} stroke={lockBroken(c) ? '#d4b06a' : '#bfb39a'} fill="none" strokeWidth="2.5">
            <path d={lockBroken(c) ? 'M-6 -2 V-9 a6 6 0 0 1 12 0 V-12' : 'M-6 -2 V-8 a6 6 0 0 1 12 0 V-2'} />
            <rect x="-9" y="-2" width="18" height="14" rx="2" fill={lockBroken(c) ? 'none' : '#bfb39a'} />
          </g>
        ))}
        <path d="M918 446 V420 a26 26 0 0 1 52 0 V446" fill="#0d0b08" />
      </g>
      {/* the fallback's own cobbled road bed */}
      {SEGMENTS.map(s => <path key={`bed-${s.to}`} d={segmentD(s)} fill="none" stroke="#0e0c09" strokeWidth="24" strokeLinecap="round" />)}
      {SEGMENTS.map(s => <path key={`cob-${s.to}`} d={segmentD(s)} fill="none" stroke="#5c4f3b" strokeWidth="14" strokeLinecap="round" strokeDasharray="3 8" />)}
    </svg>
  );
}

/**
 * Always drawn: the code frame and the authoritative route (state strokes from real progress) over either background.
 * Over the painted map the road gets only a thin dark casing for contrast, no drawn landmarks.
 */
function RouteLayer({ roles, trip, painted }: { roles: Record<ChapterId, NodeRole>; trip: ChapterId | null; painted: boolean }) {
  return (
    <svg className={styles.route} viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" data-map-route>
      <rect x="10" y="10" width="980" height="580" rx="8" fill="none" stroke="#7a684d" strokeWidth="2" />
      <rect x="18" y="18" width="964" height="564" rx="6" fill="none" stroke="#4a3f2f" strokeWidth="1" strokeDasharray="2 6" />
      {[[10, 10, 1, 1], [990, 10, -1, 1], [10, 590, 1, -1], [990, 590, -1, -1]].map(([x, y, sx, sy], i) => (
        <path key={i} d={`M${x} ${y! + sy! * 34} Q${x! + sx! * 6} ${y! + sy! * 6} ${x! + sx! * 34} ${y}`} fill="none" stroke="#d4b06a" strokeWidth="2" />
      ))}
      {painted ? SEGMENTS.map(s => <path key={`case-${s.to}`} d={segmentD(s)} fill="none" stroke="rgb(8 6 4 / 0.7)" strokeWidth="10" strokeLinecap="round" />) : null}
      {SEGMENTS.map(s => {
        const r = roles[s.to];
        // A road counts as travelled once its stop is won; during a trip the road into the new stop is drawn as it is walked.
        const state = s.to === trip ? 'walking' : r === 'completed' ? 'done' : r === 'next' ? 'next' : 'locked';
        return <path key={`st-${s.to}`} d={segmentD(s)} className={styles[`road_${state}`]} data-road={s.to} data-road-state={state} pathLength={1} fill="none" strokeLinecap="round" />;
      })}
    </svg>
  );
}
