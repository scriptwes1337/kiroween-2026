// Privacy QA (real Chrome, real clicks and keys, network capture only observes). Sections:
// M migration of an old stored identity, A solo network capture, B persistence, D duel wire privacy (needs /ws),
// E DOM-safe errors, C DOM safety of an old stored markup identity.
// v7 batch 4: there is one fixed hero and no editor. The markers are seeded the way an older (customizing) version
// stored them; they must be discarded on load and never shown, stored again or sent. Editor-only checks that no longer
// have a subject are listed in RETIRED below with their replacement coverage.
// MS_BASE=http://127.0.0.1:4182 node qa/privacy.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, Checks, shot, sleep, until, BASE, ROOT } from './lib/chrome.mjs';
import { playBattle } from './lib/bot.mjs';
import { screenOf, playGameToMap, openFirstNode, waitScreen } from './lib/journey.mjs';
import { HERO, oldProfile, seedProfile, customizationControls } from './lib/v7.mjs';

const RAW = join(ROOT, '..', 'evidence', 'midnight-shelter-rebuild', 'raw');
mkdirSync(RAW, { recursive: true });
const KEY = 'midnightShelterKiro.profile.v1';
const M_NAME = 'PRIVMARK_NAME_7q';
const M_PRON = 'PRIVMARK_PRONOUN_7q';
const M_BIO = 'PRIVMARK_BIO_7q lamp-keeper of nowhere';
const MARKERS = [M_NAME, M_PRON, 'PRIVMARK_BIO_7q', 'lamp-keeper', 'PRIVMARK'];
const PAYLOAD = '<img src=x onerror="window.__pwned=1"><b>x</b>';
const baseOrigin = new URL(BASE).origin;
const baseWs = baseOrigin.replace(/^http/, 'ws');

// ---- bounded-run harness (same block in layout, keyboard-focus, privacy and feedback) -------------------------------
// Global wall-clock limit (env QA_MAX_MS, default 150000 ms). On timeout, SIGINT, SIGTERM, an uncaught exception or an
// unhandled rejection the partial result is saved as a FAILURE, every browser this script opened is closed (only those),
// and the process exits (124/130/143/1). Pages get a 10 s default action timeout so a failed locator cannot hang.
const QA_MAX_MS = Number(process.env.QA_MAX_MS ?? 150000);
const c = new Checks('privacy', QA_MAX_MS + 30000);
const QA_OPEN = new Set();
let qaEnding = false;
const qaCancelled = () => qaEnding;
async function track(opts) {
  const h = await launch(opts);
  QA_OPEN.add(h);
  const rawClose = h.close;
  h.close = async () => { QA_OPEN.delete(h); await Promise.race([rawClose(), new Promise(r => setTimeout(r, 8000))]).catch(() => undefined); };
  h.ctx.setDefaultTimeout(10000); h.ctx.setDefaultNavigationTimeout(15000);
  return h;
}
const qaCloseAll = () => Promise.all([...QA_OPEN].map(x => x.close()));
async function qaAbort(label, detail, code) {
  if (qaEnding) return;
  qaEnding = true;
  try { c.ok(label, false, detail); c.save({ aborted: detail }); } catch { /* saving is best effort */ }
  await qaCloseAll();
  process.exit(code);
}
async function qaFinish(extra = {}) {
  if (qaEnding) return;
  qaEnding = true;
  clearTimeout(qaWatchdog);
  const failed = c.save(extra);
  await qaCloseAll();
  process.exit(failed ? 1 : 0);
}
const qaWatchdog = setTimeout(() => qaAbort(`finished within ${QA_MAX_MS / 1000} s wall clock`, 'timeout', 124), QA_MAX_MS);
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.once(sig, () => qaAbort('run was not interrupted', sig, code));
process.on('unhandledRejection', e => qaAbort('no unhandled promise rejection', String(e?.stack ?? e).slice(0, 400), 1));
process.on('uncaughtException', e => qaAbort('no uncaught exception', String(e?.stack ?? e).slice(0, 400), 1));
// ---------------------------------------------------------------------------------------------------------------------
const t00 = Date.now();
const h = await track();
const p = h.page;

