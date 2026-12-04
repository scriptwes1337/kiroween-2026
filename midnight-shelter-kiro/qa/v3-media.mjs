// v3 media acceptance in real Chrome: the 22 media additions (painted wizards and attack/hit effects).
// Usage: MS_BASE=http://127.0.0.1:4182 node qa/v3-media.mjs   (one Chrome process, pages run one after another)
//
// Part 1 FILE DECODE (no app logic): every file in evidence/.../media-additions.sha256 is fetched from the app server and
//   decoded natively: WebP with createImageBitmap (size, corner alpha), AAC with OfflineAudioContext.decodeAudioData
//   (duration, non-zero signal, peak).
// Part 1b v7 ASSETS: the 10 active casting poses and the 4 empty arenas decode natively; the neutral defeat film poster
//   decodes and the film loads its metadata (duration about 6.6 s) in a video element.
// v7 batch 4: there is one fixed hero (the painted Ember) and no wizard chooser. Part 2 runs all four rivals with that
//   hero; the per-preset portrait checks of rowan/ash/morrow are retired (see RETIRED at the end). Their files are still
//   decoded in Part 1.
// Part 2 EVENT ROUTING (real UI only): sound on by a real click, Practice set up by
//   real clicks and keys at 20 WPM, then real typing. Observation only: the helper's Web Audio spy plus a URL tracer
//   (below) that records which fetched file each started AudioBuffer came from. Nothing reads or edits engine state.
//   Per preset/boss pair: the rival's launch plays <boss>-attack and NO spoken line, its arrival plays player-hit and
//   swaps in the stress portrait for about 1 s, my finished spell plays player-attack, its arrival plays <boss>-hit.
//   v4 (user request): spoken battle barks are gone. Battle voice is nonverbal reactions from
//   /audio/reactions-v4/<actor>-<kind>-NN.m4a (src/services/audio/reactions.ts). This suite asserts that no spoken line
//   (/audio/voices/ or /audio/voices-v4/) starts during any battle; the reaction pools themselves are qa/v4-audio.mjs.
// Part 3 CONTROLS: mute zeroes the master gain (and unmute restores it); a second rival launch about 5.5 s later at the
//   32 preset (inside the 6 s boss 'cast' reaction cooldown, with no voice playing at that moment) plays its attack effect
//   but no second cast reaction (needs the delivered reaction takes; NOT REACHED otherwise);
//   Sound off closes the context and drops the cache, so Sound on fetches again.
// Page time runs on the Playwright clock (sleeps jump it; it also flows in real time); waits that need audio loads to
// finish use short steps so the controller's 450 ms late-cue guard never drops a cue because of the test.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, Checks, shot, sleep, realWait, until, audioSnapshot, appAttrs, useVirtualClock, BASE, ROOT } from './lib/chrome.mjs';
import { readState, waitScreen } from './lib/bot.mjs';
import { BOSS_PLANS } from '../src/shared/engine/balance.ts';
import { customizationControls } from './lib/v7.mjs';
import { REACTION_COOLDOWN_MS } from '../src/services/audio/reactions.ts';

const c = new Checks('v3-media', 240000);
const log = [];
const note = s => { log.push(s); console.log(`  ${s}`); };

// ---------------------------------------------------------------- manifest
const manifest = readFileSync(join(ROOT, '..', 'evidence', 'midnight-shelter-rebuild', 'media-additions.sha256'), 'utf8').trim().split('\n').map(l => l.split(/\s+/)[1]);
const webps = manifest.filter(p => p.endsWith('.webp'));
const m4as = manifest.filter(p => p.endsWith('.m4a'));
c.ok('media-additions.sha256 lists 22 files: 12 WebP portraits and 10 AAC effects', manifest.length === 22 && webps.length === 12 && m4as.length === 10, `${manifest.length}: ${webps.length} webp, ${m4as.length} m4a`);

