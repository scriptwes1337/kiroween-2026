// v4 audio acceptance in real Chrome (normal autoplay policy, one Chrome process, pages one after another).
// Usage: MS_BASE=http://127.0.0.1:4182 node qa/v4-audio.mjs      Result: qa/results/v4-audio.json (fresh each run).
// Watchdog 420 s (Checks); a runner should hard-kill at 425 s.
//
// PART 0 PREFLIGHT: evidence/midnight-shelter-rebuild/media-voices-v4.sha256 must list exactly the 79 v4 files: the 25
//   story keys (src/services/audio/storyVoices.ts) under audio/voices-v4/ and the 54 reactions (src/services/audio/
//   reactions.ts) under audio/reactions-v4/. A missing manifest or a wrong count fails; nothing is skipped.
// PART 1 FILE READINESS (native decoder, NOT gameplay): each of the 79 is fetched from the app server, its SHA-256 is
//   checked against the manifest, and it is decoded with OfflineAudioContext (duration vs the recorded ingest duration, non-zero RMS, peak). This proves
//   the files decode in Chrome; it says nothing about how they sound.
// PART 2 GAMEPLAY ROUTING (real UI): sound on by a click, the voice picked in the Wizard screen, Practice set up by clicks
//   and keys, real typing. Observation only: a URL tracer records which file each AudioBufferSourceNode started, and when
//   it really ended or was stopped (native events; nothing calls onended). No engine or app state is read or written.
// PART 3 CONTROLS and FINALE: mute, pause, sound off; Result death -> laugh chain; Finale cinematic duck and skip.
// NOT reachable through the UI (unit-tested only, see tests/audio.test.ts): story dialogue blocking a reaction (a story line
//   and a battle reaction never overlap in the UI), and the cinematic duck combined with dialogue (the Finale plays no
//   dialogue). These are recorded as unit-only, not as browser passes.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, Checks, sleep, realWait, until, audioSnapshot, appAttrs, useVirtualClock, BASE, ROOT } from './lib/chrome.mjs';
import { readState, waitScreen } from './lib/bot.mjs';
import { customizationControls } from './lib/v7.mjs';


const c = new Checks('v4-audio', 420000);
const log = [];
const note = s => { log.push(s); console.log(`  ${s}`); };
const unitOnly = [
  'voice fx profile values (wet level, pre-delay, low-pass, IR length) and the dry fallback without a convolver (tests/audio-voice-fx.test.ts); the browser checks below only observe graph routing and disconnects, not sound quality',
  'a naturally ended line\'s tail ringing out, then being freed, with its callback called once (tests/audio-voice-fx.test.ts)',
  'story dialogue blocks and stops reactions (tests/audio.test.ts "story dialogue always wins")',
  'cinematic duck composed with the dialogue duck (tests/audio.test.ts "setCinematicDuck() overlapping with dialogue")',
];

// ---------------------------------------------------------------- PART 0: preflight
const { REACTION_FILES } = await import(join(ROOT, 'src', 'services', 'audio', 'reactions.ts'));
const { STORY_VOICE_KEYS } = await import(join(ROOT, 'src', 'services', 'audio', 'storyVoices.ts'));
const expected = [...STORY_VOICE_KEYS.map(k => `audio/voices-v4/${k}.m4a`), ...REACTION_FILES.map(f => `audio/reactions-v4/${f}.m4a`)].sort();
const MANIFEST = join(ROOT, '..', 'evidence', 'midnight-shelter-rebuild', 'media-voices-v4.sha256');
const manifest = existsSync(MANIFEST) ? readFileSync(MANIFEST, 'utf8').trim().split('\n').map(l => { const [hash, path] = l.split(/\s+/); return { hash, path }; }) : null;
const okManifest = !!manifest && manifest.length === 79 && JSON.stringify(manifest.map(m => m.path).sort()) === JSON.stringify(expected);
c.ok('preflight: media-voices-v4.sha256 lists exactly the 25 story + 54 reaction files', okManifest,
  manifest ? `${manifest.length} entries; missing ${expected.filter(p => !manifest.some(m => m.path === p)).length}, extra ${manifest.filter(m => !expected.includes(m.path)).length}` : `no manifest at ${MANIFEST}`);
