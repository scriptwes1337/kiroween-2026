// v7 batch 4: battles and duels stand in EMPTY arenas (no baked story boss behind the live sprites).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { ARENAS, DUEL_ARENA } from '../src/battle/arenas.ts';
// @ts-expect-error plain .mjs script without types
import { REQUIRED, readManifest } from '../scripts/verify-media.mjs';

describe('v7 empty arenas', () => {
  it('every boss battle uses its hash-checked empty arena, never the old intro still with the enemy baked in', () => {
    const listed = new Set((readManifest((REQUIRED as Array<[string, string, number]>).find(([l]) => l === 'v7-arenas')?.[1]) as Array<{ path: string }>).map(e => `/${e.path}`));
    for (const [boss, path] of Object.entries(ARENAS)) {
      assert.equal(path, `/v7/arenas/${boss}.webp`);
      assert.ok(existsSync(`public${path}`) && listed.has(path), path);
      assert.doesNotMatch(path, /-intro\.webp$/);
    }
    assert.equal(listed.size, 4);
    assert.equal(DUEL_ARENA, '/v7/arenas/revenant.webp');
    assert.match(readFileSync('src/screens/DuelSlot.module.css', 'utf8'), /url\(\/v7\/arenas\/revenant\.webp\)/, 'the duel stage uses the empty arena');
    assert.doesNotMatch(readFileSync('src/battle/BattleView.tsx', 'utf8'), /video\/[a-z]+-intro\.webp/);
    const total = (REQUIRED as Array<[string, string, number]>).reduce((n, [, , c]) => n + c, 0) + 101 + 22 + 12;
    assert.equal(total, 301, "295 + 4 arenas + the neutral defeat film and poster");
  });
});

import { DEATH, DUEL_LOST, DUEL_WON, V7_CLIP_SECONDS } from '../src/cinematics/manifest.ts';

describe('v7 neutral defeat film', () => {
  it('the non-Devil story death and both duel endings use the delivered neutral Wayfarer film (no Devil), self-contained, native length', () => {
    const listed = new Set((readManifest((REQUIRED as Array<[string, string, number]>).find(([l]) => l === 'v7-neutral-defeat')?.[1]) as Array<{ path: string }>).map(e => `/${e.path}`));
    for (const spec of [DEATH, DUEL_WON, DUEL_LOST]) {
      assert.equal(spec.clip?.video, '/v7/video/defeat-neutral.mp4');
      assert.ok(listed.has(spec.clip.video) && listed.has(spec.clip.poster));
      assert.equal(spec.clip.selfContained, true, 'nothing is drawn over the actor');
      assert.equal(spec.duration, V7_CLIP_SECONDS);
      assert.ok(spec.beats.every(b => b.at < spec.duration && !/hand of ash|Devil/i.test(b.caption)), spec.id);
    }
    assert.equal(listed.size, 2);
  });
  it('the gallery thumbnail is the poster of the film that plays (legacy only as a missing-film fallback)', () => {
    const src = readFileSync('src/screens/Gallery.tsx', 'utf8');
    assert.match(src, /storyFilmFor\(id\)/);
    assert.match(src, /film \? film\.poster/);
  });
});

import { nextStrip } from '../src/battle/stripEvent.ts';
describe('v7 strip: a hint does not hide the outcome that triggered it', () => {
  it('a same-instant hint keeps the urgent outcome on the strip (the hint has its own dialog)', () => {
    const evs = [
      { id: 1, at: 5, kind: 'counter' as const, text: 'Spells collide.' },
      { id: 2, at: 5, kind: 'enemy-ultimate-countered' as const, text: 'The Wayfarer counters Curtain Call. It does nothing.' },
      { id: 3, at: 5, kind: 'hint' as const, text: 'New: counter. Read it, then press Enter.' },
    ];
    assert.equal(nextStrip(null, evs, 5)?.text, 'The Wayfarer counters Curtain Call. It does nothing.');
    assert.equal(nextStrip(null, [{ id: 9, at: 1, kind: 'hint' as const, text: 'New: counter. Read it, then press Enter.' }], 1)?.text, 'New: Spells clash.');
  });

  it('release fix: the rival stagger between the counter and the hint does not let the hint hide the counter', () => {
    const evs = [
      { id: 1, at: 5, kind: 'counter' as const, text: 'Spells collide.' },
      { id: 2, at: 5, kind: 'enemy-ultimate-countered' as const, text: 'The Wayfarer counters Curtain Call. It does nothing.' },
      { id: 3, at: 5, kind: 'stagger' as const, text: 'Grinwick staggers. An opening of 0.6 s.' },
      { id: 4, at: 5, kind: 'hint' as const, text: 'New: counter. Read it, then press Enter.' },
    ];
    assert.equal(nextStrip(null, evs, 5)?.text, 'The Wayfarer counters Curtain Call. It does nothing.');
    // A hint at a later instant still shows (only the same instant is protected).
    assert.equal(nextStrip(null, [...evs, { id: 5, at: 7, kind: 'hint' as const, text: 'New: memory. Read it, then press Enter.' }], 7)?.text, 'New: Memory ward.');
  });
});

import { packetLabel } from '../src/battle/packetLabel.ts';
describe('v7 lane label of an enemy ultimate', () => {
  it('names the enemy ultimate; only the player\'s (or duel opponent\'s) Soulfire wave reads SOULFIRE', () => {
    assert.equal(packetLabel({ id: 1, from: 'b', kind: 'ultimate', damage: 14, pos: 1, enemyUltimate: true }, 'Curtain Call'), 'CURTAIN CALL 14 dmg');
    assert.equal(packetLabel({ id: 2, from: 'a', kind: 'ultimate', damage: 25, pos: 0 }, 'Curtain Call'), 'SOULFIRE 25 dmg');
    assert.equal(packetLabel({ id: 3, from: 'b', kind: 'ultimate', damage: 25, pos: 1 }), 'SOULFIRE 25 dmg');
  });
});

import { apply as _apply, step as _step } from '../src/shared/engine/battle.ts';
import { practiceConfig as _pc } from '../src/shared/engine/modes.ts';
import { begin as _begin, edit as _edit, run as _run } from './helpers.ts';
describe('v7 Soulfire clear is the line the strip shows', () => {
  it('after a Soulfire clears an enemy ultimate, the last event (the strip line) names it', () => {
    let b = _begin(_pc('devil', 24, 10));
    b = _edit(b, d => { d.sides.a.spirit = 1e6; d.sides.b.spirit = 120; });
    b = _apply(_run(b, 0.1), { side: 'a', t: 'confirm' });
    for (let t = 0; t < 200 && !b.lane.some(p => p.enemyUltimate); t += 0.05) b = _step(b, 0.05);
    b = _edit(b, d => { d.sides.a.charge = 100; d.sides.a.curse = null; });
    b = _run(_apply(b, { side: 'a', t: 'ultimate' }), 3.2);
    const at = b.events.filter(e => e.kind === 'enemy-ultimate-countered').at(-1);
    assert.ok(at);
    const same = b.events.filter(e => e.at === at.at);
    assert.equal(same.at(-1)?.kind === 'launch' ? same.at(-2)?.kind : same.at(-1)?.kind, 'enemy-ultimate-countered');
    assert.equal(nextStrip(null, b.events.filter(e => e.at <= at.at && e.kind !== 'launch'), at.at)?.text, 'Soulfire clears Contract Eclipse. It does nothing.');
  });
});