// Records, for every AudioBufferSourceNode.start(), the URL its buffer was fetched from (observation only).
const URL_TRACER = `(() => {
  const ab2url = new WeakMap(); const buf2url = new WeakMap();
  window.__v3 = { plays: [], fetched: [] };
  const oab = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = function () { const u = new URL(this.url).pathname; return oab.call(this).then(b => { ab2url.set(b, u); if (u.startsWith('/audio/')) window.__v3.fetched.push(u); return b; }); };
  const odec = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (b, ...r) { const u = ab2url.get(b); const p = odec.call(this, b, ...r); return p && p.then ? p.then(x => { if (u) buf2url.set(x, u); return x; }) : p; };
  const ostart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { window.__v3.plays.push({ url: this.buffer ? buf2url.get(this.buffer) ?? '?' : '?', at: performance.now(), dur: this.buffer ? this.buffer.duration : 0 }); return ostart.apply(this, a); };
})();`;

const h = await launch({ spy: true });
await h.ctx.addInitScript(URL_TRACER);
const p = h.page;

// ---------------------------------------------------------------- Part 1: native decode of all 22 files
await p.goto(BASE);
await p.waitForSelector('[data-action]');
const dec = await p.evaluate(async ({ webps, m4as }) => {
  const out = { img: [], snd: [] };
  for (const path of webps) {
    try {
      const r = await fetch('/' + path); const blob = await r.blob();
      const bmp = await createImageBitmap(blob);
      const cv = new OffscreenCanvas(bmp.width, bmp.height); const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0);
      const a = (x, y) => g.getImageData(x, y, 1, 1).data[3];
      out.img.push({ path, status: r.status, type: r.headers.get('content-type'), w: bmp.width, h: bmp.height, corners: [a(2, 2), a(bmp.width - 3, 2)], centre: a(bmp.width >> 1, bmp.height >> 2) });
    } catch (e) { out.img.push({ path, error: String(e) }); }
  }
  for (const path of m4as) {
    try {
      const r = await fetch('/' + path); const bytes = await r.arrayBuffer();
      const ctx = new OfflineAudioContext(2, 44100, 44100);
      const buf = await ctx.decodeAudioData(bytes);
      let peak = 0; let sq = 0; let n = 0;
      for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; sq += v * v; n++; } }
      out.snd.push({ path, status: r.status, type: r.headers.get('content-type'), dur: buf.duration, ch: buf.numberOfChannels, rate: buf.sampleRate, peakDb: 20 * Math.log10(peak || 1e-9), rmsDb: 10 * Math.log10(sq / n || 1e-12) });
    } catch (e) { out.snd.push({ path, error: String(e) }); }
  }
  return out;
}, { webps, m4as });
for (const i of dec.img) {
  const portrait = !i.path.endsWith('-thumb.webp');
  c.ok(`decode ${i.path}${portrait ? ' (transparent corners)' : ''}`, !i.error && i.status === 200 && i.w > 0 && i.h > 0 && (!portrait || (i.corners.every(a => a === 0) && i.centre > 0)), JSON.stringify(i));
}
for (const s of dec.snd) c.ok(`decode ${s.path}: AAC duration 0.5-1.5 s, non-zero signal, peak <= -2 dBFS`, !s.error && s.status === 200 && s.dur >= 0.5 && s.dur <= 1.55 && s.peakDb > -40 && s.peakDb <= -2 && s.rmsDb > -60, JSON.stringify(s));
c.ok('all 12 WebP and all 10 AAC files decode natively', dec.img.filter(i => !i.error && i.w > 0).length === 12 && dec.snd.filter(s => !s.error && s.dur > 0).length === 10);