// ---------------------------------------------------------------- observation only
const reqs = []; // { who, phase, url, method, post, headers, rtype }
const socks = []; // { who, phase, url, sent[], received[] }
const cdpUrls = [];
let phase = 'load';
async function watch(ctx, page, who) {
  ctx.on('request', r => reqs.push({ who, phase, url: r.url(), method: r.method(), post: r.postData() ?? '', headers: r.headers(), rtype: r.resourceType() }));
  page.on('websocket', ws => { const rec = { who, phase, url: ws.url(), sent: [], received: [] }; socks.push(rec); ws.on('framesent', f => rec.sent.push(String(f.payload))); ws.on('framereceived', f => rec.received.push(String(f.payload))); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', e => cdpUrls.push({ who, phase, url: e.request.url, method: e.request.method, type: e.type, post: e.request.postData ?? '', headers: e.request.headers }));
}
await watch(h.ctx, p, 'A');

const typedTexts = new Set(); // every cast/card text the player was shown and typed
const harvest = s => { if (s?.inc?.text) typedTexts.add(s.inc.text); for (const k of s?.cards ?? []) if (k.text) typedTexts.add(k.text); };
const storageDump = pg => pg.evaluate(async k => {
  const idb = indexedDB.databases ? (await indexedDB.databases()).map(d => d.name) : [];
  const caches_ = typeof caches !== 'undefined' ? await caches.keys() : [];
  const regs = navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).map(r => r.scope) : [];
  const ls = Object.fromEntries(Object.keys(localStorage).map(x => [x, localStorage.getItem(x)]));
  const ss = Object.fromEntries(Object.keys(sessionStorage).map(x => [x, sessionStorage.getItem(x)]));
  return { ls, ss, cookie: document.cookie, idb, caches: caches_, regs, profile: (() => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } })() };
}, KEY);
const sortedKeys = o => JSON.stringify(Object.keys(o ?? {}).sort());
// Ten look enums (eight appearance + avatarMode, portrait), validated by src/shared/protocol.ts parseLook.
const LOOKKEYS = ['avatarMode', 'build', 'gear', 'hairColor', 'hairStyle', 'height', 'portrait', 'robe', 'skin', 'staff'];
/** A stored identity as an older version wrote it, with the given name, pronouns and bio. */
const markedProfile = (name, pronouns, bio, progress = {}) => { const o = oldProfile(progress); o.wizard = { ...o.wizard, name, pronouns, bio }; return o; };
const isFixedHero = w => w?.name === HERO.name && w.pronouns === '' && w.bio === '' && w.avatarMode === 'painted' && w.portrait === 'ember' && w.voice === 'ember';

// Editor-only assertions of the v3-v6 suite. Their subject (the name, pronouns and bio fields) was removed in v7; each
// is replaced by the coverage named here, not dropped silently. The old failing run is kept as
// evidence/midnight-shelter-rebuild/v7/raw/b4/qa/privacy-run0-editor-FAILED.json.
const RETIRED = [
  { old: 'B: profile key holds the typed wizard name, pronouns and bio markers', now: 'M/B: markers seeded in old storage are discarded on load; the saved wizard is the fixed hero (this suite, v7-flow B)' },
  { old: 'B: after a reload the saved profile is restored in the wizard editor', now: 'B: after a reload the profile is still the fixed hero with no marker; no identity control exists (this suite, v7-flow B)' },
  { old: 'C: the name input stops at 20 characters (field and saved profile)', now: 'no input exists; tests/server-protocol.test.ts NAME_MAX/cleanName bound the wire name, storage.ts cleanText/validateProfile replace any stored identity' },
  { old: 'C: markup typed into the wizard fields stays inside the fields', now: 'C: markup seeded as an old stored name/pronouns/bio is never rendered or injected (title, duel menu, HUD, battle)' },
  { old: 'C: duel menu and HUD show the typed markup name as literal text', now: 'C: duel menu and HUD show the fixed hero name; the stored markup never reaches the DOM' },
  { old: 'D: create/join frames carry the typed player names', now: 'D: create/join frames carry only the seat names East/West Wayfarer and the fixed look (also v7-duel)' },
];

let duelDeferred = null;
const bodyText = pg => pg.evaluate(() => document.body.innerText);
const domMarkerHits = pg => pg.evaluate(() => /PRIVMARK|lamp-keeper/.test(document.documentElement.outerHTML));