c.ok('preflight: the static lists are 25 story keys and 54 reaction files', STORY_VOICE_KEYS.length === 25 && REACTION_FILES.length === 54, `${STORY_VOICE_KEYS.length} / ${REACTION_FILES.length}`);
const localOk = !!manifest && manifest.every(m => existsSync(join(ROOT, 'public', m.path)) && createHash('sha256').update(readFileSync(join(ROOT, 'public', m.path))).digest('hex') === m.hash);
c.ok('preflight: every manifest file exists in public/ with its manifest hash', localOk);
if (!okManifest || !localOk) {
  const failed = c.save({ stage: 'preflight', expected, log });
  process.exit(failed ? 1 : 0);
}

// URL tracer: which fetched file each started source plays, and its real end or stop time (observation only).
const TRACER = `(() => {
  const ab2url = new WeakMap(); const buf2url = new WeakMap(); let id = 0;
  window.__v4 = { plays: [] };
  const oab = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = function () { const u = new URL(this.url).pathname; return oab.call(this).then(b => { ab2url.set(b, u); return b; }); };
  const odec = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (b, ...r) { const u = ab2url.get(b); const p = odec.call(this, b, ...r); return p && p.then ? p.then(x => { if (u) buf2url.set(x, u); return x; }) : p; };
  const ostart = AudioBufferSourceNode.prototype.start; const ostop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start = function (...a) {
    const rec = { id: ++id, url: this.buffer ? buf2url.get(this.buffer) ?? '?' : '?', at: performance.now(), wall: Date.now(), dur: this.buffer ? this.buffer.duration : 0, endedWall: null, stoppedWall: null };
    window.__v4.plays.push(rec); this.__v4 = rec;
    this.addEventListener('ended', () => { rec.endedWall = Date.now(); });
    return ostart.apply(this, a);
  };
  AudioBufferSourceNode.prototype.stop = function (...a) { if (this.__v4 && !this.__v4.stoppedWall) this.__v4.stoppedWall = Date.now(); return ostop.apply(this, a); };
  // Graph tracer (voice effects): node-to-node connect() edges are kept even after disconnect, so a source's wet send stays
  // visible in history; every ConvolverNode records whether it was disconnected. Native observation only, no audio analysis.
  const srcNode = new Map(); const edges = new WeakMap(); const convs = [];
  const oconn = AudioNode.prototype.connect; const odisc = AudioNode.prototype.disconnect;
  AudioNode.prototype.connect = function (dst, ...r) {
    if (dst instanceof AudioNode) { let l = edges.get(this); if (!l) edges.set(this, l = []); l.push(dst); }
    return oconn.call(this, dst, ...r);
  };
  AudioNode.prototype.disconnect = function (...r) { if (this.__conv && !this.__conv.discWall) this.__conv.discWall = Date.now(); return odisc.apply(this, r); };
  const ocv = BaseAudioContext.prototype.createConvolver;
  BaseAudioContext.prototype.createConvolver = function (...a) { const n = ocv.apply(this, a); n.__conv = { wall: Date.now(), discWall: null }; convs.push(n.__conv); return n; };
  const ostart2 = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { const r = ostart2.apply(this, a); if (this.__v4) srcNode.set(this.__v4.id, this); return r; };
  /** True if a ConvolverNode is reachable from the source through recorded edges (source -> gain -> send -> delay -> filter -> convolver). */
  window.__v4.wetOf = id => {
    const s = srcNode.get(id); if (!s) return null;
    const seen = new Set([s]); let q = [s];
    for (let d = 0; d < 6 && q.length; d++) {
      const nx = [];
      for (const n of q) for (const m of edges.get(n) ?? []) { if (m instanceof ConvolverNode) return true; if (!seen.has(m)) { seen.add(m); nx.push(m); } }
      q = nx;
    }
    return false;
  };
  window.__v4.convs = () => convs.map(x => ({ ...x }));
})();`;

const h = await launch({ spy: true });
await h.ctx.addInitScript(TRACER);
const p = h.page;