// ---------------------------------------------------------------- Part 1b: v7 poses, arenas and the neutral defeat film
const v7list = n => readFileSync(join(ROOT, '..', 'evidence', 'midnight-shelter-rebuild', 'v7', n), 'utf8').trim().split('\n').map(l => l.split(/\s+/)[1]);
const POSES = v7list('pose-assets.sha256');
const ARENAS = v7list('arena-assets.sha256');
const NEUTRAL = v7list('neutral-defeat-assets.sha256');
c.ok('v7 manifests list 10 casting poses, 4 arenas and the neutral defeat film (mp4 + poster)', POSES.length === 10 && POSES.every(x => /^v6\/poses\/.+-(prepare|release)\.webp$/.test(x)) && ARENAS.length === 4 && NEUTRAL.length === 2, JSON.stringify({ POSES, ARENAS, NEUTRAL }));
const dec7 = await p.evaluate(async ({ imgs, film }) => {
  const out = { img: [], film: null };
  for (const path of imgs) {
    try { const r = await fetch('/' + path); const bmp = await createImageBitmap(await r.blob()); out.img.push({ path, status: r.status, w: bmp.width, h: bmp.height }); } catch (e) { out.img.push({ path, error: String(e) }); }
  }
  out.film = await new Promise(res => { const v = document.createElement('video'); v.muted = true; v.preload = 'metadata'; const t = setTimeout(() => res({ error: 'timeout' }), 8000);
    v.onloadedmetadata = () => { clearTimeout(t); res({ d: v.duration, w: v.videoWidth, h: v.videoHeight }); }; v.onerror = () => { clearTimeout(t); res({ error: String(v.error?.code) }); }; v.src = '/' + film; });
  return out;
}, { imgs: [...POSES, ...ARENAS, NEUTRAL.find(x => x.endsWith('.webp'))], film: NEUTRAL.find(x => x.endsWith('.mp4')) });
for (const i of dec7.img) c.ok(`decode ${i.path}`, !i.error && i.status === 200 && i.w > 0 && i.h > 0, JSON.stringify(i));
c.ok('the neutral defeat film loads its metadata (about 6.6 s, has a picture)', !dec7.film?.error && Math.abs(dec7.film.d - 158 / 24) < 0.2 && dec7.film.w > 0, JSON.stringify(dec7.film));

// ---------------------------------------------------------------- Part 2 helpers (real input only)
// v4: spoken story voices (original /audio/voices/ and regenerated /audio/voices-v4/) must never start inside a battle.
const SPOKEN = /^\/audio\/voices(-v4)?\//;
const REACTION = /^\/audio\/reactions-v4\//;
// v7: the hero is always the painted Ember; every rival is still played so all 10 effect files are routed.
const PAIRS = [['ember', 'miso', 'clown'], ['ember', 'rattle', 'undertaker'], ['ember', 'moth', 'revenant'], ['ember', 'devil', 'devil']];
const plays = () => p.evaluate(() => window.__v3.plays.slice());
const fetched = () => p.evaluate(() => window.__v3.fetched.slice());
const urlsSince = (all, n) => all.slice(n).map(x => x.url);
const you = () => p.evaluate(() => { const e = document.querySelector('[data-role=you] [data-avatar]'); const img = e?.querySelector('img'); return e ? { avatar: e.getAttribute('data-avatar'), portrait: e.getAttribute('data-portrait'), pose: e.getAttribute('data-pose'), poseArt: e.getAttribute('data-pose-art'), stress: e.getAttribute('data-stress'), panic: e.getAttribute('data-panic'), src: img ? new URL(img.currentSrc || img.src).pathname : null, natural: img?.naturalWidth ?? 0 } : null; });
const foePackets = () => p.evaluate(() => document.querySelectorAll('[data-packet][data-from=b]').length);
const myPackets = () => p.evaluate(() => document.querySelectorAll('[data-packet][data-from=a]').length);
/** Advances page time in small steps (real time in between lets audio loads finish). Handles a hint dialog with its visible button. */
async function stepUntil(pred, maxPageMs, label) {
  for (let t = 0; t < maxPageMs; t += 100) {
    const s = await readState(p);
    if (s.dialog === 'hint') { note(`hint during ${label}: "${(await p.locator('[data-hint-text]').textContent())?.trim()}" (clocks frozen; closed with Got it)`); await realWait(50); await sleep(450); await p.locator('[data-action=hint-ok]').click(); continue; }
    if (await pred(s)) return true;
    await sleep(100); await realWait(25);
  }
  return false;
}

async function startPractice20(rival) {
  await p.locator('[data-action=practice]').click();
  await waitScreen(p, 'practice');
  await p.locator(`[data-rival=${rival}]`).click();
  await p.locator('[data-slider=pace]').focus();
  await p.keyboard.press('Home');
  for (let i = 0; i < 10; i++) await p.keyboard.press('ArrowRight');
  const pace = (await p.locator('[data-pace]').innerText()).trim();
  await p.locator('[data-action=start-practice]').click();
  await waitScreen(p, 'battle');
  await p.waitForSelector('[data-card]');
  return pace;
}
async function leaveBattle() {
  await p.keyboard.press('Escape');
  await p.locator('[data-action=leave]').click();
  await p.locator('[data-action=leave-confirm]').click();
  await waitScreen(p, 'practice');
  await p.locator('[data-action=practice-back]').click();
  await waitScreen(p, 'title');
}

