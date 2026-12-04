// Painted wizard portraits and anchors (pure data; no DOM). The images themselves are checked for existence here and
// for real decoding only by a Chrome run (qa/media.mjs), which is not claimed by this test.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { BOSS_ANCHORS, WIZARD_ANCHORS, mirror, wizardAnchors } from '../src/ui/avatar/anchors.ts';
import { DEFAULT_PAINTED, PAINTED_IDS, PAINTED_PORTRAITS, paintedById, resolveAvatar, usesStress } from '../src/ui/avatar/painted.ts';
import type { AvatarLook } from '../src/ui/avatar/painted.ts';
import { defaultProfile } from '../src/services/storage.ts';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
// A look as saved before the avatar fields existed (no avatarMode / portrait), i.e. a drawn custom wizard.
const { avatarMode: _m, portrait: _p, ...base } = defaultProfile().wizard as unknown as AvatarLook;
void _m; void _p;
const inUnit = (n: number) => n >= 0 && n <= 1;

describe('painted portraits', () => {
  it('four portraits, ember rowan ash morrow, with the agreed paths', () => {
    assert.deepEqual(PAINTED_PORTRAITS.map(p => p.id), ['ember', 'rowan', 'ash', 'morrow']);
    assert.deepEqual([...PAINTED_IDS], ['ember', 'rowan', 'ash', 'morrow']);
    for (const p of PAINTED_PORTRAITS) {
      assert.equal(p.src, `/assets/wizard/${p.id}.webp`);
      assert.equal(p.stressSrc, `/assets/wizard/${p.id}-stress.webp`);
      assert.equal(p.thumbSrc, `/assets/wizard/${p.id}-thumb.webp`);
      assert.ok(p.name && p.description.length > 10);
      for (const pt of [p.face, p.staffTip, p.chest]) assert.ok(inUnit(pt.x) && inUnit(pt.y), `${p.id} point in range`);
      assert.ok(p.face.y < 0.2, `${p.id}: the face crop centres on the head, not the torso`);
      assert.ok(p.face.zoom >= 3, `${p.id}: the crop is tight enough to show the face`);
    }
  });

  it('old profiles without avatarMode, and unknown portraits, stay on the drawn custom wizard', () => {
    assert.equal(resolveAvatar(base).mode, 'custom');
    assert.equal(resolveAvatar({ ...base, avatarMode: 'custom', portrait: 'ember' } as AvatarLook).mode, 'custom');
    assert.equal(resolveAvatar({ ...base, avatarMode: 'painted', portrait: 'nobody' } as AvatarLook).mode, 'custom');
  });

  it('a fresh default profile is the painted Ember portrait (profile owner\'s default)', () => {
    const d = resolveAvatar(defaultProfile().wizard as AvatarLook);
    assert.equal(d.mode === 'painted' && d.portrait.id, 'ember');
  });

  it('painted only when explicit; a painted look without a portrait uses ember', () => {
    const a = resolveAvatar({ ...base, avatarMode: 'painted', portrait: 'morrow' } as AvatarLook);
    assert.equal(a.mode === 'painted' && a.portrait.id, 'morrow');
    const b = resolveAvatar({ ...base, avatarMode: 'painted' } as AvatarLook);
    assert.equal(b.mode === 'painted' && b.portrait.id, DEFAULT_PAINTED);
    assert.equal(paintedById('ash')?.name, 'Ash');
  });

  it('the stress image is used for panic and hit poses, never for idle or cast', () => {
    assert.equal(usesStress('idle', false), false);
    assert.equal(usesStress('cast', false), false);
    assert.equal(usesStress('hit', false), true);
    assert.equal(usesStress('panic', false), true);
    assert.equal(usesStress('idle', true), true);
  });

  it('the four normal portrait files exist in public/assets/wizard (decoding is not claimed here)', () => {
    for (const p of PAINTED_PORTRAITS) assert.ok(existsSync(join(pub, p.src)), p.src);
  });

  it('the four stress portraits exist', () => {
    for (const p of PAINTED_PORTRAITS) assert.ok(existsSync(join(pub, p.stressSrc)), p.stressSrc);
  });
});

describe('anchors', () => {
  it('drawn wizard: staff tip and chest from the real SVG geometry (viewBox 0 0 120 200)', () => {
    assert.equal(WIZARD_ANCHORS.viewBox, '0 0 120 200');
    assert.deepEqual(WIZARD_ANCHORS.svg.staffTip, { x: 98, y: 42 });
    const avg = wizardAnchors({ ...base, height: 'average' });
    assert.equal(avg.source, 'custom');
    assert.deepEqual(avg.staffTip, { x: 98 / 120, y: 42 / 200 });
    // Height scales around the feet (y 190): a tall wizard's staff tip sits higher.
    assert.ok(wizardAnchors({ ...base, height: 'tall' }).staffTip.y < avg.staffTip.y);
    assert.ok(wizardAnchors({ ...base, height: 'short' }).staffTip.y > avg.staffTip.y);
  });

  it('painted wizard: the portrait\'s own anchors', () => {
    const a = wizardAnchors({ ...base, avatarMode: 'painted', portrait: 'ember' } as AvatarLook);
    assert.equal(a.source, 'painted');
    assert.deepEqual(a.staffTip, paintedById('ember')?.staffTip);
  });

  it('every boss has a hand and chest anchor in range; mirror flips x only', () => {
    assert.deepEqual(Object.keys(BOSS_ANCHORS).sort(), ['clown', 'devil', 'revenant', 'undertaker']);
    for (const b of Object.values(BOSS_ANCHORS)) for (const pt of [b.hand, b.chest]) assert.ok(inUnit(pt.x) && inUnit(pt.y));
    assert.deepEqual(mirror({ x: 0.2, y: 0.4 }), { x: 0.8, y: 0.4 });
  });
});