// ---------------------------------------------------------------- PART 1: file readiness (native decoder)
await p.goto(BASE);
await p.waitForSelector('[data-action]');
const dec = await p.evaluate(async list => {
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const out = [];
  for (const { path, hash } of list) {
    try {
      const r = await fetch('/' + path); const bytes = await r.arrayBuffer();
      const sha = hex(await crypto.subtle.digest('SHA-256', bytes));
      const buf = await new OfflineAudioContext(1, 44100, 44100).decodeAudioData(bytes.slice(0));
      let peak = 0; let sq = 0; let n = 0;
      for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; sq += v * v; n++; } }
      out.push({ path, status: r.status, shaOk: sha === hash, dur: buf.duration, ch: buf.numberOfChannels, rate: buf.sampleRate, peakDb: 20 * Math.log10(peak || 1e-9), rmsDb: 10 * Math.log10(sq / n || 1e-12) });
    } catch (e) { out.push({ path, error: String(e) }); }
  }
  return out;
}, manifest);
// Durations (root policy v2): whole natural performances, so reaction lengths are only a SANITY range (0.15-5.0 s); the
// strict check is the decoded duration against the duration recorded at ingest (latest accepted ingest block), +-0.06 s.
// Story files are whole lines (recorded 2.92-14.27 s); sanity 1.0-20 s.
const rangeFor = path => /\/voices-v4\//.test(path) ? [1.0, 20] : [0.15, 5.0];
const EVD = join(ROOT, '..', 'evidence', 'midnight-shelter-rebuild');
const recorded = {};
for (const r of JSON.parse(readFileSync(join(EVD, 'v4-story-source-jobs.json'), 'utf8')).records) recorded[`audio/voices-v4/${r.key}.m4a`] = r.ingest?.durationSeconds;
for (const r of JSON.parse(readFileSync(join(EVD, 'v4-reaction-source-jobs.json'), 'utf8')).records) for (const o of r.outputs) {
  const blocks = Object.keys(o).filter(k => /^ingest/.test(k)).sort().map(k => o[k]).filter(b => b && b.status === 'accepted' && typeof (b.finalSeconds ?? b.durationSeconds) === 'number');
  const b = blocks[blocks.length - 1];
  if (b) recorded[`audio/reactions-v4/${o.key}.m4a`] = b.finalSeconds ?? b.durationSeconds;
}
for (const d of dec) {
  const [lo, hi] = rangeFor(d.path);
  const rec = recorded[d.path];
  c.ok(`file ${d.path}: served, hash matches, decodes natively, duration matches the recorded ${rec ?? '?'} s (+-0.06, sanity ${lo}-${hi} s), non-zero signal, peak <= -2 dBFS`,
    !d.error && d.status === 200 && d.shaOk && typeof rec === 'number' && Math.abs(d.dur - rec) <= 0.06 && d.dur >= lo && d.dur <= hi && d.rmsDb > -60 && d.peakDb <= -1.9, JSON.stringify({ ...d, recorded: rec }));
}
c.ok('file readiness: all 79 files decode natively (this is decoding, not a listening check)', dec.filter(d => !d.error && d.dur > 0 && d.shaOk).length === 79);

// ---------------------------------------------------------------- PART 2 helpers (real input only)
const plays = () => p.evaluate(() => window.__v4.plays.map(x => ({ ...x })));
const since = (all, n) => all.slice(n);
/** Voice-effects routing per started source (graph history, see the tracer): { url, wet } for each play after index n. */
const wetSince = n => p.evaluate(n => window.__v4.plays.slice(n).map(x => ({ url: x.url, wet: window.__v4.wetOf(x.id) })), n);
const openConvs = () => p.evaluate(() => window.__v4.convs().filter(x => !x.discWall).length);
const isNV = u => /^\/audio\/reactions-v4\//.test(u);
const nvOf = u => { const m = /^\/audio\/reactions-v4\/(.+)-(cast|hurt|laugh|ultimate|death)-(\d\d)\.m4a$/.exec(u); return m ? { actor: m[1], kind: m[2], take: Number(m[3]) } : null; };
const OLD_SPOKEN = /^\/audio\/voices(-v4)?\/(player-(ember|ash)-(cast|hurt|ultimate|defy)|(clown|undertaker|revenant|devil)-(attack|memory|laugh)|devil-taunt)\.m4a$/;
const hudFoe = () => p.evaluate(() => Number(document.querySelectorAll('[data-region=hud] [role=meter]')[3]?.getAttribute('aria-valuenow')));
const foePackets = () => p.evaluate(() => document.querySelectorAll('[data-packet][data-from=b]').length);
const myPackets = () => p.evaluate(() => document.querySelectorAll('[data-packet][data-from=a]').length);
/** Advances page time in 100 ms steps, with real time between steps so loads finish and native sources really play. */
async function stepUntil(pred, maxPageMs, label) {
  for (let t = 0; t < maxPageMs; t += 100) {
    const s = await readState(p);
    if (s.dialog === 'hint') { note(`hint during ${label}: "${(await p.locator('[data-hint-text]').textContent())?.trim()}" (closed with Got it)`); await realWait(50); await sleep(450); await p.locator('[data-action=hint-ok]').click(); continue; }
    if (await pred(s)) return true;
    await sleep(100); await realWait(25);
  }
  return false;
}
/**
 * Waits real (wall) time until every reaction source started so far has ended or been stopped (native events only). The
 * bound comes from the actual buffer durations still playing (+1 s), capped at 6 s; no fixed take length is assumed.
 */