// ---------------------------------------------------------------- Part 2: four preset/boss runs
await useVirtualClock(p);
await p.goto(`${BASE}/?seed=11`);
await p.waitForSelector('[data-action=sound]');
await p.locator('[data-action=sound]').click();
c.ok('Sound on by a real click creates the audio context', await until(p, () => document.querySelector('[data-screen]')?.getAttribute('data-sound') === 'on'), JSON.stringify(await appAttrs(p)));
const rows = [];
for (const [preset, rival, boss] of PAIRS) {
  const row = { preset, rival, boss };
  const ctl = await customizationControls(p);
  c.ok(`${boss}: the title has no wizard chooser or identity control (fixed hero)`, ctl.length === 0, ctl.join(',') || 'none');
  row.pace = await startPractice20(rival);
  c.ok(`${preset}/${boss}: Practice pace set to 20 WPM with real keys`, row.pace === '20', row.pace);
  let y = await you();
  c.ok(`${preset}: the battle shows the painted ${preset} portrait (normal image, decoded)`, y?.avatar === 'painted' && y.portrait === preset && y.src === `/assets/wizard/${preset}.webp` && y.natural > 0 && y.stress === 'false', JSON.stringify(y));

  // Rival launch: attack effect + bark, and no hit sound yet.
  let n0 = (await plays()).length;
  const launched = await stepUntil(async () => (await foePackets()) > 0, 20000, `${boss} launch`);
  await stepUntil(async () => urlsSince(await plays(), n0).includes(`/audio/sfx/${boss}-attack.m4a`), 1500, `${boss} attack cue`);
  let u = urlsSince(await plays(), n0);
  row.launch = u;
  c.ok(`${boss}: the rival's launch plays sfx/${boss}-attack, no spoken line and no hit sound (v4: nonverbal only)`, launched && u.includes(`/audio/sfx/${boss}-attack.m4a`) && !u.some(x => SPOKEN.test(x)) && !u.some(x => /-hit\.m4a$/.test(x)), u.join(', '));

  // Arrival on me: player-hit, Spirit drops, stress portrait for about 1 s.
  const sp0 = (await readState(p)).spirit;
  n0 = (await plays()).length;
  const hit = await stepUntil(async s => s.spirit < sp0, 4000, `${boss} arrival`);
  y = await you();
  await stepUntil(async () => urlsSince(await plays(), n0).includes('/audio/sfx/player-hit.m4a'), 1500, 'player-hit cue');
  u = urlsSince(await plays(), n0);
  row.arrive = u; row.stressDuring = y;
  c.ok(`${boss}: the arrival on me plays sfx/player-hit only once it lands`, hit && u.includes('/audio/sfx/player-hit.m4a'), u.join(', '));
  c.ok(`${preset}: being hit swaps in the stress portrait (${preset}-stress.webp, decoded)`, y?.stress === 'true' && y.src === `/assets/wizard/${preset}-stress.webp` && y.natural > 0, JSON.stringify(y));
  await stepUntil(async () => (await you())?.stress === 'false', 2000, 'panic end');
  y = await you();
  c.ok(`${preset}: after about 1 s of panic the normal portrait returns`, y?.stress === 'false' && y.src === `/assets/wizard/${preset}.webp`, JSON.stringify(y));
  if (preset === 'ember') await shot(p, 'v3-media-ember-after-hit');

  // My spell: choose with a real key, type it, launch -> player-attack; arrival -> <boss>-hit.
  await p.keyboard.press('1');
  await sleep(80);
  let s = await readState(p);
  const text = s.inc?.text ?? '';
  let typingPose = null;
  for (const [i, k] of [...text.slice(0, -1)].entries()) { await p.keyboard.press(k); await sleep(40); await realWait(5); if (i === 2) typingPose = await you(); }
  row.typingPose = typingPose;
  c.ok(`${boss}: while I type, the hero shows the delivered Ember prepare pose (/v6/poses/ember-prepare.webp, decoded)`, typingPose?.pose === 'prepare' && typingPose.poseArt === 'delivered' && typingPose.src === '/v6/poses/ember-prepare.webp' && typingPose.natural > 0, JSON.stringify(typingPose));
  n0 = (await plays()).length;
  await p.keyboard.press(text.slice(-1));
  await stepUntil(async () => (await myPackets()) > 0, 1000, 'my launch');
  await stepUntil(async () => urlsSince(await plays(), n0).includes('/audio/sfx/player-attack.m4a'), 1500, 'player-attack cue');
  u = urlsSince(await plays(), n0);
  row.myLaunch = u;
  c.ok(`${boss}: my finished spell plays sfx/player-attack at launch and no ${boss}-hit yet`, text.length > 0 && u.includes('/audio/sfx/player-attack.m4a') && !u.includes(`/audio/sfx/${boss}-hit.m4a`), `${text.length} chars typed; ${u.join(', ')}`);
  const foe0 = (await p.evaluate(() => Number(document.querySelectorAll('[data-region=hud] [role=meter]')[3]?.getAttribute('aria-valuenow'))));
  n0 = (await plays()).length;
  const landed = await stepUntil(async () => Number(await p.evaluate(() => document.querySelectorAll('[data-region=hud] [role=meter]')[3]?.getAttribute('aria-valuenow'))) < foe0, 4000, 'my arrival');
  await stepUntil(async () => urlsSince(await plays(), n0).includes(`/audio/sfx/${boss}-hit.m4a`), 1500, `${boss}-hit cue`);
  u = urlsSince(await plays(), n0);
  row.myArrive = u;
  c.ok(`${boss}: my spell's arrival (rival Spirit drops) plays sfx/${boss}-hit`, landed && u.includes(`/audio/sfx/${boss}-hit.m4a`), u.join(', '));
  rows.push(row);
  await leaveBattle();
}
const allPlayed = new Set((await plays()).map(x => x.url));
const sfxPlayed = m4as.filter(m => allPlayed.has('/' + m));
c.ok('all 10 effect files were played through real Practice events (player + 4 boss families)', sfxPlayed.length === 10, `${sfxPlayed.length}: ${sfxPlayed.join(', ')}`);

