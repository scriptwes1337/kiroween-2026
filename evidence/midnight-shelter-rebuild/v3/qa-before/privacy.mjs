// Privacy QA (real Chrome, real clicks and keys, network capture only observes). Sections:
// A solo network capture, B persistence, C DOM safety, D duel privacy (needs /ws), E DOM-safe errors.
// MS_BASE=http://127.0.0.1:4192 node qa/privacy.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, Checks, shot, sleep, until, BASE, ROOT } from './lib/chrome.mjs';
import { playBattle, waitScreen } from './lib/bot.mjs';
import { enterThroughCinematic, screenOf, trainLesson, finishLesson } from './lib/journey.mjs';

const RAW = join(ROOT, '..', 'evidence', 'midnight-shelter-rebuild', 'raw');
mkdirSync(RAW, { recursive: true });
const KEY = 'midnightShelterKiro.profile.v1';
const M_NAME = 'PRIVMARK_NAME_7q';
const M_PRON = 'PRIVMARK_PRONOUN_7q';
const M_BIO = 'PRIVMARK_BIO_7q lamp-keeper of nowhere';
const MARKERS = ['PRIVMARK_PRONOUN_7q', 'PRIVMARK_BIO_7q'];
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
const field = (pg, n) => pg.locator(`[data-field=${n}]`);
async function setProfile(pg, name, pron, bio) {
  await field(pg, 'name').fill(name); await field(pg, 'pronouns').fill(pron); await field(pg, 'bio').fill(bio);
}
const storageDump = pg => pg.evaluate(async k => {
  const idb = indexedDB.databases ? (await indexedDB.databases()).map(d => d.name) : [];
  const caches_ = typeof caches !== 'undefined' ? await caches.keys() : [];
  const regs = navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).map(r => r.scope) : [];
  const ls = Object.fromEntries(Object.keys(localStorage).map(x => [x, localStorage.getItem(x)]));
  const ss = Object.fromEntries(Object.keys(sessionStorage).map(x => [x, sessionStorage.getItem(x)]));
  return { ls, ss, cookie: document.cookie, idb, caches: caches_, regs, profile: (() => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } })() };
}, KEY);
const sortedKeys = o => JSON.stringify(Object.keys(o ?? {}).sort());
const LOOKKEYS = ['build', 'gear', 'hairColor', 'hairStyle', 'height', 'robe', 'skin', 'staff'];

let duelDeferred = null;
const bodyText = pg => pg.evaluate(() => document.body.innerText);