async function waitReactionsDone() {
  const t0 = Date.now();
  const openNow = (await plays()).filter(x => isNV(x.url) && !x.endedWall && !x.stoppedWall);
  const maxWallMs = Math.min(6000, Math.max(1000, ...openNow.map(x => x.wall + x.dur * 1000 + 1000 - t0)));
  while (Date.now() - t0 < maxWallMs) {
    const open = (await plays()).filter(x => isNV(x.url) && !x.endedWall && !x.stoppedWall);
    if (!open.length) return true;
    await realWait(100);
  }
  return false;
}
async function startPractice(rival, preset) {
  await p.locator('[data-action=practice]').click();
  await waitScreen(p, 'practice');
  await p.locator(`[data-rival=${rival}]`).click();
  await p.locator(`[data-preset="${preset}"]`).click();
  await p.locator('[data-action=start-practice]').click();
  await waitScreen(p, 'battle');
  await p.waitForSelector('[data-card]');
}
async function leaveBattle() {
  await p.keyboard.press('Escape');
  await p.locator('[data-action=leave]').click();
  await p.locator('[data-action=leave-confirm]').click();
  await waitScreen(p, 'practice');
  await p.locator('[data-action=practice-back]').click();
  await waitScreen(p, 'title');
}
// v7 batch 4: one fixed hero with the Ember voice and no chooser. The old real-click voice choice is retired; this
// confirms the title offers no identity control and the hero's reactions are the Ember takes (player-ember-*).
async function chooseVoice(v) {
  const ctl = await customizationControls(p);
  return v === 'ember' && ctl.length === 0;
}
async function typeCard(slot = '1') {
  await p.keyboard.press(slot); await sleep(80);
  const text = (await readState(p)).inc?.text ?? '';
  for (const k of text) { await p.keyboard.press(k); await sleep(40); await realWait(5); }
  return text;
}

// ---------------------------------------------------------------- PART 2: routing in real Practice battles
await useVirtualClock(p);
await p.goto(`${BASE}/?seed=11`);
await p.waitForSelector('[data-action=sound]');
await p.locator('[data-action=sound]').click();
c.ok('Sound on by a real click', await until(p, () => document.querySelector('[data-screen]')?.getAttribute('data-sound') === 'on'), JSON.stringify(await appAttrs(p)));

// Story voice path through the real Gallery: the first prologue line plays the v4 file.
await p.locator('[data-action=gallery]').click();
await waitScreen(p, 'gallery');
let n0 = (await plays()).length;
await p.locator('[data-action=play-story-intro]').click();
await waitScreen(p, 'cinematic');
await until(p, n => window.__v4.plays.slice(n).some(x => x.url.startsWith('/audio/voices')), n0, 4000);
let u = since(await plays(), n0).map(x => x.url).filter(x => x.startsWith('/audio/voices'));
c.ok('story: the prologue\'s first line plays /audio/voices-v4/warden-warning.m4a (not the baseline file)', u[0] === '/audio/voices-v4/warden-warning.m4a', u.join(', '));
let w = (await wetSince(n0)).filter(x => x.url.startsWith('/audio/voices'));
c.ok('voice fx (graph): the Warden story line has a parallel wet send reaching a ConvolverNode, and music started here has none', w.length > 0 && w[0].wet === true && (await wetSince(n0)).filter(x => x.url.startsWith('/audio/music')).every(x => x.wet === false), JSON.stringify(await wetSince(n0)));
await p.keyboard.press('Escape');
await waitScreen(p, 'gallery');
await p.locator('[data-action=gallery-back]').click();
await waitScreen(p, 'title');

