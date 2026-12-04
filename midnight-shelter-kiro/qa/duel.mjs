// Two separate Chrome contexts play a real private duel against a server with /ws (T15, REQ-DUE-01..06).
// Real keyboard and mouse input only. The script reads what a player can read (visible text and data-* mirrors).
// It never edits game state. Needs a server with /ws: MS_BASE=http://127.0.0.1:<port> node qa/duel.mjs [mode]
//
// Modes (each is its own bounded run with its own budget; run them one at a time, never in parallel):
//   core     (default, 170 s) lobby, ready, countdown, typos, counter, Soulfire, finish, rematch, leave, disconnect, privacy, 1280x720 layout
//   lockout  (120 s)          a broken-ward loser cannot launch ordinary spells or Soulfire; the winner's seal still resolves
//   recast   (90 s)           a flying strong packet counters the winner's final seal; the seal is recast and wins
//   phone    (60 s)           390x844 touch layout of every duel screen
//   all                       runs the four modes above one after the other in separate processes (about 7 minutes in total)
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { Checks, BASE, shot, sleep, scrollReport, smallTargets } from './lib/chrome.mjs';
import { passFinale, readFinale, waitFinale } from './lib/finisher.mjs';

const MODES = { core: 170_000, lockout: 120_000, recast: 90_000, phone: 60_000 };
const MODE = process.argv[2] ?? 'core';
if (MODE === 'all') {
  let worst = 0;
  for (const m of Object.keys(MODES)) {
    const code = await new Promise(res => { const ch = spawn(process.execPath, [fileURLToPath(import.meta.url), m], { stdio: 'inherit' }); ch.on('exit', x => res(x ?? 1)); });
    worst = Math.max(worst, code);
  }
  process.exit(worst);
}
if (!(MODE in MODES)) { console.error(`unknown mode "${MODE}". Use one of: ${Object.keys(MODES).join(', ')}, all`); process.exit(2); }
const c = new Checks(MODE === 'core' ? 'duel' : `duel-${MODE}`);
const SECRET_PRONOUNS = 'PRONOUN-SECRET-xq7';
const SECRET_BIO = 'BIO-SECRET-zk3 a long private biography';
const STORAGE_KEY = 'midnightShelterKiro.profile.v1';
const profile = (name, extra) => ({
  v: 1,
  wizard: { name, pronouns: SECRET_PRONOUNS, bio: SECRET_BIO, skin: 'sand', hairStyle: 'short', hairColor: 'brown', height: 'average', build: 'average', robe: 'oxblood', staff: 'ember', gear: 'none', voice: 'ember', ...extra },
  settings: { master: 70, music: 0, effects: 0, voice: 0, muted: true, sound: false, reducedMotion: 'system', typoAssist: false },
  progress: { completed: [], trainingDone: true, wizardSaved: true, seenScenes: [], seenHints: [] },
});

// ---- harness safety: one global budget, every background loop and browser closed on every exit path ----
const BUDGET_MS = MODES[MODE]; // every mode stays inside the 180 s global limit
const T0 = Date.now();
let browser;
let stopDefender = false;
let lastStep = 'start';
const cleanups = [];
const origOk = c.ok.bind(c);
c.ok = (label, cond, detail) => { lastStep = label; return origOk(label, cond, detail); };
let finished = false;
async function finish(code) {
  if (finished) return;
  finished = true;
  clearTimeout(watchdog);
  stopDefender = true;
  for (const fn of cleanups.reverse()) await Promise.race([Promise.resolve().then(fn).catch(() => undefined), sleep(4000)]);
  if (browser) await Promise.race([browser.close().catch(() => undefined), sleep(6000)]);
  const failed = c.save({ elapsedSeconds: Math.round((Date.now() - T0) / 1000) });
  process.exit(code || (failed > 0 ? 1 : 0));
}
const watchdog = setTimeout(() => { c.ok(`the whole run finished inside the ${MODE} budget (${BUDGET_MS / 1000} s)`, false, `stopped after ${Math.round((Date.now() - T0) / 1000)} s; last step: ${lastStep}`); void finish(1); }, BUDGET_MS - 5000);
browser = await chromium.launch({ channel: 'chrome', headless: true });
const sockets = []; // every WebSocket frame of every page
const external = [];
const players = [];
async function newPlayer(label, name, extra, ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, ...ctxOpts });
  await ctx.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [STORAGE_KEY, JSON.stringify(profile(name, extra))]);
  ctx.on('request', r => { const u = new URL(r.url()); if (u.origin !== new URL(BASE).origin && u.protocol.startsWith('http')) external.push(r.url()); });
  cleanups.push(() => ctx.close());
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('websocket', ws => {
    const rec = { label, url: ws.url(), sent: [], received: [], times: [] };
    sockets.push(rec);
    ws.on('framesent', f => { rec.sent.push(String(f.payload)); rec.times.push(Date.now()); });
    ws.on('framereceived', f => rec.received.push(String(f.payload)));
  });
  const player = { label, name, ctx, page, errors };
  players.push(player);
  return player;
}

async function until(fn, ms, label) {
  const end = Date.now() + ms;
  let last;
  for (;;) {
    try { last = await fn(); if (last) return last; } catch { /* page may be navigating */ }
    if (Date.now() > end) throw new Error(`timeout: ${label}`);
    await sleep(40);
  }
}
const screenOf = p => p.page.evaluate(() => document.querySelector('[data-duel-screen]')?.getAttribute('data-duel-screen') ?? null);
const waitScreen = (p, s, ms = 15000) => until(async () => (await screenOf(p)) === s, ms, `${p.label} screen ${s}`);
// v4 (actual-flow-contract.md): a duel that ends by a real sealed result shows an inner finale (the App root stays "duel",
// data-duel-screen is "ended") before the plain result panel. kind duel-won|duel-lost and data-outcome follow each player's
// own side. Forfeit, disconnect and idle endings show no finale. Skipped here with a real click; qa/v4-cinematics covers timing.
async function passDuelFinale(P, outcome, where) {
  const f = await waitFinale(P.page, 4000);
  const ok1 = f?.kind === `duel-${outcome}` && f.outcome === outcome && f.outcomeFrom === 'data-outcome';
  c.ok(`${where}: ${P.label} sees the ${outcome === 'won' ? 'winner' : 'loser'} finale (kind duel-${outcome}, data-outcome ${outcome}) after the real seal`, ok1, JSON.stringify(f));
  if (f) await shot(P.page, `duel-v4-finale-${where.replace(/\W+/g, '-')}-${P.label}`);
  const left = f ? await passFinale(P.page, { how: 'click-skip' }) : { seen: false };
  const panel = await until(async () => (await P.page.locator('[data-duel-result]').count()) === 1, 4000, `${P.label} duel result after the finale`).catch(() => false);
  c.ok(`${where}: Skip on ${P.label} leads to the plain duel result panel`, Boolean(panel) && (left.gone ?? false), JSON.stringify(left));
}
async function noDuelFinale(P, where) {
  const f = await readFinale(P.page);
  c.ok(`${where}: no finale for ${P.label} (not a sealed result); the plain result shows`, f === null && (await P.page.locator('[data-duel-result]').count()) === 1, JSON.stringify(f));
}

