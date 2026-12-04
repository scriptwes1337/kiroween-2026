// v7 batch 4: a fresh private duel between two real browser contexts (no storage or engine injection): create, join,
// ready, start, ordinary spells, the public pace of both seats, privacy of the wire frames, and a real sealed ending
// with the neutral Wayfarer defeat film on both sides. Includes the batch 4 crash fix (room look was null).
import { chromium } from 'playwright';
import { Checks, BASE, sleep, realWait, SHOTS } from './lib/chrome.mjs';
import { playBattle } from './lib/bot.mjs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const c = new Checks('v7-duel', 200000);
const T0 = Date.now();
let browser = null;
const HERO_LOOK = { skin: 'umber', hairStyle: 'curls', hairColor: 'black', height: 'average', build: 'average', robe: 'oxblood', staff: 'ember', gear: 'none', avatarMode: 'painted', portrait: 'ember' };

async function player(tag) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const frames = { in: [], out: [] };
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  page.on('websocket', ws => { ws.on('framereceived', f => frames.in.push(String(f.payload))); ws.on('framesent', f => frames.out.push(String(f.payload))); });
  await page.goto(BASE);
  await page.waitForSelector('[data-action=duel]');
  await page.locator('[data-action=duel]').click();
  await page.waitForSelector('[data-action=duel-create]');
  return { tag, ctx, page, frames, errors };
}
const parsed = list => list.map(x => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
const pace = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-duel-battle] [data-pace]')].map(e => [e.getAttribute('data-pace'), Number(/(\d+) WPM/.exec(e.textContent ?? '')?.[1] ?? NaN)])));