// v7: the fixed hero always speaks with the Ember voice; the four rivals are all still played.
const PAIRS = [['ember', 'miso', 'clown'], ['ember', 'rattle', 'undertaker'], ['ember', 'moth', 'revenant'], ['ember', 'devil', 'devil']];
const rows = [];
for (const [voice, rival, boss] of PAIRS) {
  const row = { voice, rival, boss };
  row.voiceChosen = await chooseVoice(voice);
  const me = `player-${voice}`;
  await startPractice(rival, '10');
  const start = (await plays()).length;
  // Rival launch: attack effect + the boss's cast reaction, no hit.
  n0 = (await plays()).length;
  const launched = await stepUntil(async () => (await foePackets()) > 0, 30000, `${boss} launch`);
  await stepUntil(async () => since(await plays(), n0).some(x => nvOf(x.url)?.actor === boss), 1500, `${boss} cast reaction`);
  let ev = since(await plays(), n0).map(x => x.url);
  row.launch = ev;
  c.ok(`${voice}/${boss}: rival launch plays sfx/${boss}-attack and a ${boss}-cast-NN reaction, and no hit sound`, launched && ev.includes(`/audio/sfx/${boss}-attack.m4a`) && ev.some(x => nvOf(x)?.actor === boss && nvOf(x).kind === 'cast') && !ev.some(x => /-hit\.m4a$|-hurt-\d\d\.m4a$/.test(x)), ev.join(', '));
  // Arrival on me: player hit + my hurt reaction in MY profile voice.
  const sp0 = (await readState(p)).spirit;
  n0 = (await plays()).length;
  const hit = await stepUntil(async s => s.spirit < sp0, 5000, `${boss} arrival`);
  await stepUntil(async () => since(await plays(), n0).some(x => nvOf(x.url)?.kind === 'hurt'), 1500, 'my hurt');
  ev = since(await plays(), n0).map(x => x.url);
  row.arrive = ev;
  c.ok(`${voice}/${boss}: a real hit on me plays sfx/player-hit and a ${me}-hurt-NN reaction (my own profile voice)`, hit && ev.includes('/audio/sfx/player-hit.m4a') && ev.some(x => nvOf(x)?.actor === me && nvOf(x).kind === 'hurt'), ev.join(', '));
  await waitReactionsDone();
  // My spell: player attack + my cast reaction at launch; boss hit + boss hurt on arrival.
  // Since combat v3 the rival keeps typing its moves (10 WPM here); a rival packet can meet mine and the clash rule
  // cancels it, which is a counter, not an arrival. So the card is typed only when the lane holds no rival packet and
  // the rival's current windup needs at least 4 more seconds (more than the 2.8 s flight). Page clock, real keys.
  await stepUntil(async () => p.evaluate(() => {
    const m = /WINDUP · .+? ([\d.]+)\/(\d+)$/.exec((document.querySelector('[role=meter][aria-label="Rival casting"]')?.textContent ?? '').replace(/\s+/g, ' ').trim());
    return document.querySelectorAll('[data-packet][data-from=b]').length === 0 && Boolean(m) && (Number(m[2]) - Number(m[1])) / (10 * 5 / 60) >= 8;
  }), 40000, 'a quiet lane for my spell');
  // The controller's per-actor cooldown (cast 6 s) is in PAGE time and spans battles; the Practice hops between battles
  // take almost no page time, so wait until my last cast reaction is at least 6.1 s of page time old (real behaviour).
  await stepUntil(async () => p.evaluate(a => { const last = window.__v4.plays.filter(x => new RegExp(`/reactions-v4/${a}-cast-`).test(x.url)).at(-1); return !last || performance.now() - last.at >= 6100; }, me), 8000, 'my cast cooldown');
  await waitReactionsDone();
  const quietMeter = await p.evaluate(() => document.querySelector('[role=meter][aria-label="Rival casting"]')?.textContent ?? '');
  // The shortest card keeps typing time well inside the quiet window.
  const shortSlot = String(((await readState(p)).cards.slice().sort((x, y) => x.text.length - y.text.length)[0]?.slot) ?? 1);
  n0 = (await plays()).length;
  const text = await typeCard(shortSlot);
  await stepUntil(async () => (await myPackets()) > 0, 1000, 'my launch');
  // The arrival baseline (rival Spirit and the play index) is taken right at my launch, BEFORE any wait: the packet
  // lands 2.8 s later, and the boss's hurt reaction (priority 3) may pre-empt my cast reaction (priority 2) at arrival.
  const foe0 = await hudFoe();
  const nArr = (await plays()).length;
  await stepUntil(async () => since(await plays(), n0).some(x => nvOf(x.url)?.actor === me && nvOf(x.url).kind === 'cast'), 1500, 'my cast reaction');
  ev = since(await plays(), n0).map(x => x.url);
  row.myLaunch = ev;
  c.ok(`${voice}/${boss}: my finished spell plays sfx/player-attack and a ${me}-cast-NN reaction, no ${boss}-hit yet`, text.length > 0 && ev.includes('/audio/sfx/player-attack.m4a') && ev.some(x => nvOf(x)?.actor === me && nvOf(x).kind === 'cast') && !ev.includes(`/audio/sfx/${boss}-hit.m4a`), ev.join(', '));
  const landed = await stepUntil(async () => (await hudFoe()) < foe0, 5000, 'my arrival');
  await stepUntil(async () => since(await plays(), nArr).some(x => nvOf(x.url)?.actor === boss && nvOf(x.url).kind === 'hurt'), 1500, `${boss} hurt`);
  ev = since(await plays(), nArr).map(x => x.url);
  row.myArrive = ev;
  row.quietMeter = quietMeter;
  c.ok(`${voice}/${boss}: my spell's arrival plays sfx/${boss}-hit and a ${boss}-hurt-NN reaction`, landed && ev.includes(`/audio/sfx/${boss}-hit.m4a`) && ev.some(x => nvOf(x)?.actor === boss && nvOf(x).kind === 'hurt'), `${ev.join(', ')} (rival meter when typing began: ${quietMeter.replace(/\s+/g, ' ')})`);
  const all = since(await plays(), start).map(x => x.url);
  const wb = await wetSince(start);
  const nvW = wb.filter(x => isNV(x.url)); const sfxW = wb.filter(x => !isNV(x.url));
  c.ok(`${voice}/${boss}: voice fx (graph): every reaction source has a wet send to a ConvolverNode; no effect or music source does`, nvW.length > 0 && nvW.every(x => x.wet === true) && sfxW.every(x => x.wet === false), JSON.stringify(wb));
  c.ok(`${voice}/${boss}: no old spoken battle line (attack/memory/defy/cast/hurt/ultimate voices) started in this battle`, !all.some(x => OLD_SPOKEN.test(x)), all.filter(x => OLD_SPOKEN.test(x)).join(', ') || 'none');
  c.ok(`${voice}/${boss}: the fixed hero uses the Ember voice and the title has no voice or identity chooser`, row.voiceChosen);
  rows.push(row);
  await waitReactionsDone();
  await leaveBattle();
}