const READ = () => {
  const q = s => document.querySelector(s);
  const battle = q('[data-duel-battle]');
  const meters = [...document.querySelectorAll('[data-region=hud] [role=meter]')].map(m => Number(m.getAttribute('aria-valuenow')));
  const inc = q('p[data-text]');
  const curse = q('[data-region=curse]');
  const ult = q('button[data-action=ultimate]');
  return {
    battle: Boolean(battle), stage: battle?.getAttribute('data-stage') ?? null, phase: battle?.getAttribute('data-phase') ?? null,
    spirit: meters[0], foeSpirit: meters[3], charge: meters[2],
    cards: [...document.querySelectorAll('[data-card]')].map(b => ({ slot: Number(b.getAttribute('data-slot')), effect: b.getAttribute('data-effect'), text: b.getAttribute('data-text'), dmg: Number(b.getAttribute('data-damage') ?? /(\d+) damage/.exec(b.getAttribute('aria-label') ?? '')?.[1] ?? 0) })),
    inc: inc ? { text: inc.getAttribute('data-text'), typed: inc.getAttribute('data-typed'), wrong: inc.getAttribute('data-wrong') } : null,
    curse: curse ? {
      kind: curse.getAttribute('data-curse'), phase: curse.getAttribute('data-phase'), word: q('[data-curse-word]')?.getAttribute('data-curse-word') ?? null,
      keys: q('[data-curse-keys]')?.getAttribute('data-curse-keys')?.split(',') ?? null, ghosts: [...document.querySelectorAll('[data-ghost]')].map(g => g.getAttribute('data-ghost')),
    } : null,
    wardBroken: Boolean(q('[data-ward-broken]')), jinx: Boolean(q('[data-jinx]')),
    lanePackets: [...document.querySelectorAll('[data-region=lane] [data-packet]')].map(e => ({ kind: e.getAttribute('data-packet'), from: e.getAttribute('data-from'), pos: Number(e.getAttribute('data-pos')), text: (e.textContent ?? '').trim() })),
    clash: Boolean(q('[data-region=lane][data-clash]')), cutin: Boolean(q('[data-region=cutin]')), ultReady: Boolean(ult && !ult.disabled),
    away: Boolean(q('[data-away]')), strip: q('[data-event-strip]')?.textContent ?? '', dialog: q('dialog[open]')?.getAttribute('data-dialog') ?? null,
  };
};
const read = p => p.page.evaluate(READ);
const typeText = async (p, text, gap = 40) => { for (const ch of text) { await p.page.keyboard.press(ch); await sleep(gap); } };
const stageIs = (p, s, ms = 15000) => until(async () => (await read(p)).stage === s, ms, `${p.label} stage ${s}`);
/** Choose the attack card for which `rank(card)` is lowest. */
async function chooseBy(p, rank) {
  const s = await until(async () => { const r = await read(p); return r.stage === 'choose' && r.cards.length === 3 ? r : null; }, 20000, `${p.label} hand`);
  const pick = [...s.cards].filter(x => x.effect === 'damage').sort((a, b) => rank(a) - rank(b))[0];
  await p.page.keyboard.press(String(pick.slot));
  await stageIs(p, 'cast');
  return pick;
}
const shortest = x => x.text.length;
const strongest = x => -x.dmg;
/** A card that hits harder than the 1-star 6: a short 2-star or any stronger one, shortest text first. */
const mid = x => (x.dmg > 6 ? 0 : 100) + x.text.length;

/** B answers a curse the way a player would, from what is on screen. */
async function answerCurse(p) {
  const s = await read(p);
  const cu = s.curse;
  if (!cu || cu.phase !== 'active') return false;
  if (cu.kind === 'ink' && cu.word) await typeText(p, cu.word, 60);
  else if (cu.kind === 'mirror' && cu.word) await typeText(p, [...cu.word].reverse().join(''), 60);
  else if ((cu.kind === 'bones' || cu.kind === 'storm') && cu.keys) for (const k of cu.keys) { await p.page.keyboard.press(k === 'ArrowUp' || k.length > 1 ? k : k.toLowerCase()); await sleep(80); }
  else if (cu.kind === 'swarm') for (const n of cu.ghosts) await typeText(p, n, 60);
  return true;
}

/**
 * Types what is on screen, one key at a time, following a jinx rewrite and repairing wrong keys. Returns when no spell is being typed.
 * Echo-confirmed: the duel state comes from server snapshots (20 Hz), so after each key it waits (bounded, 400 ms) until the
 * page shows a different typed/wrong text, stage, curse or jinx before choosing the next key. Without that wait a stale page
 * makes it press the same letter twice, which the server rightly counts as a typo. While a jinx telegraphs it waits for the rewrite.
 */
async function typeLive(p, gap = 40, ms = 40000) {
  const end = Date.now() + ms;
  const sig = r => `${r.stage}|${r.inc?.text}|${r.inc?.typed}|${r.inc?.wrong}|${r.curse?.kind ?? ''}${r.curse?.phase ?? ''}|${r.jinx}`;
  while (Date.now() < end) {
    const s = await read(p);
    if (s.curse) { if (s.curse.phase === 'active') await answerCurse(p); else await sleep(gap); continue; } // defend first, never type a spell into a curse
    if (s.jinx) { await sleep(gap); continue; } // a jinx telegraph: keys are ignored and the word is about to change
    if ((s.stage !== 'cast' && s.stage !== 'final') || !s.inc) return;
    const before = sig(s);
    if (s.inc.wrong) await p.page.keyboard.press('Backspace');
    else if (s.inc.typed.length < s.inc.text.length) await p.page.keyboard.press(s.inc.text[s.inc.typed.length]);
    else { await sleep(gap); continue; }
    const t = Date.now() + 400;
    while (Date.now() < t && sig(await read(p)) === before) await sleep(10);
    await sleep(gap);
  }
}
/** Answers curses for a player in the background until the returned function is awaited. */
function defendInBackground(p) {
  let stop = false;
  let busy = false;
  const loop = (async () => {
    while (!stop) {
      const s = await read(p).catch(() => null);
      if (s?.curse?.phase === 'active' && !busy) { busy = true; await answerCurse(p).catch(() => undefined); busy = false; }
      await sleep(150);
    }
  })();
  const stopFn = async () => { stop = true; await Promise.race([loop, sleep(3000)]); };
  cleanups.push(stopFn);
  return stopFn;
}

/**
 * Real layout facts: no horizontal overflow, no overlap between the battle regions, no clipped region, and the
 * event strip and typing field are the topmost element at their own centre (nothing painted over them).
 */
async function layout(p) {
  // Measure the settled layout: wait (bounded, 1.5 s) until no finite CSS animation is running, so a card or cast panel
  // that is still sliding into place (a 0.24-0.26 s entrance) is not reported as an overlap. Infinite decorative loops
  // (the card glint) are ignored. A layout that is still wrong once settled still fails.
  await p.page.evaluate(() => new Promise(done => {
    const t0 = performance.now();
    const tick = () => {
      const busy = document.getAnimations().some(a => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
      if (!busy || performance.now() - t0 > 1500) done(); else requestAnimationFrame(tick);
    };
    tick();
  }));
  return p.page.evaluate(() => {
    const out = { docW: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), vw: Math.min(window.innerWidth, screen.width), innerW: window.innerWidth, wide: [], docH: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight), vh: window.innerHeight, overlaps: [], clipped: [], covered: [] };
    // On a mobile-emulated page Chrome widens the layout viewport (innerWidth) to the content, so innerWidth can never show
    // an overflow; the device width (screen.width) is the real bound. List the widest elements that cross it.
    const crossing = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > out.vw + 1 && getComputedStyle(e).visibility !== 'hidden'; };
    const all = [...document.querySelectorAll('body *')].filter(crossing);
    // Report the deepest crossing elements first: a container that is wide only because a child is wide is not the cause.
    const leaves = all.filter(e => ![...e.children].some(crossing));
    out.wide = leaves.slice(0, 10).map(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return `${e.tagName.toLowerCase()}${e.getAttribute('data-region') ? '[' + e.getAttribute('data-region') + ']' : ''}.${String(e.className).slice(0, 30)} ${Math.round(r.left)}..${Math.round(r.right)} w${Math.round(r.width)} ws=${cs.whiteSpace} "${(e.textContent ?? '').trim().slice(0, 30)}"`; });
    const names = ['hud', 'stage', 'primary', 'typing', 'footer'];
    const els = names.map(n => [n, document.querySelector(`[data-region=${n}]`)]).filter(([, e]) => e);
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i][1].getBoundingClientRect(); const b = els[j][1].getBoundingClientRect();
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left); const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 1 && h > 1) out.overlaps.push(`${els[i][0]}/${els[j][0]} ${Math.round(w)}x${Math.round(h)}`);
    }
    for (const [n, e] of els) if (e.scrollHeight > e.clientHeight + 1 && /(hidden|clip)/.test(getComputedStyle(e).overflowY)) out.clipped.push(`${n} ${e.scrollHeight}>${e.clientHeight}`);
    for (const sel of ['[data-event-strip]', '[data-typing]', '[data-region=primary] > *']) {
      const e = document.querySelector(sel);
      if (!e) continue;
      // On the phone the page scrolls vertically (allowed), so bring the element into view the way a player would before
      // asking what is painted on top of it; elementFromPoint only sees the viewport.
      let r = e.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) { e.scrollIntoView({ block: 'center', inline: 'nearest' }); r = e.getBoundingClientRect(); }
      const top = document.elementFromPoint(Math.min(window.innerWidth - 1, Math.max(0, r.left + Math.min(r.width / 2, 40))), Math.min(window.innerHeight - 1, r.top + Math.min(r.height / 2, 8)));
      if (top && !e.contains(top) && !top.contains(e)) out.covered.push(`${sel} under ${top.tagName.toLowerCase()}.${String(top.className).slice(0, 24)}`);
      if (r.bottom > window.innerHeight + 1 && window.innerWidth > 760) out.covered.push(`${sel} below the viewport`);
    }
    return out;
  });
}
const layoutOk = r => r.docW <= r.vw && r.overlaps.length === 0 && r.clipped.length === 0 && r.covered.length === 0;