try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const A = await player('A');
  const B = await player('B');
  await A.page.locator('[data-action=duel-create]').click();
  await A.page.waitForSelector('[data-room-code]');
  await sleep(300);
  const code = (await A.page.locator('[data-room-code]').innerText()).trim();
  const room0 = parsed(A.frames.in).find(m => m.t === 'room');
  c.ok('create: the room frame has the host seat East Wayfarer with a non-null, strictly valid fixed hero look', room0?.players?.[0]?.name === 'East Wayfarer' && JSON.stringify(room0.players[0].look) === JSON.stringify(HERO_LOOK), JSON.stringify(room0?.players));
  c.ok('create: the lobby renders (no blank page, no client error)', (await A.page.locator('[data-room-code]').count()) === 1 && A.errors.length === 0, A.errors.join(' | '));
  writeFileSync(join(SHOTS, 'v7b4-duel-room-frame.json'), JSON.stringify(room0, null, 2));
  await A.page.screenshot({ path: join(SHOTS, 'v7b4-30-duel-lobby-host.png') });
  await B.page.locator('[data-duel-code-input]').fill(code);
  await B.page.locator('[data-action=duel-join]').click();
  await B.page.waitForSelector('[data-room-code]');
  await sleep(400);
  const roomB = parsed(B.frames.in).filter(m => m.t === 'room').at(-1);
  c.ok('join: both seats (East/West Wayfarer) carry the fixed hero look, nothing else', roomB?.players?.length === 2 && roomB.players.map(p => p.name).join() === 'East Wayfarer,West Wayfarer' && roomB.players.every(p => JSON.stringify(p.look) === JSON.stringify(HERO_LOOK) && Object.keys(p).sort().join() === 'look,name,ready,side'), JSON.stringify(roomB?.players));
  await A.page.locator('[data-action=duel-ready]').click();
  await B.page.locator('[data-action=duel-ready]').click();
  await A.page.waitForSelector('[data-duel-battle]', { timeout: 10000 });
  await B.page.waitForSelector('[data-duel-battle]', { timeout: 10000 });
  const start = parsed(A.frames.in).find(m => m.t === 'start');
  c.ok('start: names and looks are the seats and the fixed hero', start?.names?.a === 'East Wayfarer' && start.names.b === 'West Wayfarer' && JSON.stringify(start.looks.a) === JSON.stringify(HERO_LOOK) && JSON.stringify(start.looks.b) === JSON.stringify(HERO_LOOK), JSON.stringify(start));
  await sleep(1500);
  const p0 = { a: await pace(A.page), b: await pace(B.page) };
  c.ok('pace: both seats show 0 WPM before any typing', p0.a.a === 0 && p0.a.b === 0 && p0.b.a === 0 && p0.b.b === 0, JSON.stringify(p0));
  // A types ordinary spells for ~6 s; B stays idle.
  await playBattle(A.page, { wpm: 90, err: 0, seed: 3, ult: false, maxMs: 6000, screens: ['duel'] });
  const p1 = { a: await pace(A.page), b: await pace(B.page) };
  c.ok('pace: after real typing the typist shows a nonzero recent WPM on both screens (same aggregate); the idle seat stays 0', p1.a.a > 0 && p1.b.b === p1.a.a && p1.a.b === 0 && p1.b.a === 0, JSON.stringify(p1));
  await A.page.screenshot({ path: join(SHOTS, 'v7b4-31-duel-battle-host.png') });
  const snapsB = parsed(B.frames.in).filter(m => m.t === 'snap');
  const lastB = snapsB.at(-1);
  const leak = JSON.stringify(snapsB).match(/"(pronouns|bio|voice|settings|typed)"\s*:/g) ?? [];
  c.ok('privacy: the opponent snapshot has the foe pace aggregate only (wpm, accuracy, spanSeconds, keys), no key log, no typed text, bio, voice or settings', lastB && Object.keys(lastB.foe.pace ?? {}).sort().join() === 'accuracy,keys,spanSeconds,wpm' && leak.length === 0 && !('hand' in lastB.foe) && !('pace' in lastB.foe && Array.isArray(lastB.foe.pace)), JSON.stringify({ foe: lastB?.foe, leak }));
  const sent = parsed(A.frames.out).filter(m => m.t === 'create' || m.t === 'join');
  c.ok('privacy: the create frame carries only t, name and look', sent.every(m => Object.keys(m).sort().join() === (m.t === 'create' ? 'look,name,t' : 'code,look,name,t')), JSON.stringify(sent));
  // A real sealed ending: A breaks B's ward and lands the seal; both see the neutral Wayfarer defeat film.
  const r = await playBattle(A.page, { wpm: 140, err: 0, seed: 4, ult: true, maxMs: 120000, screens: ['duel'], stopWhen: s => Boolean(s.finale) });
  const fin = async p => { await p.waitForSelector('section[data-screen-name="finale"]', { timeout: 15000 }); await realWait(1500); return p.evaluate(() => { const f = document.querySelector('section[data-screen-name="finale"]'); const v = f.querySelector('video'); return { kind: f.getAttribute('data-finale-kind'), src: v ? new URL(v.src, location.href).pathname : null, t: v?.currentTime ?? 0, caption: f.querySelector('[data-caption]')?.textContent, overlays: f.querySelectorAll('[data-layer=circle], [data-layer=beam], [data-layer=ashes], [data-layer=soul]').length }; }); };
  const fa = await fin(A.page); const fb = await fin(B.page);
  await A.page.screenshot({ path: join(SHOTS, 'v7b4-32-duel-won-neutral.png') });
  await B.page.screenshot({ path: join(SHOTS, 'v7b4-33-duel-lost-neutral.png') });
  c.ok('ending: a real sealed win shows duel-won to the winner and duel-lost to the loser, both the neutral Wayfarer film, nothing drawn over it', r.ended === 'stopWhen' && fa.kind === 'duel-won' && fb.kind === 'duel-lost' && fa.src === '/v7/video/defeat-neutral.mp4' && fb.src === '/v7/video/defeat-neutral.mp4' && fa.t > 0.3 && fb.t > 0.3 && fa.overlays === 0 && fb.overlays === 0, JSON.stringify({ r: r.ended, fa, fb }));
  c.ok('ending: captions name the defeated seat (West Wayfarer)', /West Wayfarer/.test(fa.caption ?? '') && !/Devil/.test(`${fa.caption}${fb.caption}`), `${fa.caption} | ${fb.caption}`);
  c.ok('no page errors on either client', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].join(' | '));
} catch (e) {
  c.ok('script ran without an exception', false, String(e?.stack ?? e).slice(0, 500));
} finally {
  await browser?.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