// Variety: Grinwick at 60 WPM launches every few seconds; after each cast reaction has really finished (native 'ended'),
// later boss casts pass the 6 s cooldown and must not repeat the previous take.
await chooseVoice('ember');
await startPractice('miso', '60');
n0 = (await plays()).length;
for (let i = 0; i < 4; i++) {
  await stepUntil(async () => since(await plays(), n0).filter(x => nvOf(x.url)?.actor === 'clown' && nvOf(x.url).kind === 'cast').length > i, 9000, `clown cast ${i + 1}`);
  await waitReactionsDone();
}
const casts = since(await plays(), n0).filter(x => nvOf(x.url)?.actor === 'clown' && nvOf(x.url).kind === 'cast');
const takes = casts.map(x => nvOf(x.url).take);
const gaps = casts.slice(1).map((x, i) => (x.at - casts[i].at) / 1000);
c.ok('variety: consecutive clown cast reactions never repeat the same take', casts.length >= 2 && takes.every((t, i) => i === 0 || t !== takes[i - 1]), `takes ${takes.join(',')}`);
c.ok('cooldown: clown cast reactions are at least 6 s apart in page time', gaps.length > 0 && gaps.every(g => g >= 5.9), `gaps ${gaps.map(g => g.toFixed(2)).join(', ')} s`);
const clownAttacks = since(await plays(), n0).filter(x => x.url === '/audio/sfx/clown-attack.m4a').length;
c.ok('the attack effect still plays on every rival launch, even when the reaction is in cooldown', clownAttacks >= casts.length, `${clownAttacks} attack effects, ${casts.length} reactions`);

// Mute: no reaction starts while muted (effects may still start at master gain 0).
await p.locator('[data-action=settings]').click();
await p.waitForSelector('dialog[open][data-dialog=settings]');
await p.getByLabel('Mute everything').check();
await p.locator('[data-action=close-settings]').click();
if ((await readState(p)).dialog === 'pause') await p.locator('[data-action=resume]').click();
n0 = (await plays()).length;
await stepUntil(async () => since(await plays(), n0).some(x => x.url === '/audio/sfx/clown-attack.m4a'), 9000, 'launch while muted');
await stepUntil(async () => false, 1500, 'muted window');
const muted = since(await plays(), n0);
c.ok('voice fx (graph): while muted no ConvolverNode stays connected', (await openConvs()) === 0, `${await openConvs()} open`);
c.ok('mute: master gain 0 and no reaction starts while muted', (await audioSnapshot(p)).master === 0 && !muted.some(x => isNV(x.url)), muted.map(x => x.url).join(', '));
await p.locator('[data-action=settings]').click();
await p.getByLabel('Mute everything').uncheck();
await p.locator('[data-action=close-settings]').click();
if ((await readState(p)).dialog === 'pause') await p.locator('[data-action=resume]').click();