// ---------------------------------------------------------------- Part 3: controls
// Reaction cooldown, causal form (v4). Grinwick at the 32 preset: BOSS_PLANS.miso act 1 opens 'pie', 'pie' (12 chars,
// recovery 1.0 s), so the expected launch gap is 1.0 + 12 / (32 x 5 / 60) = 5.5 s, inside the 6 s boss 'cast' reaction
// cooldown (REACTION_COOLDOWN_MS.cast, director.ts sends nv:clown:cast with each clown launch). The busy-voice state at the
// second launch is read from the recorded starts (url, page time, buffer duration), so a busy voice cannot pass as the
// cooldown. Needs the delivered reaction takes: with none decodable it is NOT REACHED (a failure, never a pass).
const PIE = BOSS_PLANS.miso.moves.pie;
const EXPECT_GAP = PIE.recovery + PIE.chars / (32 * 5 / 60);
const CAST_CD_S = REACTION_COOLDOWN_MS.cast / 1000;
await p.locator('[data-action=practice]').click();
await waitScreen(p, 'practice');
await p.locator('[data-rival=miso]').click();
await p.locator('[data-preset="32"]').click();
const cdPace = (await p.locator('[data-pace]').innerText()).trim();
await p.locator('[data-action=start-practice]').click();
await waitScreen(p, 'battle');
let n1 = (await plays()).length;
await stepUntil(async () => urlsSince(await plays(), n1).filter(x => x === '/audio/sfx/clown-attack.m4a').length >= 2, 16000, 'two clown launches');
const cd = (await plays()).slice(n1);
const atk = cd.filter(x => x.url === '/audio/sfx/clown-attack.m4a').map(x => x.at);
const casts = cd.filter(x => /^\/audio\/reactions-v4\/clown-cast-\d+\.m4a$/.test(x.url)).map(x => x.at);
const gap = atk.length >= 2 ? (atk[1] - atk[0]) / 1000 : null;
const voiceLike = x => SPOKEN.test(x.url) || REACTION.test(x.url);
const voiceBusy = atk.length >= 2 ? cd.filter(x => voiceLike(x) && x.at <= atk[1] && atk[1] < x.at + x.dur * 1000).map(x => x.url) : null;
const voices = cd.filter(voiceLike).map(x => ({ url: x.url, at: Math.round(x.at - (atk[0] ?? 0)), dur: Math.round(x.dur * 100) / 100 }));
const cdDetail = JSON.stringify({ pace: cdPace, gapSeconds: gap, expectGap: EXPECT_GAP, castCooldownS: CAST_CD_S, attacks: atk.length, castReactions: casts.length, voiceBusyAtSecondLaunch: voiceBusy, voicesMsFromFirstLaunch: voices });
c.ok(`reaction cooldown setup: Practice pace 32 and the second launch comes ${EXPECT_GAP.toFixed(1)} s +- 0.3 s after the first (pie recovery + windup), inside the ${CAST_CD_S} s cast cooldown`, cdPace === '32' && gap !== null && Math.abs(gap - EXPECT_GAP) <= 0.3 && gap < CAST_CD_S, cdDetail);
c.ok('no spoken line starts in the battle (v4: battle voice is nonverbal only)', !cd.some(x => SPOKEN.test(x.url)), cdDetail);
if (casts.length === 0) c.ok('reaction cooldown: NOT REACHED (no clown cast reaction take started; the v4 reaction files are not delivered or did not decode)', false, cdDetail);
else {
  c.ok('reaction cooldown: no voice is playing at the second launch, so the cooldown alone decides the reaction', Array.isArray(voiceBusy) && voiceBusy.length === 0, cdDetail);
  c.ok('reaction cooldown: both launches play the attack effect, the clown cast reaction plays once (with the first launch) and is suppressed at the second', atk.length >= 2 && casts.length === 1 && casts[0] <= atk[0] + 500, cdDetail);
}

