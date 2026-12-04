import { useRef } from 'react';
import type { Battle, Packet } from '../shared/engine/types.ts';
import { pendingLethal, secondsToArrive } from '../shared/engine/battle.ts';
import { Motif } from './cards/Motif.tsx';
import { motifOf, tierOfDamage } from './cards/motifs.ts';
import { Chevron, LethalSigil } from './cards/Sigils.tsx';
import { Burst, ClashMark } from './fx/Fx.tsx';
import { clashPoint, launchOf } from './fx/events.ts';
import { seconds } from './format.ts';
import styles from './Lane.module.css';

function label(p: Packet): string {
  if (p.finisher) return 'FINAL SEAL';
  if (p.kind === 'curse') return `${(p.curse ?? 'curse').toUpperCase()} CURSE`;
  if (p.kind === 'jinx') return 'WORD JINX';
  if (p.kind === 'ultimate') return `SOULFIRE ${p.damage} dmg`;
  return `${p.damage} dmg`;
}

/** Two tracks: your spells run along the upper one, incoming ones along the lower one. Impact happens at the far end only. */
export function Lane({ b }: { b: Battle }) {
  const clash = [...b.events].reverse().find(e => e.kind === 'counter');
  const fresh = clash && b.time - clash.at < 0.7 ? clash : undefined;
  // Remember last frame's packets to place the clash mark where the two packets actually met.
  // The engine reports the exact meeting point (event.pos); the previous-frame estimate is only a fallback.
  const prev = useRef<{ lane: Packet[]; clash: { id: number; pos: number } | null }>({ lane: [], clash: null });
  if (fresh && prev.current.clash?.id !== fresh.id) prev.current.clash = { id: fresh.id, pos: fresh.pos ?? clashPoint(prev.current.lane, b.lane) };
  prev.current.lane = b.lane;
  const outLaunch = launchOf(b, 'a');
  const inLaunch = launchOf(b, 'b');
  // Advisory only: which packet would end a side if nothing counters it. Never used to lock input.
  const lethalIn = pendingLethal(b, 'a');
  const lethalOut = pendingLethal(b, 'b');

  return (
    <div className={styles.lane} data-region="lane" data-clash={fresh ? fresh.id : undefined}>
      <span className={`${styles.end} ${styles.left}`}>YOU{outLaunch ? <Burst key={outLaunch.id} id={outLaunch.id} tone="gold" count={6} size={40} style={{ left: '100%', top: '30%' }} /> : null}</span>
      <span className={`${styles.end} ${styles.right}`}>FOE{inLaunch ? <Burst key={inLaunch.id} id={inLaunch.id} tone="blood" count={6} size={40} style={{ left: '0%', top: '70%' }} /> : null}</span>
      <div className={`${styles.track} ${styles.mine}`} aria-hidden="true" />
      <div className={`${styles.track} ${styles.theirs}`} aria-hidden="true" />
      {b.lane.map(raw => {
        const p = raw;
        // Danger to you is LETHAL; your own packet that would finish the rival is FINISHING.
        const lethal = lethalIn?.packetId === p.id ? 'in' : lethalOut?.packetId === p.id ? 'out' : null;
        const mine = p.from === 'a';
        const tier = tierOfDamage(p.damage);
        const glyph = p.kind === 'damage' && !p.finisher && mine
          ? <Motif motif={p.cardId ? motifOf(p.cardId) : 'hex'} cardId={p.cardId ?? `tier-${p.stars ?? tier}`} className={styles.glyph} />
          : null;
        return (
          <span key={p.id} className={`${styles.packet} ${mine ? styles.out : styles.in} ${styles[p.kind] ?? ''} ${p.finisher ? styles.finisher : ''}`} data-packet={p.kind} data-from={p.from}
            data-tier={tier} data-lethal={lethal ?? undefined} data-card-id={p.cardId}
            data-pos={p.pos.toFixed(3)} style={{ left: `calc(var(--end) + ${p.pos} * (100% - 2 * var(--end)))`, translate: `${-p.pos * 100}% 0`, top: mine ? '4px' : undefined, bottom: mine ? undefined : '4px' }}>
            {mine ? <>{glyph ?? <Chevron dir="right" />} {label(p)}</> : <><Chevron dir="left" /> <span className={styles.src}>{b.config.names[p.from]}: </span>{label(p)} · {seconds(secondsToArrive(p))}</>}
            {lethal === 'in' ? <span className={styles.lethal}><LethalSigil /> LETHAL</span> : lethal === 'out' ? <span className={styles.finishing}>FINISHING</span> : null}
          </span>
        );
      })}
      {fresh && prev.current.clash ? <ClashMark key={fresh.id} id={fresh.id} pos={prev.current.clash.pos} removed={fresh.removed} /> : null}
    </div>
  );
}