// Pause: a reaction playing at pause is stopped, and none starts while paused.
await waitReactionsDone();
n0 = (await plays()).length;
await stepUntil(async () => since(await plays(), n0).some(x => isNV(x.url)), 12000, 'reaction before pause');
await p.keyboard.press('Escape');
await p.waitForSelector('dialog[open][data-dialog=pause]');
await realWait(300);
const atPause = since(await plays(), n0).filter(x => isNV(x.url));
const stillOpen = atPause.filter(x => !x.endedWall && !x.stoppedWall);
n0 = (await plays()).length;
await sleep(3000); await realWait(300);
const whilePaused = since(await plays(), n0).filter(x => isNV(x.url));
c.ok('voice fx (graph): right after pause every ConvolverNode created so far has been disconnected (tails cleared, not left ringing)', (await p.evaluate(() => window.__v4.convs().length)) > 0 && (await openConvs()) === 0, JSON.stringify({ created: await p.evaluate(() => window.__v4.convs().length), open: await openConvs() }));
c.ok('pause: any reaction still playing is stopped, and no reaction starts while paused', atPause.length > 0 && stillOpen.length === 0 && whilePaused.length === 0, JSON.stringify({ atPause: atPause.map(x => ({ u: x.url, ended: !!x.endedWall, stopped: !!x.stoppedWall })), whilePaused: whilePaused.length }));
await p.locator('[data-action=resume]').click();

// Sound off: the context closes; after Sound on, reactions play again from a fresh context.
await p.locator('[data-action=sound]').click();
await realWait(200);
const off = await appAttrs(p);
n0 = (await plays()).length;
await stepUntil(async () => false, 4000, 'sound off window');
const whileOff = since(await plays(), n0);
c.ok('sound off: context closed and nothing starts while sound is off', off.sound === 'off' && (await audioSnapshot(p)).closed >= 1 && whileOff.length === 0, `${whileOff.length} starts`);
await p.locator('[data-action=sound]').click();
if ((await readState(p)).dialog === 'pause') await p.locator('[data-action=resume]').click();
n0 = (await plays()).length;
await stepUntil(async () => since(await plays(), n0).some(x => isNV(x.url)), 12000, 'reaction after sound on');
c.ok('sound on again: reactions play again', since(await plays(), n0).some(x => isNV(x.url)));

// Zero-damage arrival: my strong spell counters the rival's packet in mid-air; the counter cue plays and no hit or hurt follows.
await waitReactionsDone();
const ready = await stepUntil(async s => s.stage === 'choose' && (await foePackets()) === 0, 8000, 'clean choose');
let s = await readState(p);
const strong = [...(s.cards ?? [])].filter(x => x.effect === 'damage').sort((a, b) => b.dmg - a.dmg)[0];
let countered = false; let afterCounter = [];
if (ready && strong) {
  await p.keyboard.press(String(strong.slot)); await sleep(80);
  const text = (await readState(p)).inc?.text ?? '';
  for (const k of text.slice(0, -1)) { await p.keyboard.press(k); await sleep(40); }
  await stepUntil(async () => (await p.evaluate(() => [...document.querySelectorAll('[data-packet][data-from=b]')].some(e => Number(e.getAttribute('data-pos')) <= 0.8))), 9000, 'rival packet in flight');
  const sp1 = (await readState(p)).spirit;
  n0 = (await plays()).length;
  await p.keyboard.press(text.slice(-1));
  countered = await stepUntil(async () => since(await plays(), n0).some(x => x.url === '/audio/counter.m4a'), 3000, 'counter');
  await stepUntil(async () => false, 2500, 'after counter');
  afterCounter = since(await plays(), n0).map(x => x.url);
  c.ok('counter: a mid-air counter plays the counter cue; my Spirit is unchanged and no player-hit or player hurt reaction plays', countered && (await readState(p)).spirit === sp1 && !afterCounter.includes('/audio/sfx/player-hit.m4a') && !afterCounter.some(x => /player-(ember|ash)-hurt-/.test(x)), afterCounter.join(', '));
} else c.ok('counter scenario reached (strong card with a clear lane)', false, JSON.stringify({ ready, strong }));

