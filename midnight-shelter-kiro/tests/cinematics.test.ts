// V4 cinematic manifest, timeline and keyboard rules (pure; no DOM).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { BALANCE } from '../src/shared/engine/balance.ts';
import { BOSS_OF, CUE, DEATH, DUEL_LOST, DUEL_WON, FINISHERS, ULTIMATE, ULTIMATE_CLIP_SECONDS, beatAt, finaleSpec, stillOf, wantsVideo, withName } from '../src/cinematics/manifest.ts';
import { duelFinaleKind } from '../src/cinematics/duel.ts';
import { playerActor, resultAudio } from '../src/cinematics/audioPlan.ts';
import type { FinaleSpec } from '../src/cinematics/manifest.ts';
import { FINALE_GUARD_MS, finaleKey } from '../src/cinematics/keys.ts';

const ALL: FinaleSpec[] = [...Object.values(FINISHERS), DEATH, DUEL_WON, DUEL_LOST];

test('four boss finishers, one per chapter, 6-10 s; death 6.583 s (v7 neutral film, native); the ultimate clip IS the engine cut-in (3.0 s)', () => {
  assert.deepEqual(Object.keys(FINISHERS).sort(), ['clown', 'devil', 'revenant', 'undertaker']);
  for (const [chapter, boss] of Object.entries(BOSS_OF)) assert.equal(finaleSpec('finisher', chapter as keyof typeof BOSS_OF).id, `finisher-${boss}`);
  for (const f of Object.values(FINISHERS)) assert.ok(f.duration >= 6 && f.duration <= 10 && f.clip?.duration === f.duration, f.id);
  assert.equal(DEATH.duration, 158 / 24);
  assert.equal(DEATH.clip?.duration, DEATH.duration);
  assert.equal(ULTIMATE.duration, 3.0);
  assert.equal(ULTIMATE_CLIP_SECONDS, 3.0, 'the delivered clip is exactly 3.000 s (72 frames at 24 fps)');
  assert.equal(BALANCE.ultimate.cutinSeconds, ULTIMATE.duration);
  assert.equal(BALANCE.ultimate.cutinSeconds, ULTIMATE_CLIP_SECONDS);
});

test('timelines start at 0, are strictly increasing, end before the clip ends, and every beat has a caption', () => {
  for (const s of ALL) {
    assert.equal(s.beats[0]?.at, 0, s.id);
    for (let i = 1; i < s.beats.length; i++) assert.ok((s.beats[i]?.at ?? 0) > (s.beats[i - 1]?.at ?? 0), `${s.id} beat ${i}`);
    assert.ok((s.beats.at(-1)?.at ?? 99) < s.duration, s.id);
    for (const b of s.beats) assert.ok(b.caption.length > 0, `${s.id}:${b.id}`);
    assert.equal(beatAt(s, 0), 0);
    assert.equal(beatAt(s, s.duration), s.beats.length - 1);
  }
});

test('flash budget: at most 2 local brightness changes per finale and never more than 3 in any second', () => {
  for (const s of ALL) {
    const flashes = s.beats.filter(b => b.flash).map(b => b.at);
    assert.ok(flashes.length <= 2, s.id);
    for (const t of flashes) assert.ok(flashes.filter(x => x >= t && x < t + 1).length <= 3, s.id);
  }
});

test('innocent bosses are released; the Devil is slain and not redeemed; duels have no story rescue', () => {
  for (const boss of ['clown', 'undertaker', 'revenant'] as const) assert.ok(FINISHERS[boss].beats.some(b => b.id === 'release'), boss);
  assert.ok(!FINISHERS.devil.beats.some(b => b.id === 'release') && FINISHERS.devil.beats.some(b => b.id === 'slay'));
  for (const d of [DUEL_WON, DUEL_LOST]) {
    assert.equal(d.clip?.id, 'defeat-neutral', 'duels reuse the neutral Wayfarer defeat film (v7; the v4 clip showed the Devil)');
    assert.equal(d.duration, 158 / 24);
    assert.ok(!d.beats.some(b => b.id === 'release'));
    assert.ok(!/Elias|Tomas|Mara|Devil/.test(d.beats.map(b => b.caption).join(' ')));
  }
});

// v7: the four boss finishers moved to /v7/video/ (checked in v7-batch2.test.ts). The four v4 boss films stay in
// public/ as unused files, still listed in the v4 record; death and the Soulfire ultimate are still the v4 clips.
// v7 batch 4: the v4 death clip shows the Devil, so the death and duel endings moved to the neutral v7 film
// (checked in v7-batch4.test.ts). The v4 death and boss files stay in public/, still recorded.
test('the delivered v4 clip in use (ultimate): actual name under /v4/video/, hash equals the delivery record; the old death and 4 boss films stay', () => {
  const clips = [ULTIMATE];
  const names = clips.map(c => c?.video.replace('/v4/video/', '')).sort();
  assert.deepEqual(names, ['ultimate.mp4']);
  assert.equal(DEATH.clip?.video, '/v7/video/defeat-neutral.mp4');
  assert.ok(existsSync(join('public', 'v4', 'video', 'death.mp4')) && existsSync(join('public', 'v4', 'video', 'death.webp')), 'old death clip kept');
  assert.ok(Object.values(FINISHERS).every(f => f.clip?.video.startsWith('/v7/video/finisher-')));
  const record = readFileSync(join('..', 'evidence', 'midnight-shelter-rebuild', 'v4', 'finisher-assets.sha256'), 'utf8');
  for (const b of ['clown', 'undertaker', 'revenant', 'devil']) for (const ext of ['mp4', 'webp']) {
    assert.ok(existsSync(join('public', 'v4', 'video', `${b}.${ext}`)), `${b}.${ext} kept`);
    assert.ok(record.includes(`midnight-shelter-kiro/public/v4/video/${b}.${ext}`));
  }
  const sha = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex');
  for (const c of clips) {
    assert.ok(c && c.status === 'delivered' && c.sha256, c?.id);
    for (const [path, want] of [[c.video, c.sha256.mp4], [c.poster, c.sha256.webp]] as const) {
      const file = join('public', path);
      assert.ok(statSync(file).size > 0, path);
      assert.equal(sha(file), want, path);
      assert.ok(record.includes(`${want}  midnight-shelter-kiro/public${path}`), `${path} in finisher-assets.sha256`);
    }
    assert.equal(stillOf(c), c.poster, 'a delivered clip uses its own poster as the still');
    if (c.fallbackStill) assert.ok(existsSync(join('public', c.fallbackStill)), c.fallbackStill);
  }
  assert.equal(stillOf({ ...ULTIMATE, status: 'pending' }), null);
});