try {
  // ============================================================ M. migration of an old stored identity
  phase = 'solo';
  await seedProfile(p, markedProfile(M_NAME, M_PRON, M_BIO));
  await p.waitForSelector('[data-action=begin]');
  await sleep(300);
  const m0 = await storageDump(p);
  c.ok('M: an old stored name, pronouns and bio are discarded on load; the saved wizard is the fixed hero', isFixedHero(m0.profile?.wizard) && !/PRIVMARK|lamp-keeper/.test(JSON.stringify(m0.ls)), JSON.stringify(m0.profile?.wizard));
  c.ok('M: no marker anywhere in the title DOM; no customization control', !(await domMarkerHits(p)) && (await customizationControls(p)).length === 0, (await customizationControls(p)).join(',') || 'none');
  await shot(p, 'privacy-1-title');

  // ============================================================ A. solo journey
  await playGameToMap(p);
  c.ok('A: opening, story intro and training entry reached the map with real clicks and keys', (await screenOf(p)) === 'map');
  await openFirstNode(p);
  await waitScreen(p, 'cinematic');
  c.ok('A: no marker in the DOM during the journey', !(await domMarkerHits(p)));
  await p.goto(BASE);
  await p.waitForSelector('[data-action=practice]');
  await p.locator('[data-action=practice]').click();
  await p.locator('[data-action=start-practice]').click();
  await waitScreen(p, 'battle');
  await p.waitForSelector('[data-card]');
  const hudText = await p.locator('[data-region=hud]').innerText();
  c.ok('A: the battle HUD names the fixed hero and no marker', hudText.includes(HERO.name) && !/PRIVMARK/.test(hudText), hudText.slice(0, 80).replace(/\s+/g, ' '));
  await shot(p, 'privacy-3-practice');
  const bat = await playBattle(p, { wpm: 90, err: 0.02, seed: 3, maxMs: 20000, onTick: harvest });
  harvest(bat.state);
  await shot(p, 'privacy-4-practice-after');
  c.ok('A: practice battle played with real typing', bat.keys > 20 && typedTexts.size > 0, `${bat.keys} keys, ended ${bat.ended}, ${typedTexts.size} distinct card/cast texts`);
  if ((await screenOf(p)) === 'battle') {
    if (await p.locator('[data-action=hint-ok]').count()) await p.locator('[data-action=hint-ok]').click({ timeout: 2000 }).catch(() => undefined);
    await p.keyboard.press('Escape');
    if (await p.locator('[data-action=leave]').waitFor({ timeout: 3000 }).then(() => true, () => false)) {
      await p.locator('[data-action=leave]').click();
      await p.locator('[data-action=leave-confirm]').click();
    }
  }
  await p.goto(BASE);
  await p.waitForSelector('[data-action=settings]');
  await p.locator('[data-action=settings]').click();
  await p.waitForSelector('dialog[open]');
  await shot(p, 'privacy-5-settings');
  await p.locator('[data-action=close-settings]').click();
  await p.locator('[data-action=credits]').click(); await p.waitForSelector('[data-action=credits-back]');
  await shot(p, 'privacy-6-credits');
  await p.locator('[data-action=credits-back]').click();
  await p.locator('[data-action=gallery]').click(); await p.waitForSelector('[data-action=gallery-back]');
  await sleep(300);
  await shot(p, 'privacy-7-gallery');
  await p.locator('[data-action=gallery-back]').click();
  await p.waitForSelector('[data-action=begin], [data-action=continue], [data-action=practice]');
  await sleep(500);
  const soloEnd = reqs.length;

  // ---- assertions on the solo capture
  const soloReqs = reqs.filter(r => r.phase === 'solo');
  const soloCdp = cdpUrls.filter(r => r.phase === 'solo');
  const all = [...soloReqs.map(r => ({ url: r.url, method: r.method, post: r.post, headers: r.headers })), ...soloCdp.map(r => ({ url: r.url, method: r.method, post: r.post, headers: r.headers }))];
  const origins = new Set(all.filter(r => /^https?:/.test(r.url)).map(r => new URL(r.url).origin));
  const nonHttp = new Set(all.filter(r => !/^https?:/.test(r.url)).map(r => r.url.split(':')[0]));
  c.ok('A: every HTTP(S) request goes to the app origin only', [...origins].every(o => o === baseOrigin), `origins: ${[...origins].join(', ')}; ${all.length} requests (Playwright ${soloReqs.length}, CDP ${soloCdp.length}); other schemes: ${[...nonHttp].join(',') || 'none'}`);
  const cat = u => { const x = new URL(u).pathname; if (x === '/' || x.endsWith('.html')) return 'document'; for (const [pre, n] of [['/assets/', 'assets'], ['/audio/', 'audio'], ['/video/', 'video'], ['/v4/', 'v4-media'], ['/v5/', 'v5-media'], ['/v7/', 'v7-media'], ['/fonts/', 'fonts'], ['/src/', 'vite-src'], ['/@vite/', 'vite-client'], ['/@react-refresh', 'vite-client'], ['/@id/', 'vite-client'], ['/@fs/', 'vite-fs'], ['/node_modules/', 'vite-deps']]) if (x.startsWith(pre)) return n; if (/\.(png|jpe?g|svg|webp|ico|webmanifest|json)$/.test(x)) return 'static-file'; return 'OTHER ' + x; };
  const cats = {};
  for (const r of all.filter(r => /^https?:/.test(r.url))) { const k = cat(r.url); cats[k] = (cats[k] ?? 0) + 1; }
  console.log('request categories:', JSON.stringify(cats));
  c.ok('A: request path categories are only static app assets and media (+vite dev modules)', Object.keys(cats).every(k => !k.startsWith('OTHER')), JSON.stringify(cats));
  const methods = {};
  for (const r of all) methods[r.method] = (methods[r.method] ?? 0) + 1;
  c.ok('A: every request is GET (no POST/PUT/beacon)', Object.keys(methods).every(m => m === 'GET'), JSON.stringify(methods));
  c.ok('A: no request carries a body', all.every(r => !r.post), all.filter(r => r.post).map(r => r.url).join(',') || `${all.length} checked`);
  const types = {};
  for (const r of soloCdp) types[r.type] = (types[r.type] ?? 0) + 1;
  c.ok('A: no Ping/beacon, Fetch-to-elsewhere or Preflight request types', !('Ping' in types) && !('Preflight' in types) && !('CSPViolationReport' in types), JSON.stringify(types));
  c.ok('A: no service worker registered or used', (await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)) === 0 && h.ctx.serviceWorkers().length === 0);
  const typedWords = [...typedTexts].flatMap(t => t.split(/\s+/)).map(w => w.replace(/[^\p{L}\p{N}'-]/gu, '')).filter(w => w.length >= 4);
  const hay = all.map(r => decodeURIComponent(r.url) + '\n' + r.post + '\n' + JSON.stringify(r.headers)).join('\n');
  const leakedMark = MARKERS.filter(m => hay.includes(m));
  c.ok('A: no request URL, body or header contains the old stored markers (name, pronouns, bio)', leakedMark.length === 0, leakedMark.length ? `LEAK ${leakedMark.join(',')}` : `${all.length} requests scanned`);
  const hayL = hay.toLowerCase();
  const hitTexts = [...typedTexts].filter(t => hayL.includes(t.toLowerCase()));
  c.ok('A: no request contains any typed battle sentence', hitTexts.length === 0, hitTexts.length ? `LEAK ${hitTexts.join(' | ')}` : `${typedTexts.size} texts checked`);
  const soloSocks = socks.filter(s => s.phase === 'solo');
  const gameSocks = soloSocks.filter(s => new URL(s.url).pathname === '/ws');
  const hmr = soloSocks.filter(s => new URL(s.url).pathname !== '/ws');
  const odd = hmr.filter(s => new URL(s.url).origin.replace(/^http/, 'ws') !== baseWs || !/token=/.test(s.url));
  c.ok('A: solo play opens no game WebSocket (/ws)', gameSocks.length === 0, `game sockets ${gameSocks.length}; other sockets: ${hmr.map(s => s.url.replace(/token=[^&]+/, 'token=…')).join(', ') || 'none'}`);
  c.ok('A: any other socket is only the same-origin Vite HMR channel and carries no marker or typed text', odd.length === 0 && hmr.every(s => !s.sent.concat(s.received).join('\n').match(/PRIVMARK/)), hmr.length ? `${hmr.length} Vite HMR socket(s) (dev server tooling, not in production)` : 'no sockets at all');

  // ============================================================ B. persistence
  const st = await storageDump(p);
  const prof = st.profile;
  const ctxCookies = await h.ctx.cookies();
  c.ok('B: after play the saved wizard is still the fixed hero; no old marker was saved again', isFixedHero(prof?.wizard) && !/PRIVMARK|lamp-keeper/.test(JSON.stringify(st.ls)), JSON.stringify(prof?.wizard).slice(0, 200));
  c.ok('B: documented shape: top keys v,wizard,settings,progress', sortedKeys(prof) === JSON.stringify(['progress', 'settings', 'v', 'wizard']));
  c.ok('B: wizard keys = name, pronouns, bio, voice + 10 look enums (compatible shape; values fixed)', sortedKeys(prof.wizard) === JSON.stringify([...LOOKKEYS, 'name', 'pronouns', 'bio', 'voice'].sort()), sortedKeys(prof.wizard));
  c.ok('B: settings kept from the old save', sortedKeys(prof.settings) === JSON.stringify(['effects', 'master', 'music', 'muted', 'reducedMotion', 'sound', 'typoAssist', 'voice'].sort()) && prof.settings.master === 61 && prof.settings.typoAssist === true, JSON.stringify(prof.settings));
  c.ok('B: progress keys', sortedKeys(prof.progress) === JSON.stringify(['completed', 'seenHints', 'seenScenes', 'trainingDone', 'wizardSaved']), sortedKeys(prof.progress));
  c.ok('B: localStorage has exactly the one profile key; nothing in sessionStorage, cookies, IndexedDB, CacheStorage or service workers',
    sortedKeys(st.ls) === JSON.stringify([KEY]) && Object.keys(st.ss).length === 0 && st.cookie === '' && ctxCookies.length === 0 && st.idb.length === 0 && st.caches.length === 0 && st.regs.length === 0,
    JSON.stringify({ ls: Object.keys(st.ls), ss: Object.keys(st.ss), cookies: ctxCookies.length, idb: st.idb, caches: st.caches, sw: st.regs }));
  // vocabulary the profile structure itself legitimately contains (keys, enum values, scene/hint ids, the hero name)
  const vocab = new Set();
  const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { vocab.add(k.toLowerCase()); walk(v); } else if (typeof o === 'string') o.toLowerCase().split(/[^a-z0-9]+/).forEach(w => vocab.add(w)); };
  walk(prof);
  const allStored = JSON.stringify([st.ls, st.ss, st.cookie, st.idb, st.caches]).toLowerCase();
  const sentenceHits = [...typedTexts].filter(t => allStored.includes(t.toLowerCase()));
  const wordSet = [...new Set(typedWords.map(w => w.toLowerCase()))];
  const wordHits = wordSet.filter(w => allStored.includes(w) && !vocab.has(w));
  const wordBenign = wordSet.filter(w => allStored.includes(w) && vocab.has(w));
  c.ok('B: no typed battle sentence or typed word (>= 4 chars) is stored anywhere', sentenceHits.length === 0 && wordHits.length === 0, sentenceHits.length || wordHits.length ? `LEAK sentences=${sentenceHits.join(' | ')} words=${wordHits.join(',')}` : `${typedTexts.size} texts, ${wordSet.length} distinct words checked; words equal to profile vocabulary (not typed text): ${wordBenign.join(',') || 'none'}`);
  await p.reload();
  await p.waitForSelector('[data-action=duel]');
  const rl = await storageDump(p);
  c.ok('B: after a reload the profile is still the fixed hero, no marker in storage or DOM, no identity control', isFixedHero(rl.profile?.wizard) && !/PRIVMARK/.test(JSON.stringify(rl.ls)) && !(await domMarkerHits(p)) && (await customizationControls(p)).length === 0, JSON.stringify(rl.profile?.wizard).slice(0, 120));

  // ============================================================ D/E. duel
  phase = 'duel';
  const ctx2 = await h.browser.newContext({ viewport: { width: 1280, height: 720 } });
  ctx2.setDefaultTimeout(10000);
  const p2 = await ctx2.newPage();
  await watch(ctx2, p2, 'B');
  const D_NAME = 'PRIVMARK_NAME_B7q', D_PRON = 'PRIVMARK_PRONOUN_B7q', D_BIO = 'PRIVMARK_BIO_B7q';
  await seedProfile(p2, markedProfile(D_NAME, D_PRON, D_BIO, { trainingDone: true, seenScenes: ['opening'] }));
  await p2.waitForSelector('[data-action=duel]');
  const dscreen = pg => pg.evaluate(() => document.querySelector('[data-duel-screen]')?.getAttribute('data-duel-screen') ?? null);
  const dwait = (pg, s, ms = 15000) => until(pg, x => document.querySelector('[data-duel-screen]')?.getAttribute('data-duel-screen') === x, s, ms);
  await p.locator('[data-action=duel]').click();
  await p.waitForSelector('[data-duel-screen=menu]');
  await p.locator('[data-action=duel-create]').click();
  const reach = await dwait(p, 'lobby', 6000);
  const errNow = await p.locator('[data-duel-error]').innerText().catch(() => '');
  if (!reach) {
    duelDeferred = `DEFERRED (not a pass): duel WebSocket not reachable on ${BASE}; rerun on production 4182`;
    c.ok(duelDeferred, false, `create did not reach a lobby within 6 s; screen=${await dscreen(p)}, visible error="${errNow}", sockets seen: ${socks.filter(s => s.phase === 'duel').map(s => s.url).join(',') || 'none'}`);
    await shot(p, 'privacy-9-duel-unreachable');
    const dom = await p.evaluate(() => { const e = document.querySelector('[data-duel-error]'); return { text: e?.textContent ?? '', html: e?.innerHTML ?? '', kids: e?.children.length ?? 0 }; });
    c.ok('E: connection-failure message renders as plain text with no stack trace or internal path', dom.text.length > 0 && dom.kids === 0 && !/<|&lt;/.test(dom.html) && !/\bat \S+\(|\.(ts|tsx|mjs|js):\d+|node_modules|\/Users\/|Error:|ECONN|undefined|\[object/.test(dom.text), `text="${dom.text}"`);
  } else {
    const code = (await p.locator('[data-room-code]').innerText()).trim();
    // E: wrong code from the second client
    await p2.locator('[data-action=duel]').click();
    await p2.waitForSelector('[data-duel-screen=menu]');
    const wrong = code.length ? (code[0] === 'Z' ? 'Y' : 'Z').repeat(code.length) : 'ZZZZZZ';
    await p2.locator('[data-duel-code-input]').fill(wrong);
    await p2.locator('[data-action=duel-join]').click();
    await until(p2, () => { const t = document.querySelector('[data-duel-error]')?.textContent ?? ''; return /\S/.test(t) && !/^Connecting/.test(t.trim()); }, null, 8000);
    const dom = await p2.evaluate(() => { const e = document.querySelector('[data-duel-error]'); return { text: e?.textContent ?? '', html: e?.innerHTML ?? '', kids: e?.children.length ?? 0 }; });
    c.ok('E: wrong room code shows a plain-text message, no HTML, stack trace or internal path', /No room has that code/.test(dom.text) && dom.kids === 0 && !/<|&lt;/.test(dom.html) && !/\bat \S+\(|\.(ts|tsx|mjs|js):\d+|node_modules|\/Users\/|Error:|undefined|\[object/.test(dom.text), `text="${dom.text}"`);
    await shot(p2, 'privacy-10-wrong-code');
    await p2.locator('[data-duel-code-input]').fill(code);
    await p2.locator('[data-action=duel-join]').click();
    await dwait(p2, 'lobby');
    await until(p, () => document.querySelectorAll('[data-player]').length === 2, null, 5000);
    await p2.locator('[data-action=duel-ready]').click();
    await p.locator('[data-action=duel-ready]').click();
    await dwait(p, 'battle', 20000); await dwait(p2, 'battle', 20000);
    await shot(p, 'privacy-11-duel-battle');
    const duelTyped = new Set();
    for (const pg of [p, p2]) {
      await pg.waitForSelector('[data-card]', { timeout: 10000 });
      const texts = await pg.evaluate(() => [...document.querySelectorAll('[data-card]')].map(b => b.getAttribute('data-text')));
      texts.forEach(t => t && duelTyped.add(t));
      await pg.keyboard.press('1');
      await until(pg, () => document.querySelector('p[data-text]'), null, 5000);
      const inc = await pg.evaluate(() => document.querySelector('p[data-text]')?.getAttribute('data-text') ?? '');
      if (inc) { duelTyped.add(inc); for (const ch of inc.slice(0, 6)) { await pg.keyboard.press(ch); await sleep(40); } }
    }
    await sleep(500);
    const duelDomHits = [await domMarkerHits(p), await domMarkerHits(p2)];
    c.ok('D: no stored marker appears in either duel screen', duelDomHits.every(x => !x), JSON.stringify(duelDomHits));
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog[data-dialog=duel-leave][open]', { timeout: 1500 }).catch(() => undefined);
    if (!(await p.locator('dialog[data-dialog=duel-leave][open]').count())) await p.locator('[data-action=duel-leave]').click();
    await p.locator('[data-action=duel-leave-confirm]').click();
    await sleep(800);
    // ---- frame assertions
    const ds = socks.filter(s => s.phase === 'duel' && new URL(s.url).pathname === '/ws');
    c.ok('D: both clients opened a same-origin ws(s)://host/ws socket', ds.length >= 2 && ds.every(s => s.url === `${baseWs}/ws`) && new Set(ds.map(s => s.who)).size === 2, ds.map(s => `${s.who}:${s.url}`).join(' '));
    const sent = ds.flatMap(s => s.sent.map(f => ({ who: s.who, raw: f, m: JSON.parse(f) })));
    const recv = ds.flatMap(s => s.received.map(f => ({ who: s.who, raw: f })));
    const lobby = sent.filter(x => x.m.t === 'create' || x.m.t === 'join');
    const NAMES = { A: 'East Wayfarer', B: 'West Wayfarer' };
    c.ok('D: create/join frames carry only t, (code), the seat name and the 10 whitelisted look enums of the fixed hero', lobby.length >= 3 && lobby.every(x => sortedKeys(x.m) === JSON.stringify(x.m.t === 'join' ? ['code', 'look', 'name', 't'] : ['look', 'name', 't']) && sortedKeys(x.m.look) === JSON.stringify(LOOKKEYS) && Object.values(x.m.look).every(v => typeof v === 'string' && /^[a-z]+$/i.test(v)) && x.m.look.portrait === 'ember' && x.m.look.avatarMode === 'painted' && x.m.name === NAMES[x.who]), lobby.map(x => `${x.who}:${x.raw.slice(0, 140)}`).join(' || '));
    const secret = /pronoun|"bio"|voice|progress|settings|PRIVMARK|lamp-keeper/i;
    const leakS = sent.filter(x => secret.test(x.raw)), leakR = recv.filter(x => secret.test(x.raw));
    c.ok('D: no outgoing frame contains a stored marker, pronouns, bio, voice, progress or settings', leakS.length === 0, leakS.length ? `LEAK ${leakS[0].raw.slice(0, 200)}` : `${sent.length} outgoing frames`);
    c.ok('D: no received frame contains a stored marker, pronouns, bio, voice, progress or settings', leakR.length === 0, leakR.length ? `LEAK ${leakR[0].raw.slice(0, 200)}` : `${recv.length} received frames`);
    const kinds = {}; for (const x of sent) kinds[x.m.t] = (kinds[x.m.t] ?? 0) + 1;
    const intents = sent.filter(x => x.m.t === 'intent');
    c.ok('D: after ready, outgoing frames are only create/join/ready/intent/leave; intents carry only seq, kind, key/n', Object.keys(kinds).every(k => ['create', 'join', 'ready', 'intent', 'leave'].includes(k)) && intents.length > 0 && intents.every(x => Object.keys(x.m).every(k => ['t', 'seq', 'kind', 'key', 'n'].includes(k))), JSON.stringify(kinds));
    const dreqs = reqs.filter(r => r.phase === 'duel'), dcdp = cdpUrls.filter(r => r.phase === 'duel');
    c.ok('D: duel phase made no cross-origin HTTP request, and no request body or marker', [...dreqs, ...dcdp].every(r => { try { return new URL(r.url).origin === baseOrigin && r.method === 'GET' && !r.post && !/PRIVMARK/.test(decodeURIComponent(r.url) + JSON.stringify(r.headers)); } catch { return false; } }), `${dreqs.length + dcdp.length} requests`);
    const keyIntents = intents.filter(x => x.m.kind === 'key').length;
    for (const [who, pg] of [['A', p], ['B', p2]]) {
      const d = await storageDump(pg);
      const blob = JSON.stringify([d.ls, d.ss, d.cookie, d.idb, d.caches]).toLowerCase();
      const hits = [...duelTyped].filter(t => blob.includes(t.toLowerCase()) || blob.includes(t.toLowerCase().slice(0, 6)));
      c.ok(`D: after leaving, ${who}'s storage has no typed duel text and no marker (${keyIntents} key intents were sent, none stored)`, hits.length === 0 && !/privmark/.test(blob) && Object.keys(d.ss).length === 0 && sortedKeys(d.ls) === JSON.stringify([KEY]), hits.length ? `LEAK ${hits.join(' | ')}` : `${duelTyped.size} card/cast texts checked`);
    }
  }
  await ctx2.close();
  writeFileSync(join(RAW, 'qa-privacy-capture.txt'), JSON.stringify({ at: new Date().toISOString(), base: BASE, soloRequests: soloEnd, requests: reqs.map(r => ({ who: r.who, phase: r.phase, method: r.method, url: r.url.replace(/token=[^&]+/, 'token=…'), rtype: r.rtype, bodyLen: r.post.length })), sockets: socks.map(s => ({ who: s.who, phase: s.phase, url: s.url.replace(/token=[^&]+/, 'token=…'), sent: s.sent.length, received: s.received.length })) }, null, 1));

  // ============================================================ C. DOM safety of an old stored markup identity
  phase = 'dom';
  await seedProfile(p, markedProfile('<b>x</b><img src=x>', '<img src=x onerror=1>', PAYLOAD, { trainingDone: true, seenScenes: ['opening'] }));
  await p.waitForSelector('[data-action=duel]');
  const inj = pg => pg.evaluate(() => ({ pwned: window.__pwned, imgs: document.querySelectorAll('img[src="x"], [onerror]').length, bold: [...document.querySelectorAll('b')].filter(b => b.textContent === 'x').length, literal: document.body.innerText.includes('<b>x</b>') }));
  const t0 = await inj(p);
  const sv = await storageDump(p);
  c.ok('C: a stored markup name/pronouns/bio is discarded on load (fixed hero saved)', isFixedHero(sv.profile?.wizard) && !/<img|<b>/.test(JSON.stringify(sv.ls)), JSON.stringify(sv.profile?.wizard).slice(0, 120));
  c.ok('C: the title injects nothing and shows no stored markup', t0.pwned === undefined && t0.imgs === 0 && t0.bold === 0 && !t0.literal, JSON.stringify(t0));
  await p.locator('[data-action=duel]').click();
  await p.waitForSelector('[data-duel-name]');
  const duelName = await p.locator('[data-duel-name]').innerText();
  const t1 = await inj(p);
  c.ok('C: the duel menu shows the fixed hero name, not the stored markup; nothing injected', duelName === HERO.name && t1.pwned === undefined && t1.imgs === 0 && !t1.literal, `${duelName} ${JSON.stringify(t1)}`);
  await p.goto(BASE);
  await p.waitForSelector('[data-action=practice]');
  await p.locator('[data-action=practice]').click();
  await p.locator('[data-action=start-practice]').click();
  await p.waitForSelector('[data-region=hud]');
  const hud = await p.evaluate(() => ({ text: document.querySelector('[data-region=hud]').innerText, pwned: window.__pwned, imgs: document.querySelectorAll('img[src="x"], [onerror]').length }));
  c.ok('C: the battle HUD shows the fixed hero name; no stored markup, nothing injected', hud.text.includes(HERO.name) && !hud.text.includes('<b>') && hud.pwned === undefined && hud.imgs === 0, JSON.stringify({ t: hud.text.slice(0, 60), pwned: hud.pwned, imgs: hud.imgs }));
  await shot(p, 'privacy-13-markup-hud');
  const r2 = await playBattle(p, { wpm: 120, err: 0.02, seed: 9, maxMs: 8000 });
  const endScreen = await screenOf(p);
  const res = await inj(p);
  c.ok(`C: after more play (${endScreen}, ${r2.ended}) nothing was injected and no stored markup shown`, res.pwned === undefined && res.imgs === 0 && !res.literal, JSON.stringify(res));
  const bt = await bodyText(p);
  c.ok('C: no stack trace or internal path anywhere in the visible DOM', !/\bat \S+\(|\.(ts|tsx|mjs):\d+|node_modules|\/Users\//.test(bt));
  c.ok('C: window.__pwned is still undefined at the end', (await p.evaluate(() => window.__pwned)) === undefined);
  c.ok('no external requests (harness list)', h.external.length === 0, h.external.join(','));
  const realErrors = h.errors.filter(e => !(duelDeferred && /WebSocket connection to '.*\/ws' failed/.test(e)));
  c.ok('no page errors' + (duelDeferred ? ' (the /ws handshake failure is the DEFERRED duel item above, excluded here)' : ''), realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
} catch (e) {
  c.ok('the privacy run completed without an exception', false, String(e?.stack ?? e).slice(0, 500));
  await shot(p, 'privacy-99-exception').catch(() => undefined);
}
const wall = ((Date.now() - t00) / 1000).toFixed(1);
console.log(`wall time ${wall} s`);
if (duelDeferred) console.log(`\n*** ${duelDeferred} ***\n*** Section D (duel frames, intents, post-leave storage) did NOT run. ***`);
await qaFinish({ deferred: duelDeferred, wallSeconds: Number(wall), retired: RETIRED });