try {
  // ============================================================ A. solo journey
  phase = 'solo';
  await p.goto(BASE);
  await p.waitForSelector('[data-action=begin]');
  await shot(p, 'privacy-1-title');
  await p.locator('[data-action=begin]').click();
  await p.waitForSelector('[data-screen-name=wizard]');
  await setProfile(p, M_NAME, M_PRON, M_BIO);
  await shot(p, 'privacy-2-wizard-markers');
  await p.locator('[data-action=wizard-continue]').click();
  await enterThroughCinematic(p);
  await waitScreen(p, 'training');
  const les = await trainLesson(p, 'cast');
  await finishLesson(p);
  c.ok('solo: wizard, prologue and training lesson 1 played with real keys', les.ended === 'stopWhen' && les.keys > 0, `${les.keys} keys, ended ${les.ended}`);
  await p.locator('[data-action=skip-training]').click();
  await waitScreen(p, 'cinematic');
  // chapter-intro cinematic is not needed for privacy; the next goto returns to the title with the saved profile
  await p.goto(BASE);
  await p.waitForSelector('[data-action=practice]');
  await p.locator('[data-action=practice]').click();
  await p.locator('[data-action=start-practice]').click();
  await waitScreen(p, 'battle');
  await p.waitForSelector('[data-card]');
  await shot(p, 'privacy-3-practice');
  const bat = await playBattle(p, { wpm: 90, err: 0.02, seed: 3, maxMs: 20000, onTick: harvest });
  harvest(bat.state);
  await shot(p, 'privacy-4-practice-after');
  c.ok('solo: practice battle played with real typing', bat.keys > 20 && typedTexts.size > 0, `${bat.keys} keys, ended ${bat.ended}, ${typedTexts.size} distinct card/cast texts`);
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
  const cat = u => { const x = new URL(u).pathname; if (x === '/' || x.endsWith('.html')) return 'document'; for (const [pre, n] of [['/assets/', 'assets'], ['/audio/', 'audio'], ['/video/', 'video'], ['/fonts/', 'fonts'], ['/src/', 'vite-src'], ['/@vite/', 'vite-client'], ['/@react-refresh', 'vite-client'], ['/@id/', 'vite-client'], ['/@fs/', 'vite-fs'], ['/node_modules/', 'vite-deps']]) if (x.startsWith(pre)) return n; if (/\.(png|jpe?g|svg|webp|ico|webmanifest|json)$/.test(x)) return 'static-file'; return 'OTHER ' + x; };
  const cats = {};
  for (const r of all.filter(r => /^https?:/.test(r.url))) { const k = cat(r.url); cats[k] = (cats[k] ?? 0) + 1; }
  console.log('request categories:', JSON.stringify(cats));
  c.ok('A: request path categories are only static app assets (+vite dev modules)', Object.keys(cats).every(k => !k.startsWith('OTHER')), JSON.stringify(cats));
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
  const leakedMark = MARKERS.concat([M_NAME, 'lamp-keeper', 'PRIVMARK']).filter(m => hay.includes(m));
  c.ok('A: no request URL, body or header contains the markers (name, pronouns, bio)', leakedMark.length === 0, leakedMark.length ? `LEAK ${leakedMark.join(',')}` : `${all.length} requests scanned`);
  const hayL = hay.toLowerCase();
  const hitTexts = [...typedTexts].filter(t => hayL.includes(t.toLowerCase()));
  c.ok('A: no request contains any typed battle sentence', hitTexts.length === 0, hitTexts.length ? `LEAK ${hitTexts.join(' | ')}` : `${typedTexts.size} texts checked`);
  const soloSocks = socks.filter(s => s.phase === 'solo');
  const gameSocks = soloSocks.filter(s => new URL(s.url).pathname === '/ws');
  const hmr = soloSocks.filter(s => new URL(s.url).pathname !== '/ws');
  const odd = hmr.filter(s => new URL(s.url).origin.replace(/^http/, 'ws') !== baseWs || !/token=/.test(s.url));
  c.ok('A: solo play opens no game WebSocket (/ws)', gameSocks.length === 0, `game sockets ${gameSocks.length}; other sockets: ${hmr.map(s => s.url.replace(/token=[^&]+/, 'token=…')).join(', ') || 'none'}`);
  c.ok('A: any other socket is only the same-origin Vite HMR channel and carries no marker or typed text', odd.length === 0 && hmr.every(s => !s.sent.concat(s.received).join('\n').match(/PRIVMARK/) ), hmr.length ? `${hmr.length} Vite HMR socket(s) (dev server tooling, not in production)` : 'no sockets at all');

  // ============================================================ B. persistence
  const st = await storageDump(p);
  const prof = st.profile;
  const ctxCookies = await h.ctx.cookies();
  c.ok('B: profile key holds the wizard name, pronouns and bio markers (local-only by design)', prof?.wizard?.name === M_NAME && prof.wizard.pronouns === M_PRON && prof.wizard.bio === M_BIO, JSON.stringify(prof?.wizard).slice(0, 160));
  c.ok('B: documented shape: top keys v,wizard,settings,progress', sortedKeys(prof) === JSON.stringify(['progress', 'settings', 'v', 'wizard']));
  c.ok('B: wizard keys = name, pronouns, bio, voice + 8 look enums', sortedKeys(prof.wizard) === JSON.stringify([...LOOKKEYS, 'name', 'pronouns', 'bio', 'voice'].sort()), sortedKeys(prof.wizard));
  c.ok('B: settings keys', sortedKeys(prof.settings) === JSON.stringify(['effects', 'master', 'music', 'muted', 'reducedMotion', 'typoAssist', 'voice'].sort()), sortedKeys(prof.settings));
  c.ok('B: progress keys', sortedKeys(prof.progress) === JSON.stringify(['completed', 'seenHints', 'seenScenes', 'trainingDone', 'wizardSaved']), sortedKeys(prof.progress));
  c.ok('B: localStorage has exactly the one profile key; nothing in sessionStorage, cookies, IndexedDB, CacheStorage or service workers',
    sortedKeys(st.ls) === JSON.stringify([KEY]) && Object.keys(st.ss).length === 0 && st.cookie === '' && ctxCookies.length === 0 && st.idb.length === 0 && st.caches.length === 0 && st.regs.length === 0,
    JSON.stringify({ ls: Object.keys(st.ls), ss: Object.keys(st.ss), cookies: ctxCookies.length, idb: st.idb, caches: st.caches, sw: st.regs }));
  // vocabulary the profile structure itself legitimately contains (keys, enum values, scene/hint ids)
  const vocab = new Set();
  const walk = (o, free) => { if (Array.isArray(o)) o.forEach(x => walk(x, free)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { vocab.add(k.toLowerCase()); if (!['name', 'pronouns', 'bio'].includes(k)) walk(v, free); } else if (typeof o === 'string') o.toLowerCase().split(/[^a-z0-9]+/).forEach(w => vocab.add(w)); };
  walk(prof);
  const allStored = JSON.stringify([st.ls, st.ss, st.cookie, st.idb, st.caches]).toLowerCase();
  const sentenceHits = [...typedTexts].filter(t => allStored.includes(t.toLowerCase()));
  const wordSet = [...new Set(typedWords.map(w => w.toLowerCase()))];
  const wordHits = wordSet.filter(w => allStored.includes(w) && !vocab.has(w) && ![M_NAME, M_PRON, M_BIO].some(f => f.toLowerCase().includes(w)));
  const wordBenign = wordSet.filter(w => allStored.includes(w) && (vocab.has(w) || [M_NAME, M_PRON, M_BIO].some(f => f.toLowerCase().includes(w))));
  c.ok('B: no typed battle sentence or typed word (>= 4 chars) is stored anywhere', sentenceHits.length === 0 && wordHits.length === 0, sentenceHits.length || wordHits.length ? `LEAK sentences=${sentenceHits.join(' | ')} words=${wordHits.join(',')}` : `${typedTexts.size} texts, ${wordSet.length} distinct words checked; words equal to profile vocabulary (not typed text): ${wordBenign.join(',') || 'none'}`);
  await p.goto(BASE);
  await p.waitForSelector('[data-action=wizard]');
  await p.locator('[data-action=wizard]').click();
  await p.waitForSelector('[data-screen-name=wizard]');
  const back = [await field(p, 'name').inputValue(), await field(p, 'pronouns').inputValue(), await field(p, 'bio').inputValue()];
  c.ok('B: after a reload the saved profile is restored in the wizard', back[0] === M_NAME && back[1] === M_PRON && back[2] === M_BIO, JSON.stringify(back));
  await shot(p, 'privacy-8-reloaded-wizard');
  await p.locator('[data-action=wizard-back]').click();
  await p.waitForSelector('[data-action=duel]');

  // ============================================================ D/E. duel
  phase = 'duel';
  const ctx2 = await h.browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p2 = await ctx2.newPage();
  await watch(ctx2, p2, 'B');
  const D_PRON = 'PRIVMARK_PRONOUN_B7q', D_BIO = 'PRIVMARK_BIO_B7q';
  await p2.goto(BASE);
  await p2.waitForSelector('[data-action=begin]');
  await p2.locator('[data-action=begin]').click();
  await p2.waitForSelector('[data-screen-name=wizard]');
  await setProfile(p2, 'PRIVB', D_PRON, D_BIO);
  await p2.locator('[data-action=wizard-continue]').click();
  await p2.goto(BASE);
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
    // E (fallback): a real failure path, the connection error, must be DOM-safe text
    const dom = await p.evaluate(() => { const e = document.querySelector('[data-duel-error]'); return { text: e?.textContent ?? '', html: e?.innerHTML ?? '', kids: e?.children.length ?? 0 }; });
    c.ok('E: connection-failure message renders as plain text with no stack trace or internal path', dom.text.length > 0 && dom.kids === 0 && !/<|&lt;/.test(dom.html) && !/\bat \S+\(|\.(ts|tsx|mjs|js):\d+|node_modules|\/Users\/|Error:|ECONN|undefined|\[object/.test(dom.text), `text="${dom.text}"`);
  } else {
    const code = (await p.locator('[data-room-code]').innerText()).trim();
    await p.waitForTimeout(0);
    // E: wrong code from the second client
    await p2.locator('[data-action=duel]').click();
    await p2.waitForSelector('[data-duel-screen=menu]');
    // A wrong code of the real length and alphabet (the room code is 6 characters from an unambiguous alphabet; it was 4 when this script was written).
    const wrong = code.length ? (code[0] === 'Z' ? 'Y' : 'Z').repeat(code.length) : 'ZZZZZZ';
    await p2.locator('[data-duel-code-input]').fill(wrong);
    await p2.locator('[data-action=duel-join]').click();
    // The slot first says "Connecting…"; wait for the server's answer (any other text), then check it exactly.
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
    // Escape opens the duel's leave dialog ("Esc: leave menu"); the footer button is only needed if it did not.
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
    const NAMES = { A: M_NAME, B: 'PRIVB' };
    c.ok('D: create/join frames carry only t, (code), name and look with the 8 appearance keys', lobby.length >= 3 && lobby.every(x => sortedKeys(x.m) === JSON.stringify(x.m.t === 'join' ? ['code', 'look', 'name', 't'] : ['look', 'name', 't']) && sortedKeys(x.m.look) === JSON.stringify(LOOKKEYS) && Object.values(x.m.look).every(v => typeof v === 'string') && x.m.name === NAMES[x.who]), lobby.map(x => `${x.who}:${x.raw.slice(0, 140)}`).join(' || '));
    const secret = /pronoun|"bio"|voice|progress|settings|PRIVMARK_(PRONOUN|BIO)/i;
    const leakS = sent.filter(x => secret.test(x.raw)), leakR = recv.filter(x => secret.test(x.raw));
    c.ok('D: no outgoing frame contains pronouns, bio, voice, progress or settings', leakS.length === 0, leakS.length ? `LEAK ${leakS[0].raw.slice(0, 200)}` : `${sent.length} outgoing frames`);
    c.ok('D: no received frame contains pronouns, bio, voice, progress or settings', leakR.length === 0, leakR.length ? `LEAK ${leakR[0].raw.slice(0, 200)}` : `${recv.length} received frames`);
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
      c.ok(`D: after leaving, ${who}'s storage has no typed duel text (${keyIntents} key intents were sent, none stored)`, hits.length === 0 && Object.keys(d.ss).length === 0 && sortedKeys(d.ls) === JSON.stringify([KEY]), hits.length ? `LEAK ${hits.join(' | ')}` : `${duelTyped.size} card/cast texts checked`);
    }
  }
  await ctx2.close();
  writeFileSync(join(RAW, 'qa-privacy-capture.txt'), JSON.stringify({ at: new Date().toISOString(), base: BASE, soloRequests: soloEnd, requests: reqs.map(r => ({ who: r.who, phase: r.phase, method: r.method, url: r.url.replace(/token=[^&]+/, 'token=…'), rtype: r.rtype, bodyLen: r.post.length })), sockets: socks.map(s => ({ who: s.who, phase: s.phase, url: s.url.replace(/token=[^&]+/, 'token=…'), sent: s.sent.length, received: s.received.length })) }, null, 1));

  // ============================================================ C. DOM safety (last: changes the saved profile)
  phase = 'dom';
  await p.goto(BASE);
  await p.waitForSelector('[data-action=wizard]');
  await p.locator('[data-action=wizard]').click();
  await p.waitForSelector('[data-screen-name=wizard]');
  await field(p, 'name').fill('');
  await field(p, 'name').pressSequentially(PAYLOAD);
  const capped = await field(p, 'name').inputValue();
  await field(p, 'name').fill('<b>x</b><img src=x>');
  await field(p, 'pronouns').fill('<img src=x onerror=1>');
  await field(p, 'bio').fill(PAYLOAD);
  await shot(p, 'privacy-12-markup-wizard');
  const wz = await p.evaluate(() => ({ pwned: window.__pwned, imgs: document.querySelectorAll('img[src="x"], [onerror]').length, bold: [...document.querySelectorAll('b')].filter(b => b.textContent === 'x').length }));
  const sv = await storageDump(p);
  c.ok('C: the name input stops at 20 characters, both in the field and in the saved profile', capped.length === 20 && sv.profile.wizard.name.length <= 20 && sv.profile.wizard.pronouns.length <= 24 && sv.profile.wizard.bio.length <= 280, `typed ${PAYLOAD.length} chars -> field ${capped.length}; saved name "${sv.profile.wizard.name}" (${sv.profile.wizard.name.length})`);
  c.ok('C: markup in the wizard stays inside the fields; nothing injected, __pwned undefined', wz.pwned === undefined && wz.imgs === 0 && wz.bold === 0, JSON.stringify(wz));
  await p.locator('[data-action=wizard-back]').click();
  await p.waitForSelector('[data-action=duel]');
  await p.locator('[data-action=duel]').click();
  await p.waitForSelector('[data-duel-name]');
  const duelName = await p.locator('[data-duel-name]').innerText();
  c.ok('C: the duel menu shows the markup name as literal text', duelName === '<b>x</b><img src=x>', duelName);
  await p.goto(BASE);
  await p.waitForSelector('[data-action=practice]');
  await p.locator('[data-action=practice]').click();
  await p.locator('[data-action=start-practice]').click();
  await p.waitForSelector('[data-region=hud]');
  const hud = await p.evaluate(() => ({ text: document.querySelector('[data-region=hud]').innerText, pwned: window.__pwned, imgs: document.querySelectorAll('img[src="x"], [onerror]').length, html: document.querySelector('[data-region=hud]').innerHTML.includes('<img src="x"') }));
  c.ok('C: the battle HUD shows the markup name as literal text; no element injected', hud.text.includes('<b>x</b><img src=x>') && hud.pwned === undefined && hud.imgs === 0 && !hud.html, JSON.stringify({ t: hud.text.slice(0, 60), pwned: hud.pwned, imgs: hud.imgs }));
  await shot(p, 'privacy-13-markup-hud');
  const r2 = await playBattle(p, { wpm: 120, err: 0.02, seed: 9, maxMs: 8000 });
  const endScreen = await screenOf(p);
  if (endScreen === 'battle' && !r2.ended.match(/result/)) {
    const res = await p.evaluate(() => ({ pwned: window.__pwned, imgs: document.querySelectorAll('img[src="x"], [onerror]').length }));
    c.ok('C: after more play (battle still running, no result screen yet) nothing was injected', res.pwned === undefined && res.imgs === 0, JSON.stringify(res));
  } else {
    const res = await p.evaluate(() => ({ pwned: window.__pwned, imgs: document.querySelectorAll('img[src="x"], [onerror]').length, text: document.body.innerText }));
    c.ok('C: the result screen shows the name as text and injects nothing', res.pwned === undefined && res.imgs === 0 && res.text.includes('<b>x</b><img src=x>'), `screen ${endScreen}; ${JSON.stringify({ pwned: res.pwned, imgs: res.imgs })}`);
    await shot(p, 'privacy-14-markup-result');
  }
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
await qaFinish({ deferred: duelDeferred, wallSeconds: Number(wall) });