// Defeat: lose with real typos; the Result screen plays my death reaction, then (after it really ended) the boss laugh.
await waitReactionsDone();
n0 = (await plays()).length;
for (let i = 0; i < 600; i++) {
  s = await readState(p);
  if (s.screen !== 'battle') break;
  if (s.dialog === 'hint') { await sleep(450); await p.locator('[data-action=hint-ok]').click(); continue; }
  if (s.stage === 'choose') await p.keyboard.press('1');
  else if (s.curse?.phase === 'active') await p.keyboard.press('x');
  else if (s.inc && (s.inc.wrong ?? '').length >= 7) for (let k = 0; k < 7; k++) await p.keyboard.press('Backspace');
  else await p.keyboard.press('#');
  await sleep(30);
}
await waitScreen(p, 'result', 8000).catch(() => undefined);
await until(p, n => window.__v4.plays.slice(n).some(x => /player-ember-death-\d\d/.test(x.url)), n0, 4000);
// The laugh that counts is the first boss laugh that starts AFTER the death take (a battle-time laugh on a typo is earlier).
await until(p, n => { const pl = window.__v4.plays.slice(n); const d = pl.find(x => /player-ember-death-\d\d/.test(x.url)); return !!d && pl.some(x => /clown-laugh-\d\d/.test(x.url) && x.wall >= d.wall); }, n0, 10000);
const chain = since(await plays(), n0).filter(x => isNV(x.url));
const death = chain.find(x => /player-ember-death-\d\d/.test(x.url));
const laugh = death ? chain.find(x => /clown-laugh-\d\d/.test(x.url) && x.wall >= death.wall) : undefined;
console.log(`INFO  result chain: ${JSON.stringify(chain.map(x => ({ u: x.url, wall: x.wall, ended: x.endedWall, stopped: x.stoppedWall, dur: x.dur })))}`);
c.ok('result: my death reaction plays, then the boss laugh starts only after it really ended', !!death && !!laugh && !!death.endedWall && laugh.wall >= death.endedWall - 20, JSON.stringify({ death: death && { u: death.url, ended: death.endedWall }, laugh: laugh && { u: laugh.url, wall: laugh.wall } }));

// Finale (Replay the death): music held at 35 % of its level while it runs; skip restores it and stops the finale's cues.
const musicLevel = (await audioSnapshot(p)).music;
await p.locator('[data-action=replay-death]').click();
await waitScreen(p, 'finale', 5000).catch(() => undefined);
await until(p, () => !!document.querySelector('[data-screen-name=finale]'), null, 3000);
await realWait(400);
const inFinale = (await audioSnapshot(p)).music;
c.ok('finale: the music bus is held at 35 % of its configured level (cinematic duck), and the music keeps playing', Math.abs(inFinale - musicLevel * 0.35) < 0.002 && !!(await appAttrs(p)).music, JSON.stringify({ before: musicLevel, during: inFinale }));
n0 = (await plays()).length;
await stepUntil(async () => false, 1500, 'finale cues');
const cuesBefore = since(await plays(), n0).filter(x => x.url.startsWith('/audio/sfx/') || /\/audio\/[a-z-]+\.m4a$/.test(x.url));
await p.locator('[data-action=finale-skip]').click();
await realWait(300);
const afterSkip = (await audioSnapshot(p)).music;
const openCues = (await plays()).slice(n0).filter(x => (x.url.startsWith('/audio/sfx/') || /^\/audio\/(cast|hit|counter|curse|ultimate|victory|defeat|celebration)\.m4a$/.test(x.url)) && !x.endedWall && !x.stoppedWall);
c.ok('finale skip: the music returns to its configured level and no finale effect keeps playing (cancelCues)', Math.abs(afterSkip - musicLevel) < 0.002 && openCues.length === 0, JSON.stringify({ afterSkip, cuesDuring: cuesBefore.length, open: openCues.map(x => x.url) }));

// ---------------------------------------------------------------- end
for (const x of unitOnly) note(`UNIT-ONLY (not a browser claim): ${x}`);
c.ok('no external requests', h.external.length === 0, h.external.join(','));
c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
const failed = c.save({ manifestCount: manifest.length, decode: dec, rows, log, unitOnly, plays: (await plays()).map(x => ({ url: x.url, at: Math.round(x.at), dur: x.dur, ended: !!x.endedWall, stopped: !!x.stoppedWall })) });
await h.close();
process.exit(failed ? 1 : 0);