// Mute: master gain 0, restored by unmute.
await p.locator('[data-action=settings]').click();
await p.waitForSelector('dialog[open][data-dialog=settings]');
await p.getByLabel('Mute everything').check();
await realWait(100);
const am = await audioSnapshot(p);
c.ok('mute sets the master gain to 0', am.master === 0, String(am.master));
await p.getByLabel('Mute everything').uncheck();
await realWait(100);
c.ok('unmute restores the master gain', (await audioSnapshot(p)).master > 0);
await p.locator('[data-action=close-settings]').click();
if ((await readState(p)).dialog === 'pause') await p.locator('[data-action=resume]').click();

// Sound off then on: the context closes and the cache is dropped, so the next attack effect is fetched again.
const f0 = (await fetched()).filter(x => x === '/audio/sfx/clown-attack.m4a').length;
await p.locator('[data-action=sound]').click();
await realWait(200);
const off = await appAttrs(p);
const closed = (await audioSnapshot(p)).closed;
await p.locator('[data-action=sound]').click();
await realWait(200);
if ((await readState(p)).dialog === 'pause') await p.locator('[data-action=resume]').click();
n1 = (await plays()).length;
await stepUntil(async () => urlsSince(await plays(), n1).includes('/audio/sfx/clown-attack.m4a'), 12000, 'launch after sound on');
const f1 = (await fetched()).filter(x => x === '/audio/sfx/clown-attack.m4a').length;
c.ok('Sound off closes the context; after Sound on the effect is fetched and decoded again (cache dropped)', off.sound === 'off' && closed >= 1 && f1 > f0, JSON.stringify({ sound: off.sound, closed, fetchesBefore: f0, fetchesAfter: f1 }));

// ---------------------------------------------------------------- end
const spokenInBattle = (await plays()).filter(x => SPOKEN.test(x.url)).map(x => x.url);
c.ok('across every battle in this run no spoken line started (all AudioBufferSourceNode starts traced)', spokenInBattle.length === 0, spokenInBattle.join(', '));
c.ok('no external requests', h.external.length === 0, h.external.join(','));
c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
// Retired with the v7 fixed hero (the chooser no longer exists). Old passing record kept as
// evidence/midnight-shelter-rebuild/v7/raw/b4/qa/v3-media-pre-b4-historical.json.
const RETIRED = [
  { old: '<preset>: the wizard chooser selects Painted and the <preset> portrait with real clicks', now: 'the title has no chooser (this suite, per rival); v7-flow B checks every reachable screen' },
  { old: 'rowan/ash/morrow: the battle shows that painted portrait and its stress image', now: 'their 6 files still decode in Part 1; the fixed Ember portrait, stress swap and return run against all 4 rivals here' },
];
const failed = c.save({ manifest, decode: dec, rows, log, audioRequests: [...new Set(h.audioRequests)].sort(), decodeV7: dec7, retired: RETIRED });
await h.close();
process.exit(failed ? 1 : 0);
