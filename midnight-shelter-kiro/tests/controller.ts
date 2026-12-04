// A SOFTWARE CONTROLLER for balance and flow simulations. It presses keys at a fixed speed with a seeded error
// rate and a reaction delay. It is not a model of a human player: its WPM, accuracy and reaction numbers say
// nothing about what real people can do. It only uses the public engine API (apply/step) and reads state.
import { apply, step } from '../src/shared/engine/battle.ts';
import { nextRandom } from '../src/shared/rng.ts';
import type { Battle, Intent } from '../src/shared/engine/types.ts';

export interface Skill {
  /** Typing speed in five-character words per minute. */
  wpm: number;
  /** Probability a key press is the right key. */
  accuracy: number;
  /** Seconds before reacting to a new prompt (card choice, curse, hint, memory). */
  reaction: number;
  /** Pick wards when Spirit falls below this. */
  healBelow: number;
  /** Controller's own seed for its mistakes. */
  seed: number;
  /** Use the ultimate whenever charged. */
  useUltimate: boolean;
  /**
   * Tactical mode: when a rival curse or jinx is in flight and the hand has a cheap damage card, cast that card so
   * it counters the status spell before it lands. Otherwise cast the strongest damage card.
   */
  tactical: boolean;
  /** Card preference for attacks: strongest (default), medium (3-star, about 24 characters) or shortest. */
  pick?: 'strong' | 'medium' | 'short';
}

export const DEFAULT_SKILL: Skill = { wpm: 60, accuracy: 0.97, reaction: 0.6, healBelow: 45, seed: 1, useUltimate: true, tactical: true };

export interface SimResult { battle: Battle; seconds: number; keys: number; peakSpirit: number }

/**
 * Plays a battle. Key timing is exact: the next key is due `interval` after the previous one (the fraction carries
 * over between frames, and several keys may fall in one frame), so the speed is not rounded to the frame length.
 * The default frame is 1/60 s.
 */
export function play(start: Battle, skill: Skill, maxSeconds = 600, dt = 1 / 60, trace?: (b: Battle, t: number) => void): SimResult {
  let b = start;
  let rng = (skill.seed * 2654435761) >>> 0;
  const rand = () => { const [v, n] = nextRandom(rng); rng = n; return v; };
  let clock = 0;
  let keys = 0;
  let nextAct = 0;
  let waitedFor = '';
  let peakSpirit = b.sides.a.spirit;
  const interval = 60 / (skill.wpm * 5);
  /** Schedules the next key exactly one interval after the previous one while typing continues. */
  const sched = () => { nextAct = (nextAct > clock - interval ? nextAct : clock) + interval; };

  const send = (intent: Intent) => { b = apply(b, intent); };
  const key = (k: string) => { send({ side: 'a', t: 'key', key: k }); keys++; };
  /** Presses `want`, or with probability (1 - accuracy) a wrong key (never the wanted one). */
  /** Presses `want`, or with probability (1 - accuracy) a different key from `others` (never the wanted one). */
  const typeOne = (want: string, others: readonly string[] = [...'qzxjvkw']) => {
    if (rand() < skill.accuracy) { key(want); return; }
    const pool = others.filter(c => c !== want);
    key(pool[Math.floor(rand() * pool.length)] as string);
  };
  /** First time we see a new prompt, wait `reaction` seconds. Returns true when it is time to act. */
  const reacted = (id: string): boolean => {
    if (waitedFor !== id) { waitedFor = id; nextAct = clock + skill.reaction; return false; }
    return clock >= nextAct;
  };

  while (clock < maxSeconds && b.phase !== 'won' && b.phase !== 'lost') {
    if (b.phase === 'briefing') { send({ side: 'a', t: 'confirm' }); continue; }
    if (b.phase === 'hint') {
      if (reacted(`hint:${b.hint?.id ?? ''}`)) send({ side: 'a', t: 'confirm' });
    } else if (b.phase === 'powerup' || b.phase === 'ult-hit') {
      // v7: a reader presses Continue after the reaction time (the engine is frozen meanwhile; nothing is lost).
      if (reacted(`${b.phase}:${b.eventSerial}`)) { send({ side: 'a', t: 'confirm' }); waitedFor = ''; }
    } else if (b.phase === 'playing') {
      const me = b.sides.a;
      peakSpirit = Math.max(peakSpirit, me.spirit);
      for (let guard = 0; guard < 6 && clock >= nextAct && b.phase === 'playing'; guard++) {
       const due = nextAct;
       acting: {
        if (skill.useUltimate && me.charge >= 100 && me.stage !== 'memory-ready' && me.stage !== 'memory-study') {
          if (reacted('ult')) { send({ side: 'a', t: 'ultimate' }); sched(); waitedFor = ''; }
          break acting;
        }
        const c = me.curse;
        if (c) {
          if (c.phase !== 'active') break acting;
          if (b.config.curseSeconds - c.timeLeft < skill.reaction) break acting;
          sched();
          if (c.kind === 'ink' || c.kind === 'mirror') {
            if (c.wrong) key('Backspace');
            else typeOne(c.target[c.typed.length] as string);
          } else if (c.kind === 'bones' || c.kind === 'storm') {
            typeOne(c.keys[c.index] as string, c.kind === 'bones' ? ['j', 'k', 'l'] : ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']);
          } else {
            const target = c.names.find(n => !c.cleared.includes(n) && n.startsWith(c.typed)) ?? c.names.find(n => !c.cleared.includes(n)) as string;
            if (!target.startsWith(c.typed)) key('Backspace');
            else typeOne(target[c.typed.length] as string);
          }
          break acting;
        }
        if (me.jinx) break acting;
        if (me.stage === 'choose') {
          if (!reacted(`choose:${me.handRound}`)) break acting;
          const hand = me.hand;
          const ward = hand.findIndex(h => h.effect === 'ward');
          const strikes = hand.map((h, i) => ({ h, i })).filter(x => x.h.effect === 'damage').sort((x, y) => y.h.power - x.h.power);
          const statusIncoming = b.lane.some(p => p.from === 'b' && (p.kind === 'curse' || p.kind === 'jinx'));
          const cheap = [...strikes].reverse().find(x => x.h.power >= 6);
          if (skill.pick === 'short') strikes.sort((x, y) => x.h.text.length - y.h.text.length);
          else if (skill.pick === 'medium') strikes.sort((x, y) => Math.abs(x.h.text.length - 24) - Math.abs(y.h.text.length - 24));
          const pick = me.spirit <= skill.healBelow && ward >= 0 ? ward
            : skill.tactical && statusIncoming && cheap ? cheap.i : (strikes[0]?.i ?? 0);
          send({ side: 'a', t: 'choose', n: pick + 1 });
          sched();
          waitedFor = '';
        } else if (me.stage === 'memory-ready') {
          if (reacted('mem')) { send({ side: 'a', t: 'confirm' }); waitedFor = ''; }
        } else if ((me.stage === 'cast' || me.stage === 'final' || me.stage === 'memory-hidden') && me.task) {
          sched();
          if (me.task.wrong) key('Backspace');
          else typeOne(me.task.text[me.task.typed.length] as string);
        }
       }
       if (nextAct === due) break; // nothing scheduled: wait for the next frame
      }
    }
    b = step(b, dt);
    clock += dt;
    trace?.(b, clock);
  }
  return { battle: b, seconds: clock, keys, peakSpirit };
}