test('finale cue keys are the confirmed existing effect keys; the death and duel finales leave vocals to the reaction API', () => {
  assert.deepEqual(CUE, { seal: 'sfx/player-attack', charge: 'ultimate', beam: 'sfx/player-attack', shatter: 'counter', release: 'victory', devilBurn: 'sfx/devil-hit' });
  const cues = Object.values(FINISHERS).flatMap(f => f.beats.map(b => b.cue).filter(Boolean));
  for (const k of cues) assert.ok((Object.values(CUE) as string[]).includes(k as string), String(k));
  assert.ok(FINISHERS.devil.beats.some(b => b.cue === CUE.devilBurn));
  for (const s of [DEATH, DUEL_WON, DUEL_LOST]) assert.ok(s.beats.every(b => !b.cue), s.id);
});

test('duel finale only for a server seal result with a winner; both perspectives; captions name the defeated wizard', () => {
  assert.equal(duelFinaleKind({ reason: 'seal', winner: 'a', you: 'a' }), 'duel-won');
  assert.equal(duelFinaleKind({ reason: 'seal', winner: 'a', you: 'b' }), 'duel-lost');
  for (const reason of ['opponent-left', 'idle', 'you-left', 'network', 'forfeit']) assert.equal(duelFinaleKind({ reason, winner: 'a', you: 'a' }), null, reason);
  assert.equal(duelFinaleKind({ reason: 'seal', winner: null, you: 'a' }), null);
  assert.equal(duelFinaleKind(null), null);
  assert.equal(withName(DUEL_WON.beats[0]?.caption ?? '', 'West Wayfarer'), "Your seal breaks West Wayfarer's ward. West Wayfarer staggers inside the ring.");
  assert.ok(!/Your wizard/.test(DUEL_WON.beats.map(b => b.caption).join(' ')), 'never labels the rival as "your wizard"');
});

test('result audio after a finale is quiet; otherwise a win cue or one death reaction then a laugh; actor ids', () => {
  assert.equal(resultAudio({ outcome: 'lost', audioHandled: true }), 'none');
  assert.equal(resultAudio({ outcome: 'won', audioHandled: true }), 'none');
  assert.equal(resultAudio({ outcome: 'lost', audioHandled: false }), 'death-then-laugh');
  assert.equal(resultAudio({ outcome: 'won', audioHandled: false }), 'win-cue');
  assert.equal(playerActor('ash'), 'player-ash');
  assert.equal(playerActor('ember'), 'player-ember');
});

test('pending clips are never requested; reduced motion and failures use stills', () => {
  const clips = [...Object.values(FINISHERS).map(f => f.clip), DEATH.clip, ULTIMATE].filter(Boolean);
  for (const c of clips) if (c?.status === 'pending') assert.equal(wantsVideo(c, false, false), false);
  const delivered = { ...ULTIMATE, status: 'delivered' as const };
  assert.equal(wantsVideo(delivered, false, false), true);
  assert.equal(wantsVideo(delivered, true, false), false, 'reduced motion: still image');
  assert.equal(wantsVideo(delivered, false, true), false, 'failed load: still image');
  assert.equal(wantsVideo(null, false, false), false);
});

test('finale keys: held or early keys never skip; buttons handle their own Enter; Space pauses; reduced motion steps', () => {
  const ctx = { now: 10_000, guardUntil: 0, mountedAt: 0, reduced: false, ended: false };
  assert.equal(finaleKey({ key: 'Enter', repeat: false }, ctx), 'done');
  assert.equal(finaleKey({ key: 'Enter', repeat: true }, ctx), null);
  assert.equal(finaleKey({ key: 'Escape', repeat: false }, { ...ctx, mountedAt: ctx.now - FINALE_GUARD_MS + 1 }), null);
  assert.equal(finaleKey({ key: 'Escape', repeat: false }, { ...ctx, guardUntil: ctx.now + 1 }), null);
  assert.equal(finaleKey({ key: 'Enter', repeat: false, target: { tagName: 'BUTTON' } as unknown as EventTarget }, ctx), null);
  assert.equal(finaleKey({ key: ' ', repeat: false }, ctx), 'pause');
  assert.equal(finaleKey({ key: ' ', repeat: true }, ctx), null);
  assert.equal(finaleKey({ key: 'Enter', repeat: false }, { ...ctx, reduced: true }), 'step');
  assert.equal(finaleKey({ key: 'Enter', repeat: false }, { ...ctx, reduced: true, ended: true }), 'done');
  assert.equal(finaleKey({ key: ' ', repeat: false }, { ...ctx, reduced: true }), null);
  assert.equal(finaleKey({ key: 'a', repeat: false }, ctx), null);
});