const setup = async (A, B) => {
  for (const p of [A, B]) {
    await p.page.goto(BASE);
    await p.page.locator('[data-action=duel]').click();
    await waitScreen(p, 'menu');
  }
};
async function startMatch(A, B, tag) {
  await setup(A, B);
  await A.page.locator('[data-action=duel-create]').click();
  await waitScreen(A, 'lobby');
  const code = (await A.page.locator('[data-room-code]').innerText()).trim();
  await B.page.locator('[data-duel-code-input]').fill(code);
  await B.page.locator('[data-action=duel-join]').click();
  await waitScreen(B, 'lobby');
  await until(async () => (await A.page.locator('[data-player]').count()) === 2, 5000, 'A sees two players');
  await B.page.locator('[data-action=duel-ready]').click();
  await A.page.locator('[data-action=duel-ready]').click();
  await waitScreen(A, 'countdown'); await waitScreen(B, 'countdown');
  await waitScreen(A, 'battle'); await waitScreen(B, 'battle');
  c.ok(`${tag}: both players reach the battle after the countdown`, true, `room ${code}`);
  return code;
}

try {
  if (MODE === 'core') {
  // v7: both saves still hold old custom identities (Ada with the Morrow preset, Bo a pre-v3 drawn wizard); the game
  // discards them on load, so both players are the fixed hero, told apart only by seat (East/West Wayfarer).
  const A = await newPlayer('A', 'Ada', { robe: 'ink', hairColor: 'silver', avatarMode: 'painted', portrait: 'morrow' });
  // v5: B uses reduced motion (system preference), so the duel cut-in is checked as a still on one side and as the
  // caster's own film on the other, both following the server's cut-in clock.
  const B = await newPlayer('B', 'Bo', { robe: 'forest', staff: 'moon' }, { reducedMotion: 'reduce' });

  // ---------------------------------------------------------------- lobby
  await setup(A, B);
  const priv = await A.page.locator('[data-duel-privacy]').innerText();
  c.ok('the duel menu states what is sent and what never leaves the device', /your name and look/i.test(priv) && /pronouns, bio and settings never leave/i.test(priv) && /keystrokes go to the server/i.test(priv));
  c.ok('the menu shows the fixed hero name, not the old saved name', (await A.page.locator('[data-duel-name]').innerText()) === 'The Wayfarer');
  await shot(A.page, 'duel-1-menu');
  await A.page.locator('[data-action=duel-create]').click();
  await waitScreen(A, 'lobby');
  const code = (await A.page.locator('[data-room-code]').innerText()).trim();
  c.ok('the host gets a 6-character room code', /^[A-Z2-9]{6}$/.test(code), code);
  c.ok('the host waits for a second player', /Give this code/.test(await A.page.locator('[data-lobby-status]').innerText()));
  const wrong = code === 'ZZZZZZ' ? 'YYYYYY' : 'ZZZZZZ';
  await B.page.locator('[data-duel-code-input]').fill(wrong);
  await B.page.locator('[data-action=duel-join]').click();
  await until(async () => /No room has that code/.test(await B.page.locator('[data-duel-error]').innerText()), 5000, 'wrong code message');
  c.ok('a wrong code shows a clear message and stays in the menu', (await screenOf(B)) === 'menu');
  await B.page.locator('[data-duel-code-input]').fill(code.toLowerCase());
  await B.page.locator('[data-action=duel-join]').click();
  await waitScreen(B, 'lobby');
  await until(async () => (await A.page.locator('[data-player]').count()) === 2, 5000, 'A sees two players');
  const names = await A.page.locator('[data-player] span:nth-child(2)').allInnerTexts();
  c.ok('both players see both seat names (East and West Wayfarer), never the old saved names', names.join('|').includes('East Wayfarer') && names.join('|').includes('West Wayfarer') && !/Ada|\bBo\b/.test(names.join('|')), names.join(' | '));
  // a third browser cannot join a full room
  const C = await newPlayer('C', 'Cy');
  await setup(C, C);
  await C.page.locator('[data-duel-code-input]').fill(code);
  await C.page.locator('[data-action=duel-join]').click();
  await until(async () => /already has two players/.test(await C.page.locator('[data-duel-error]').innerText()), 5000, 'full room message');
  c.ok('a third player is refused: the room holds two', true);
  await C.ctx.close();
  await shot(A.page, 'duel-2-lobby');
  await B.page.locator('[data-action=duel-ready]').click();
  await until(async () => (await A.page.locator('[data-player=b] [data-ready=true]').count()) === 1, 5000, 'A sees B ready');
  c.ok('one Ready does not start the match', (await screenOf(A)) === 'lobby');
  await A.page.locator('[data-action=duel-ready]').click();
  await waitScreen(A, 'countdown'); await waitScreen(B, 'countdown');
  c.ok('both Ready starts a countdown on both screens', /Starts in|Begin/.test(await A.page.locator('[data-countdown]').innerText()) && /Starts in|Begin/.test(await B.page.locator('[data-countdown]').innerText()));
  await shot(A.page, 'duel-3-countdown');
  await waitScreen(A, 'battle'); await waitScreen(B, 'battle');
  c.ok('after the countdown both players are in the battle with 100 Spirit each', (await read(A)).spirit === 100 && (await read(B)).foeSpirit === 100);

  // ---------------------------------------------------------------- layout
  for (const p of [A, B]) {
    const r = await scrollReport(p.page);
    c.ok(`${p.label}: duel battle has no document or nested scroll at 1280x720`, r.docH <= r.vh && r.docW <= r.vw && r.nested.length === 0, JSON.stringify(r));
  }
  for (const p of [A, B]) {
    const l = await layout(p);
    c.ok(`${p.label}: 1280x720 hand view: no region overlaps, nothing clipped, event strip and typing field not covered`, layoutOk(l), JSON.stringify(l));
    const small = await smallTargets(p.page);
    c.ok(`${p.label}: every control in the battle is at least 44 px`, small.length === 0, small.join('; '));
  }
  await sleep(300);
  await shot(A.page, 'duel-4-battle-A');
  await shot(B.page, 'duel-4-battle-B');
  const hands = [await read(A), await read(B)];
  c.ok('each player sees their own three cards', hands[0].cards.length === 3 && hands[1].cards.length === 3 && hands[0].cards.map(x => x.text).join() !== hands[1].cards.map(x => x.text).join());

  // ---------------------------------------------------------------- typos: real HP and opponent assist
  const cardB = await chooseBy(B, shortest);
  { const l = await layout(B); c.ok('B: 1280x720 cast view has no overlap, clipping or covered text', layoutOk(l), JSON.stringify(l)); }
  for (let i = 0; i < 3; i++) { await B.page.keyboard.press('#'); await sleep(60); }
  await until(async () => (await read(B)).spirit === 94, 3000, 'B loses 6 Spirit');
  const aAfter = await until(async () => { const s = await read(A); return s.charge === 12 ? s : null; }, 3000, 'A Soulfire from the typos');
  c.ok('three wrong keys cost the typist 6 Spirit, the rival sees it, and the rival gains 12 Soulfire', (await read(A)).foeSpirit === 94 && aAfter.charge === 12);
  for (let i = 0; i < 3; i++) { await B.page.keyboard.press('Backspace'); await sleep(60); }
  c.ok('Backspace repairs the wrong keys without refunding Spirit', (await until(async () => { const s = await read(B); return s.inc && s.inc.wrong === '' ? s : null; }, 3000, 'wrong cleared')).spirit === 94);

  // ---------------------------------------------------------------- counter: both cast at the same time
  // A casts its WEAKEST damage card (ties: shortest text). The clash rule is the same either way, but a big clash loss
  // for B plus its 50 Spirit of typos below could let the 25-damage Soulfire wave end the match before the curse,
  // seal and intent checks that follow (random hands made that happen in v5-root-07). Weakest keeps B above 25.
  const cardA = await chooseBy(A, x => (x.dmg > 0 ? x.dmg * 1000 : 1e9) + x.text.length);
  await Promise.all([typeText(A, cardA.text), typeText(B, cardB.text)]);
  const seen = { clash: false, aSawBoth: false };
  const t0 = Date.now();
  while (Date.now() - t0 < 9000) {
    const [sa, sb] = [await read(A), await read(B)];
    if (sa.clash || sb.clash || /collide in mid-air/.test(sa.strip + sb.strip)) seen.clash = true;
    if (new Set(sa.lanePackets.map(p => p.from)).size === 2) { seen.aSawBoth = true; if (!seen.shot) { seen.shot = true; await shot(A.page, 'duel-5-lane-both-packets'); } }
    if (seen.clash && sa.lanePackets.length === 0) break;
    await sleep(60);
  }
  c.ok('both packets travelled the same lane at once', seen.aSawBoth);
  c.ok('the two packets clashed in mid-air (CLASH shown / counter reported)', seen.clash);
  await until(async () => (await read(A)).lanePackets.length === 0, 8000, 'lane clear');
  await sleep(200);
  const sa = await read(A);
  const sb = await read(B);
  const diff = cardA.dmg - cardB.dmg;
  const expA = 100 - Math.max(0, -diff);
  const expB = 94 - Math.max(0, diff);
  c.ok('the server applied exactly the clash difference (strength rule), not client numbers', sa.spirit === expA && sb.spirit === expB && sa.foeSpirit === expB && sb.foeSpirit === expA,
    `A cast ${cardA.dmg}, B cast ${cardB.dmg}; A ${sa.spirit}/${sa.foeSpirit}, B ${sb.spirit}/${sb.foeSpirit}`);
  await shot(B.page, 'duel-6-after-clash');

  // ---------------------------------------------------------------- Soulfire from the rival's typos
  await until(async () => ['choose', 'cast'].includes((await read(B)).stage), 10000, 'B ready for a card');
  if ((await read(B)).stage === 'choose') await chooseBy(B, shortest);
  const startSp = (await read(B)).spirit;
  for (let i = 0; i < 25; i++) { await B.page.keyboard.press('#'); await sleep(50); await B.page.keyboard.press('Backspace'); await sleep(50); }
  await until(async () => (await read(A)).ultReady, 5000, 'A Soulfire full');
  const bBefore = (await read(B)).spirit;
  c.ok('25 wrong keys by B filled A Soulfire and cost B 50 Spirit (server-side)', (await read(A)).charge === 100 && bBefore === startSp - 50, `B ${startSp} -> ${bBefore}`);
  await A.page.keyboard.press('Shift+Enter');
  await until(async () => (await read(A)).cutin && (await read(B)).cutin, 4000, 'cut-in on both');
  c.ok('Soulfire Convergence shows a cut-in to both players', true);
  // v7: the caster is the fixed hero's painted Ember preset on BOTH screens (the look enums are in the lobby payload; no
  // voice or other private data is needed). A sees the film playing natively; B (reduced motion) sees its still. Both
  // follow the server's cut-in clock (data-cutin-left counts down; the clip time matches 3.0 - left).
  const cut = P => P.page.evaluate(() => {
    const el = document.querySelector('[data-region=cutin]'); const v = el?.querySelector('video'); const i = el?.querySelector('img');
    return el ? { film: el.getAttribute('data-cutin-film'), media: el.getAttribute('data-media'), left: Number(el.getAttribute('data-cutin-left')), video: v ? { src: v.getAttribute('src'), t: v.currentTime, paused: v.paused, rs: v.readyState, err: v.error?.code ?? null } : null, img: i ? i.getAttribute('src') : null } : null;
  });
  const a1 = await cut(A); const b1 = await cut(B);
  await sleep(500);
  const a2 = await cut(A); const b2 = await cut(B);
  const synced = x => Boolean(x?.video) && Math.abs(x.video.t - (3 - x.left)) <= 0.35;
  c.ok('cut-in, caster A: the Ember ultimate film actually plays (advancing, no error) and follows the server cut-in clock', a1?.film === 'wizard-ember-ultimate' && a2?.video?.src === '/v5/video/ember-ultimate.mp4' && a2.video.err === null && !a2.video.paused && a2.video.t - (a1?.video?.t ?? 0) >= 0.2 && a2.left < a1.left && synced(a2), JSON.stringify({ a1, a2 }));
  c.ok('cut-in, viewer B with reduced motion: the caster\'s Ember still (no video), and the cut-in clock still counts down', b1?.film === 'wizard-ember-ultimate' && b2?.media === 'still' && b2.video === null && b2.img === '/v5/video/ember-ultimate.webp' && b2.left < b1.left, JSON.stringify({ b1, b2 }));
  await shot(B.page, 'duel-7-soulfire-cutin');
  // The wave deals 25; Spirit never goes below 0 (the random hands can leave B under 25 after the clash and the typos).
  const bAfterWave = Math.max(0, bBefore - 25);
  await until(async () => (await read(B)).spirit === bAfterWave, 9000, 'Soulfire wave lands');
  c.ok(`the Soulfire wave is not instant and lands for 25 (Spirit floor 0: expected ${bAfterWave})`, true, `B ${bBefore} -> ${(await read(B)).spirit}`);

  // ---------------------------------------------------------------- finish: A breaks the ward, casts the seal
  let curseSeen = null;
  let answering = false;
  const defender = (async () => {
    while (!stopDefender) {
      const s = await read(B).catch(() => null);
      if (s?.curse && !curseSeen) { curseSeen = s.curse.kind; await shot(B.page, 'duel-8-curse-on-B').catch(() => undefined); }
      if (s?.curse?.phase === 'active' && !answering) { answering = true; await answerCurse(B).catch(() => undefined); answering = false; }
      await sleep(150);
    }
  })();
  let sealText = null;
  for (let guard = 0; guard < 40 && !sealText; guard++) {
    const s = await read(A);
    if (s.stage === 'choose' && s.cards.length === 3) { const k = await chooseBy(A, strongest); await typeText(A, k.text, 40); }
    else if (s.stage === 'final' && s.inc) { sealText = s.inc.text; await typeText(A, s.inc.text, 40); }
    else await sleep(150);
  }
  c.ok('A broke the rival ward through real damage and the final seal opened', Boolean(sealText), sealText ?? '');
  await Promise.all([waitScreen(A, 'ended', 20000), waitScreen(B, 'ended', 20000)]);
  await Promise.all([passDuelFinale(A, 'won', 'core'), passDuelFinale(B, 'lost', 'core')]);
  stopDefender = true;
  await Promise.race([defender, sleep(3000)]);
  c.ok('B was cursed while defending and could answer from the screen', curseSeen !== null, String(curseSeen));
  const rA = await A.page.locator('[data-duel-result]').getAttribute('data-duel-result');
  const rB = await B.page.locator('[data-duel-result]').getAttribute('data-duel-result');
  c.ok('the final seal arrived: A won and B lost, on both screens', rA === 'won' && rB === 'lost', `${rA} / ${rB}`);
  c.ok('the result says why and shows accuracy for both', /final seal/i.test(await A.page.locator('[data-duel-reason]').innerText()) && /Accuracy/.test(await A.page.locator('table').innerText()));
  await shot(A.page, 'duel-9-result-A');
  await shot(B.page, 'duel-9-result-B');
  const rr = await scrollReport(A.page);
  c.ok('the result screen has no scroll at 1280x720', rr.docH <= rr.vh && rr.nested.length === 0, JSON.stringify(rr));

  // ---------------------------------------------------------------- rematch
  await A.page.locator('[data-action=duel-rematch]').click();
  await until(async () => /wants a rematch/.test(await B.page.locator('[data-rematch-status]').innerText()), 5000, 'B sees the rematch request');
  c.ok('a rematch request is shown to the other player', true);
  await B.page.locator('[data-action=duel-rematch]').click();
  await waitScreen(A, 'countdown'); await waitScreen(B, 'countdown');
  await waitScreen(A, 'battle'); await waitScreen(B, 'battle');
  const fresh = [await read(A), await read(B)];
  c.ok('the rematch starts fresh: 100 Spirit each, nothing in the lane', fresh.every(s => s.spirit === 100 && s.foeSpirit === 100 && s.lanePackets.length === 0));

  // ---------------------------------------------------------------- the duel does not pause: away banner, Escape dialog
  await A.page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await until(async () => (await read(A)).away, 3000, 'away banner');
  c.ok('a blurred window shows "You are away. The duel keeps running."', /keeps running/.test(await A.page.locator('[data-away]').innerText()));
  await A.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await A.page.keyboard.press('Escape');
  await until(async () => (await read(A)).dialog === 'duel-leave', 3000, 'leave dialog');
  const bCard = await chooseBy(B, shortest);
  c.ok('Escape opens a leave dialog and the match keeps running (B can still act)', (await read(B)).stage === 'cast' && Boolean(bCard));
  await shot(A.page, 'duel-10-leave-dialog');
  await A.page.locator('[data-action=duel-stay]').click();
  await until(async () => (await read(A)).dialog === null, 3000, 'dialog closed');

  // ---------------------------------------------------------------- leaving ends the match for the other player
  await A.page.locator('[data-action=duel-leave]').click();
  await A.page.locator('[data-action=duel-leave-confirm]').click();
  await waitScreen(A, 'menu', 5000);
  await waitScreen(B, 'ended', 8000);
  await noDuelFinale(B, 'opponent left');
  c.ok('when A leaves, B gets a clear result: A left, B wins', /left or disconnected/.test(await B.page.locator('[data-duel-reason]').innerText()) && (await B.page.locator('[data-duel-result]').getAttribute('data-duel-result')) === 'won');
  c.ok('after an opponent leaves there is no rematch button', (await B.page.locator('[data-action=duel-rematch]').count()) === 0);
  await shot(B.page, 'duel-11-opponent-left');

  // ---------------------------------------------------------------- disconnect (the browser goes away)
  await startMatch(A, B, 'second room');
  await B.ctx.close();
  await waitScreen(A, 'ended', 8000);
  await noDuelFinale(A, 'disconnect');
  c.ok('when B\u2019s browser disappears, A gets a disconnect result', /left or disconnected/.test(await A.page.locator('[data-duel-reason]').innerText()) && (await A.page.locator('[data-duel-result]').getAttribute('data-duel-result')) === 'won');
  c.ok('there is no reconnect or Internet claim on the result', !/reconnect/i.test(await A.page.locator('body').innerText()) || /cannot be resumed/.test(await A.page.locator('body').innerText()));

  const stored = await A.page.evaluate(k => localStorage.getItem(k), STORAGE_KEY);
  c.ok('nothing typed in the duel was written to localStorage', !stored.includes(sealText ?? '@@') && !stored.includes(cardA.text));
  }

  // ---------------------------------------------------------------- broken ward: the loser cannot launch ordinary spells or Soulfire
  if (MODE === 'lockout') {
    const L = await newPlayer('L', 'Dee', { robe: 'ink' });
    const W = await newPlayer('W', 'Eli', { robe: 'bone', hairColor: 'copper' });
    await startMatch(L, W, 'lockout room');
    const lockedDeadline = Date.now() + 60000;
    // Phase 1: L casts cheap attack cards until its Soulfire is full. W only defends curses here and types no spell.
    const stopW = defendInBackground(W);
    while ((await read(L)).charge < 100 && Date.now() < lockedDeadline - 25000) {
      const s = await read(L);
      if (s.stage === 'choose' && s.cards.length === 3) { await chooseBy(L, x => (x.effect === 'damage' ? 0 : 1000) + x.text.length); await typeLive(L); }
      else await sleep(150);
    }
    await stopW();
    const lCharge = (await read(L)).charge;
    c.ok('L filled its Soulfire to 100 by casting cheap spells', lCharge === 100, String(lCharge));
    if (lCharge === 100) {
      await until(async () => (await read(L)).stage === 'choose', 8000, 'L idle in choose');
      // Phase 2 (deterministic, real input only): L, the loser by construction, chooses a card and presses wrong keys until its own
      // Spirit reaches 0 (every wrong key costs 2 Spirit on the server). Wrong keys are cleared in batches of 7 with Backspace so the
      // pending-wrong cap never blocks the cost. W keeps defending curses in the background and never types a spell, so W is not
      // worn down by its own typing before the seal.
      const stopW2 = defendInBackground(W);
      await chooseBy(L, shortest);
      let wrongKeys = 0;
      while (!(await read(L)).wardBroken && Date.now() < lockedDeadline) {
        const s = await read(L);
        if (s.curse) { if (s.curse.phase === 'active') await answerCurse(L); else await sleep(60); continue; }
        if (s.jinx) { await sleep(60); continue; }
        if (s.stage === 'choose' && s.cards.length === 3) { await chooseBy(L, shortest); continue; }
        if (s.stage !== 'cast' || !s.inc) { await sleep(60); continue; }
        if (s.inc.wrong.length >= 7) { for (let i = 0; i < s.inc.wrong.length; i++) { await L.page.keyboard.press('Backspace'); await sleep(30); } }
        else { await L.page.keyboard.press('#'); wrongKeys++; }
        // confirm the server echoed the key before the next one (snapshots arrive at 20 Hz)
        const t = Date.now() + 400; const before = `${s.inc.wrong}|${s.spirit}`;
        while (Date.now() < t) { const r = await read(L); if (`${r.inc?.wrong}|${r.spirit}` !== before || r.wardBroken) break; await sleep(10); }
      }
      await stopW2();
      c.ok('L broke its own ward with real wrong keys (2 Spirit each), W typed no spell', (await read(L)).wardBroken, `${wrongKeys} wrong keys; L Spirit ${(await read(L)).spirit}`);
    }
    const broke = lCharge === 100 && (await read(L)).wardBroken;
    c.ok('L ward is broken with a full Soulfire (the lockout precondition)', broke, broke ? '' : `no break by the deadline; L ${JSON.stringify((await read(L)).spirit)} Spirit, W stage ${(await read(W)).stage}`);
    if (broke) {
    const lb = await read(L);
    c.ok('L sees "Your ward is broken. Defend and wait." instead of an empty panel', /Your ward is broken\. Defend and wait\./.test(await L.page.locator('[data-ward-broken]').innerText()) && lb.stage === 'done' && lb.cards.length === 0);
    c.ok('L has a full Soulfire but the Soulfire button is disabled', lb.charge === 100 && (await L.page.locator('button[data-action=ultimate]').isDisabled()));
    await shot(L.page, 'duel-12-ward-broken-L');
    {
      const l = await layout(L);
      c.ok('L: 1280x720 ward-broken view has no overlap, clipping or covered text', layoutOk(l), JSON.stringify(l));
    }
    // Defending a curse that is already on L is still allowed. Then try every launch key.
    const curseEnd = Date.now() + 12000;
    while ((await read(L)).curse && Date.now() < curseEnd) { await answerCurse(L); await sleep(300); }
    c.ok('no curse is left on L before the lockout keys are tried', !(await read(L)).curse);
    for (const k of ['1', '2', '3', 'w', 'r', 'a', 'i', 't', 'h', ' ', 'Enter', 'Shift+Enter', 'Shift+Enter']) { await L.page.keyboard.press(k); await sleep(60); }
    await L.page.locator('button[data-action=ultimate]').click({ force: true, timeout: 1500 }).catch(() => undefined);
    await sleep(1500);
    const la = await read(L);
    c.ok('L pressing 1 2 3, letters, Enter and Shift+Enter changes nothing: still waiting, Soulfire kept, no cut-in', la.stage === 'done' && la.charge === 100 && !la.cutin && la.phase === 'playing', JSON.stringify({ stage: la.stage, charge: la.charge, phase: la.phase }));
    c.ok('L launched nothing: no packet from L is in the lane on either screen', !la.lanePackets.some(p => p.from === 'a') && !(await read(W)).lanePackets.some(p => p.from === 'b'));
    }
    // W finishes: the seal is open and still resolves (it may need a recast if an old packet of L counters it).
    const sealEnd = Date.now() + 40000;
    while (broke && (await screenOf(W)) !== 'ended' && Date.now() < sealEnd) {
      const s = await read(W);
      if (s.stage === 'final') await typeLive(W);
      else if (s.stage === 'choose' && s.cards.length === 3) { await chooseBy(W, strongest); await typeLive(W); }
      else await sleep(200);
    }
    if (broke) await Promise.all([waitScreen(L, 'ended', 15000), waitScreen(W, 'ended', 15000)]);
    if (broke) await Promise.all([passDuelFinale(W, 'won', 'lockout'), passDuelFinale(L, 'lost', 'lockout')]);
    c.ok('the final seal resolved: W won, L lost, reason is the seal', broke && (await W.page.locator('[data-duel-result]').getAttribute('data-duel-result')) === 'won' && (await L.page.locator('[data-duel-result]').getAttribute('data-duel-result')) === 'lost' && (await W.page.locator('[data-duel-reason]').getAttribute('data-duel-reason')) === 'seal');
    if (broke) await shot(L.page, 'duel-13-lockout-result-L');
    await L.ctx.close(); await W.ctx.close();
  }

  // ---------------------------------------------------------------- phone: 390x844 touch layout of every duel screen
  if (MODE === 'phone') {
    const mk = async (label, name) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      await ctx.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [STORAGE_KEY, JSON.stringify(profile(name))]);
      cleanups.push(() => ctx.close());
      const page = await ctx.newPage();
      page.setDefaultTimeout(4000);
      page.on('websocket', ws => { const rec = { label, url: ws.url(), sent: [], received: [] }; sockets.push(rec); ws.on('framesent', f => rec.sent.push(String(f.payload))); ws.on('framereceived', f => rec.received.push(String(f.payload))); });
      return { label, name, ctx, page, errors: [] };
    };
    const P = await mk('P', 'Pia');
    const Q = await mk('Q', 'Quin');
    const check = async (p, where) => {
      const l = await layout(p);
      c.ok(`phone 390x844, ${where}: no horizontal overflow, no overlap, nothing clipped or covered`, layoutOk(l), JSON.stringify(l));
      return l;
    };
    await setup(P, Q);
    await check(P, 'menu');
    const sm = await smallTargets(P.page);
    c.ok('phone menu: targets are at least 44 px', sm.length === 0, sm.join('; '));
    await shot(P.page, 'duel-14-phone-menu');
    await P.page.locator('[data-action=duel-create]').tap();
    await waitScreen(P, 'lobby');
    const pcode = (await P.page.locator('[data-room-code]').innerText()).trim();
    await Q.page.locator('[data-duel-code-input]').fill(pcode);
    await Q.page.locator('[data-action=duel-join]').tap();
    await waitScreen(Q, 'lobby');
    await until(async () => (await P.page.locator('[data-player]').count()) === 2, 5000, 'P sees two players');
    await check(P, 'lobby');
    await shot(P.page, 'duel-15-phone-lobby');
    await P.page.locator('[data-action=duel-ready]').tap();
    await Q.page.locator('[data-action=duel-ready]').tap();
    await waitScreen(P, 'countdown');
    await check(P, 'countdown');
    await waitScreen(P, 'battle'); await waitScreen(Q, 'battle');
    await check(P, 'battle (hand)');
    const ph = await P.page.evaluate(() => ({ hasKeyboardNote: /physical keyboard/i.test(document.body.innerText), cards: document.querySelectorAll('[data-card]').length }));
    c.ok('phone battle: the hand shows and the text says typing needs a physical keyboard', ph.cards === 3 && ph.hasKeyboardNote);
    const ps = await smallTargets(P.page);
    c.ok('phone battle: controls are at least 44 px', ps.length === 0, ps.join('; '));
    await shot(P.page, 'duel-16-phone-battle');
    await P.page.locator('[data-card][data-slot="1"]').tap();
    await stageIs(P, 'cast');
    await check(P, 'battle (casting)');
    await shot(P.page, 'duel-17-phone-cast');
    await Q.page.locator('[data-action=duel-leave]').tap();
    await Q.page.locator('[data-action=duel-leave-confirm]').tap();
    await waitScreen(P, 'ended', 8000);
    await noDuelFinale(P, 'phone opponent left');
    await check(P, 'result');
    await shot(P.page, 'duel-18-phone-result');
    await P.ctx.close(); await Q.ctx.close();
  }

  // ---------------------------------------------------------------- recast: a flying strong packet counters the final seal, the seal is cast again and wins
  // Derived from the real engine (raw/server-recast-engine-timing.txt): A takes itself to 2 Spirit with 49 wrong keys
  // (typo damage 2), completes a strong ordinary spell (packet in flight for 2.8 s), chooses the next card and presses
  // one more wrong key: Spirit 0, ward broken, the unfinished card fizzles, the strong packet keeps flying. B (idle,
  // 100 Spirit) gets the final seal and must launch it inside that flight (the engine run launches it about 1.5 s
  // after A's launch; a launch later than 2.8 s cannot counter anything and this run then FAILS honestly). The seal
  // (strength 5) loses the clash against the strong packet, B must cast it again, and wins once the lane is clear.
  // Every key is a real key press at 40-50 ms (under 25 frames a second per client; the server limit is 30/s).
  if (MODE === 'recast') {
    const A = await newPlayer('A', 'Ada', { robe: 'ink', hairColor: 'silver' });
    const B = await newPlayer('B', 'Bo', { robe: 'forest', staff: 'moon' });
    await startMatch(A, B, 'recast room');
    const t = {}; // timestamps (ms since epoch) of the steps
    const samplesA = [];
    const samplesB = [];
    let sampling = true;
    const sampler = (async () => {
      while (sampling) {
        const [sa, sb] = await Promise.all([read(A).catch(() => null), read(B).catch(() => null)]);
        const now = Date.now();
        if (sa) samplesA.push({ now, ward: sa.wardBroken, spirit: sa.spirit, stage: sa.stage, pk: sa.lanePackets.filter(p => p.from === 'a').map(p => ({ pos: p.pos, text: p.text })) });
        if (sb) samplesB.push({ now, stage: sb.stage, spirit: sb.spirit, typed: sb.inc?.typed ?? null, strip: sb.strip, clash: sb.clash, own: sb.lanePackets.filter(p => p.from === 'a').map(p => p.text), foePk: sb.lanePackets.filter(p => p.from === 'b').length });
        await sleep(30);
      }
    })();
    cleanups.push(async () => { sampling = false; await Promise.race([sampler, sleep(2000)]); });
    // Phase 1 (A): the strongest card, then 49 wrong keys in cycles of 8 wrong and 8 Backspace.
    const card = await chooseBy(A, strongest);
    for (let done = 0; done < 49;) {
      const n = Math.min(8, 49 - done);
      for (let i = 0; i < n; i++) { await A.page.keyboard.press('#'); await sleep(45); }
      done += n;
      for (let i = 0; i < n; i++) { await A.page.keyboard.press('Backspace'); await sleep(45); }
    }
    await until(async () => { const s = await read(A); return s.spirit === 2 && s.inc && s.inc.wrong === '' && s.inc.typed === ''; }, 5000, 'A at 2 Spirit with the card clean');
    const b0 = await read(B);
    c.ok('A took itself to 2 Spirit with 49 wrong keys, repaired the card, and B (idle) is untouched at 100', b0.spirit === 100 && b0.foeSpirit === 2 && b0.stage === 'choose', JSON.stringify({ b: b0.spirit, aSeenByB: b0.foeSpirit, stage: b0.stage }));
    // Phase 2 (B watcher): the moment B's final seal opens, B types it at 34 ms per key (under 25 frames a second).
    const bRun = (async () => {
      const s = await until(async () => { const r = await read(B); return r.stage === 'final' && r.inc ? r : null; }, 12000, 'B final seal opens');
      t.bFinalSeen = Date.now();
      t.bTypingStart = Date.now();
      await typeText(B, s.inc.text, 34);
      t.bSealTyped = Date.now();
      return s.inc.text;
    })();
    // Phase 2 (A): type the strong card correctly, then as soon as the new hand shows: choose a card and press one wrong key.
    for (const ch of card.text) { await A.page.keyboard.press(ch); await sleep(45); }
    t.aLaunchKey = Date.now();
    // Wait until the server has echoed the launch: A's own ordinary packet is visible in A's lane and the new hand is shown
    // (snapshots come at 20 Hz; without this the break key can land in the same snapshot as the launch).
    const launchSeen = await until(async () => { const r = await read(A); return r.stage === 'choose' && r.lanePackets.some(x => x.from === 'a' && !/SEAL/.test(x.text)) ? r : null; }, 4000, 'A new hand and its strong packet visible after the cast');
    t.aLaunchSeen = Date.now();
    t.aChooseSeen = Date.now();
    await A.page.keyboard.press('1');
    await A.page.keyboard.press('#');
    t.aBreakKey = Date.now();
    await until(async () => (await read(A)).wardBroken, 4000, 'A ward broken');
    t.aBrokenSeen = Date.now();
    const sealText = await Promise.race([bRun, sleep(8000).then(() => { throw new Error('B did not finish typing the seal in time'); })]);
    // Phase 3 (B): the seal flies, is countered by A's packet, and the recast is visible.
    // Combat v3: the engine adds 'final-countered' and then, in the same step, the reopened 'final' event, so the strip
    // shows the later line and the word "countered" may never be painted. The recast is therefore proven by the visible
    // sequence on B: its own SEAL packet in the lane -> CLASH -> that SEAL packet gone -> stage final with nothing typed.
    // (B is idle in 'choose' while the seal flies, so the engine reopens the seal at once; a busy B gets it after its card.)
    const counterEnd = Date.now() + 6000;
    let recast = null;
    const seq = { seal: false, clash: false, gone: false, strip: null };
    while (Date.now() < counterEnd && !recast) {
      const r = await read(B);
      const ownSeal = r.lanePackets.some(x => x.from === 'a' && /SEAL/.test(x.text));
      if (ownSeal) seq.seal = true;
      if (seq.seal && r.clash) seq.clash = true;
      if (seq.seal && !ownSeal) seq.gone = true;
      if (seq.seal && seq.gone && (seq.clash || samplesB.some(x => x.clash && x.now >= t.bSealTyped)) && r.stage === 'final' && r.inc && r.inc.typed === '') { recast = r; seq.strip = r.strip; }
      else await sleep(25);
    }
    t.recastSeen = Date.now();
    if (recast) await shot(B.page, 'duel-19-recast-visible-B');
    // Facts from the samples
    // Observed directly before the break key was pressed (the 30 ms sampler can miss a single 50 ms snapshot window).
    const launchSample = (launchSeen && !launchSeen.wardBroken && launchSeen.lanePackets.some(x => x.from === 'a' && !/SEAL/.test(x.text)))
      ? { observed: 'before the break key', pk: launchSeen.lanePackets.filter(x => x.from === 'a').map(x => x.text) }
      : samplesA.find(x => x.now >= t.aLaunchKey && x.pk.some(p => !/SEAL/.test(p.text)) && !x.ward);
    const brokenIdx = samplesA.findIndex(x => x.ward);
    const persists = brokenIdx >= 0 && samplesA.slice(brokenIdx).filter(x => x.pk.length > 0).length >= 3 && (() => {
      const withPk = samplesA.slice(brokenIdx).filter(x => x.pk.length > 0);
      return withPk.at(-1).pk[0].pos > withPk[0].pk[0].pos;
    })();
    // Combat v3: a LIVING caster keeps an ordinary hand while its own seal flies (stage 'choose', not the old 'seal-flight').
    const sealFlight = samplesB.find(x => x.own.some(tx => /SEAL/.test(tx)));
    const flightStages = [...new Set(samplesB.filter(x => x.own.some(tx => /SEAL/.test(tx))).map(x => x.stage))];
    const sealLaunchedMs = sealFlight ? sealFlight.now - t.aLaunchKey : null;
    c.ok('A completed a strong ordinary spell: its packet is in flight before A broke its own ward', Boolean(launchSample), launchSample ? `power ${card.dmg}; ${JSON.stringify(launchSample.pk)} ${launchSample.observed ?? 'in a sample'}` : 'no packet seen');
    c.ok('A broke its own ward (49 + 1 wrong keys): Spirit 0, "Your ward is broken. Defend and wait."', brokenIdx >= 0 && samplesA[brokenIdx].spirit === 0 && /Your ward is broken/.test(await A.page.locator('[data-ward-broken]').innerText()), brokenIdx >= 0 ? `${t.aBrokenSeen - t.aLaunchKey} ms after the spell was completed` : '');
    c.ok('A existing strong packet persists after the ward break and keeps travelling (position increases over 3+ samples)', persists, JSON.stringify(samplesA.slice(Math.max(0, brokenIdx), brokenIdx + 4).map(x => x.pk[0]?.pos)));
    c.ok('B final seal opened only after A self-break', t.bFinalSeen >= t.aBreakKey, `${t.bFinalSeen - t.aBreakKey} ms after the wrong key`);
    c.ok('B launched its seal inside A packet flight (under 2.8 s after A launch)', sealLaunchedMs !== null && sealLaunchedMs < 2800, `${sealLaunchedMs} ms after A's launch key (engine run: about 1540)`);
    c.ok('B own seal is visibly in flight on B lane (SEAL packet)', Boolean(sealFlight), flightStages.join(','));
    c.ok('v3: B (ward intact, the living caster) keeps a normal hand while its own seal flies (stage choose or cast, never a typing lock)', flightStages.length > 0 && flightStages.every(st => st === 'choose' || st === 'cast'), flightStages.join(','));
    const clashSeen = samplesB.some(x => x.clash);
    c.ok('the seal and the strong packet clashed in mid-air (CLASH shown on B)', clashSeen);
    c.ok('B sees the counter and a clear recast: own SEAL packet -> CLASH -> SEAL gone -> final stage with the seal text and nothing typed', Boolean(recast) && Boolean(recast.inc?.text), JSON.stringify(seq));
    console.log(`INFO  recast: B's strip at the recast reads "${seq.strip}" (the "countered" line can be replaced in the same engine step)`);
    // Phase 4 (B): wait for A packet to be gone (it lands on B for power - 5), then type the seal again.
    await until(async () => { const r = await read(B); return r.spirit < 100 && r.lanePackets.every(p => p.from !== 'b'); }, 6000, 'A packet landed on B');
    const landed = await read(B);
    c.ok('the countered packet carried on with power minus 5 and landed on B (clash rule)', landed.spirit === 100 - (card.dmg - 5), `B ${landed.spirit}, A card ${card.dmg}`);
    t.recastTypeStart = Date.now();
    await typeLive(B, 34, 8000);
    t.recastTyped = Date.now();
    await Promise.all([waitScreen(A, 'ended', 8000), waitScreen(B, 'ended', 8000)]);
    await Promise.all([passDuelFinale(B, 'won', 'recast'), passDuelFinale(A, 'lost', 'recast')]);
    c.ok('the recast seal arrived once the lane was clear: B won, A lost, reason final seal', (await B.page.locator('[data-duel-result]').getAttribute('data-duel-result')) === 'won' && (await A.page.locator('[data-duel-result]').getAttribute('data-duel-result')) === 'lost' && (await B.page.locator('[data-duel-reason]').getAttribute('data-duel-reason')) === 'seal');
    const accB = (await B.page.locator('[data-stat-you]').first().innerText()).trim();
    const misB = (await B.page.locator('[data-stat-you]').nth(1).innerText()).trim();
    c.ok('B typed with 100% accuracy and 0 mistakes (A accuracy is irrelevant)', accB === '100%' && misB === '0', `${accB} / ${misB}`);
    await shot(B.page, 'duel-20-recast-result-B');
    sampling = false;
    // frame rate per client: never more than 30 frames in any one second
    for (const rec of sockets) {
      let maxPerSec = 0;
      for (let i = 0, j = 0; i < rec.times.length; i++) { while (rec.times[i] - rec.times[j] >= 1000) j++; maxPerSec = Math.max(maxPerSec, i - j + 1); }
      c.ok(`client ${rec.label}: at most 30 frames in any second (the server limit)`, maxPerSec <= 30, `${maxPerSec} peak, ${rec.times.length} frames`);
    }
    c.ok('timeline recorded', true, JSON.stringify({ aLaunchToBreakKeyMs: t.aBreakKey - t.aLaunchKey, aLaunchToSealLaunchMs: sealLaunchedMs, aLaunchToCounterVisibleMs: t.recastSeen - t.aLaunchKey, recastTypedMs: t.recastTyped - t.recastTypeStart }));
  }

  // ---------------------------------------------------------------- privacy over the wire and on disk
  const sent = sockets.flatMap(s => s.sent.map(p => ({ label: s.label, p })));
  const recv = sockets.flatMap(s => s.received.map(p => ({ label: s.label, p })));
  const parsed = sent.map(x => JSON.parse(x.p));
  const types = new Set(parsed.map(m => m.t));
  c.ok('the clients sent only create, join, ready, intent and leave', [...types].every(t => ['create', 'join', 'ready', 'intent', 'leave'].includes(t)), [...types].join(','));
  const lobby = parsed.filter(m => m.t === 'create' || m.t === 'join');
  c.ok('create and join carry only name and appearance enums', lobby.length >= (MODE === 'core' ? 3 : 2) && lobby.every(m => Object.keys(m).every(k => ['t', 'code', 'name', 'look'].includes(k)) && Object.keys(m.look).length === 10 && Object.keys(m.look).every(k => ['avatarMode', 'build', 'gear', 'hairColor', 'hairStyle', 'height', 'portrait', 'robe', 'skin', 'staff'].includes(k)) && Object.values(m.look).every(v => typeof v === 'string' && /^[a-z]+$/i.test(v))));
  if (MODE === 'core') {
    const fromA = parsed.find(m => m.t === 'create');
    const fromB = parsed.find(m => m.t === 'join');
    c.ok('v7 fixed hero: both players send the seat name and the painted Ember look, whatever their old saves held', fromA?.name === 'East Wayfarer' && fromB?.name === 'West Wayfarer' && [fromA, fromB].every(m => m?.look?.avatarMode === 'painted' && m.look.portrait === 'ember'), JSON.stringify({ a: fromA && { name: fromA.name, look: fromA.look }, b: fromB && { name: fromB.name, look: fromB.look } }));
    const startLooks = sockets.flatMap(sk => sk.received).map(f => { try { return JSON.parse(f); } catch { return null; } }).find(m => m?.t === 'start')?.looks;
    c.ok('v7 fixed hero: the server echoes the same validated Ember look for both seats in the start frame', !!startLooks && Object.values(startLooks).length === 2 && Object.values(startLooks).every(l => l.avatarMode === 'painted' && l.portrait === 'ember'), JSON.stringify(startLooks));
  }
  const intents = parsed.filter(m => m.t === 'intent');
  // Split (v5) so a failure says which part failed: the payload shape (privacy) and the amount of real play recorded.
  const badKeys = [...new Set(intents.flatMap(m => Object.keys(m).filter(k => !['t', 'seq', 'kind', 'key', 'n'].includes(k))))];
  c.ok('intents carry only seq, kind and key/choice (no side, damage, Spirit or time)', intents.length > 0 && badKeys.length === 0, `${intents.length} intents; other keys: ${badKeys.join(',') || 'none'}`);
  c.ok('enough real play went over the wire to make that payload check meaningful', MODE === 'phone' ? intents.some(m => m.kind === 'choose') : intents.length > (MODE === 'core' ? 200 : 20), `${intents.length} intents`);
  const all = sent.map(x => x.p).concat(recv.map(x => x.p)).join('\n');
  c.ok('pronouns and bio never appear in any frame sent or received', !all.includes(SECRET_PRONOUNS) && !all.includes(SECRET_BIO) && !/pronoun|"bio"/i.test(all));
  c.ok('all sockets were same-origin /ws', sockets.length >= 2 && sockets.every(s => new URL(s.url).host === new URL(BASE).host && new URL(s.url).pathname === '/ws'), sockets.map(s => s.url).join(' '));
  c.ok('no request left the app origin', external.length === 0, external.join(' '));
  for (const p of players) c.ok(`${p.label}: no page errors`, p.errors.length === 0, p.errors.slice(0, 2).join(' | '));
  c.ok(`the whole run finished inside the ${MODE} budget (${BUDGET_MS / 1000} s)`, Date.now() - T0 < BUDGET_MS, `${Math.round((Date.now() - T0) / 1000)} s`);
} catch (e) {
  c.ok('the duel run completed without an exception', false, String(e?.stack ?? e).slice(0, 1500));
}
await finish(0);
