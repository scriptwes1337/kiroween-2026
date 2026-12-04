// Keyboard, focus, blur, held-key and Back checks. Real DOM clicks, real keyboard events, the public ?seed= aid only.
// Nothing here edits app state. Spec text used: REQ-INP-01..05, REQ-FLW-03, REQ-FLW-06/07/08, REQ-INS-03/04, REQ-CIN-02
// (.kiro/specs/midnight-shelter-rebuild/requirements.md).
//
// How a REAL window blur is produced (verified in every run by document.hasFocus() and a blur event listener):
//   Playwright keeps focus emulation on, so a second tab never takes focus by itself. Here the script opens a second
//   page, turns focus emulation OFF for both pages (CDP Emulation.setFocusEmulationEnabled) and calls bringToFront()
//   on the second page. Chrome then really blurs the app page: window 'blur' fires and document.hasFocus() is false.
//   To return: focus emulation back ON and bringToFront() on the app page; 'focus' fires and hasFocus() is true.
//   `visibilitychange` to hidden could NOT be produced in headless Chrome (visibilityState stays 'visible' for a
//   backgrounded tab and for a minimised window); that path is reported as NOT REACHED, never as a pass.
import { launch, Checks, shot, sleep, realWait, BASE } from './lib/chrome.mjs';
import { chromium } from 'playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readState, waitScreen } from './lib/bot.mjs';
import { passOpening } from './lib/journey.mjs';
import { startPractice, meters, dismissHint } from './lib/practice.mjs';

// ---- bounded-run harness (same block in layout, keyboard-focus, privacy and feedback) -------------------------------
// Global wall-clock limit (env QA_MAX_MS, default 150000 ms). On timeout, SIGINT, SIGTERM, an uncaught exception or an
// unhandled rejection the partial result is saved as a FAILURE, every browser this script opened is closed (only those),
// and the process exits (124/130/143/1). Pages get a 10 s default action timeout so a failed locator cannot hang.
const QA_MAX_MS = Number(process.env.QA_MAX_MS ?? 150000);
const c = new Checks('keyboard-focus', QA_MAX_MS + 30000);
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
const T0 = Date.now();
const notReached = [];
const log = msg => console.log(`    [${((Date.now() - T0) / 1000).toFixed(1)}s] ${msg}`);
const section = async (name, fn) => { try { await fn(); } catch (e) { c.ok(`${name}: ran to the end without a script error`, false, String(e.message ?? e).split('\n')[0]); } };

// ---------------------------------------------------------------- helpers (read-only observers plus real input)
const info = p => p.evaluate(() => {
  const ds = [...document.querySelectorAll('dialog[open]')];
  const d = ds[0]; const a = document.activeElement;
  const desc = e => e ? `${e.tagName.toLowerCase()}${e.getAttribute('data-action') ? '[' + e.getAttribute('data-action') + ']' : e.getAttribute('aria-label') ? '[' + e.getAttribute('aria-label').slice(0, 20) + ']' : e.type ? '[' + e.type + ']' : ''}${e.hasAttribute('data-typing') ? '[typing]' : ''}` : 'none';
  const shadowSpread = sh => Math.max(0, ...String(sh).split(/,(?![^(]*\))/).filter(s => !/inset/.test(s)).map(s => { const m = s.match(/-?\d+(\.\d+)?px/g); return m && m[3] ? parseFloat(m[3]) : 0; }));
  const cs = a ? getComputedStyle(a) : null;
  const ow = cs && cs.outlineStyle !== 'none' ? parseFloat(cs.outlineWidth) : 0;
  return {
    n: ds.length, names: ds.map(x => x.getAttribute('data-dialog')), inside: Boolean(d && a && d.contains(a)), active: desc(a), typing: Boolean(a?.hasAttribute('data-typing')),
    screen: document.querySelector('[data-screen]')?.getAttribute('data-screen'), href: location.href,
    // position of the focused control among the dialog's focusable controls (two controls can share a description, e.g. two checkboxes)
    idx: d && a ? [...d.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled && e.getClientRects().length).indexOf(a) : -1,
    focusables: d ? [...d.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled && e.getClientRects().length).length : 0,
    ring: cs ? Math.max(ow, cs.boxShadow !== 'none' ? shadowSpread(cs.boxShadow) : 0) : 0, fv: Boolean(a?.matches?.(':focus-visible')),
  };
});
const rafs = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const waitDialog = (p, name, ms = 3000) => p.waitForSelector(`dialog[data-dialog=${name}][open]`, { timeout: ms });
const frozenRead = p => p.evaluate(() => ({ lane: [...document.querySelectorAll('[data-packet]')].map(e => e.getAttribute('data-pos')).join(','), cast: document.querySelector('[role=meter][aria-label="Rival casting"]')?.getAttribute('aria-valuenow') ?? null }));

/** Tab (or Shift+Tab) more times than there are controls. Returns where focus went. */
async function cycle(p, dir) {
  const key = dir === 'fwd' ? 'Tab' : 'Shift+Tab';
  const i0 = await info(p);
  const n = i0.focusables + 3; const seen = []; const ids = []; const outside = []; const pageOutside = []; const rings = [];
  for (let i = 0; i < n; i++) {
    await p.keyboard.press(key);
    const x = await info(p);
    seen.push(x.active);
    if (x.inside && x.idx >= 0) ids.push(x.idx);
    if (!x.inside) outside.push(`${i + 1}:${x.active}`);
    if (!x.inside) { x.active !== 'body' && pageOutside.push(`${i + 1}:${x.active}`); }
    if (x.inside && x.active !== 'none') rings.push({ a: x.active, ring: x.ring, fv: x.fv });
  }
  return { n, seen, outside, pageOutside, rings, focusables: i0.focusables, distinct: new Set(ids).size };
}
function cycleChecks(label, fwd, back) {
  c.ok(`${label}: Tab x${fwd.n} never leaves the dialog`, fwd.outside.length === 0, fwd.outside.length ? `focus left the dialog at press ${fwd.outside.join(', ')}; order ${fwd.seen.join(' > ')}` : fwd.seen.join(' > '));
  c.ok(`${label}: Shift+Tab x${back.n} never leaves the dialog`, back.outside.length === 0, back.outside.length ? `focus left the dialog at press ${back.outside.join(', ')}; order ${back.seen.join(' > ')}` : back.seen.join(' > '));
  c.ok(`${label}: Tab / Shift+Tab never reach an element of the page behind the dialog (background is inert)`, fwd.pageOutside.length === 0 && back.pageOutside.length === 0, `${fwd.pageOutside.concat(back.pageOutside).join(', ') || 'none'} (body = focus left the page document for the browser UI)`);
  c.ok(`${label}: Tab reaches every control (${fwd.focusables}) inside the dialog`, fwd.distinct >= fwd.focusables, `${fwd.distinct} distinct of ${fwd.focusables}`);
}
/** Types one real character into the battle and checks it appears in the page (data-typed / ghost name progress). */
async function typeProbe(p) {
  // Bounded at 4 s: long enough to wait out a curse or jinx telegraph (1 s) or a memory study (3 s), never open-ended.
  const until = Date.now() + 4000; let last = '';
  while (Date.now() < until && !qaCancelled()) {
    const s = await readState(p);
    last = `screen ${s.screen} dialog ${s.dialog} stage ${s.stage} curse ${s.curse ? s.curse.kind + '/' + s.curse.phase : 'none'} jinx ${s.jinx}`;
    if (s.screen !== 'battle' || s.dialog) return { ok: false, detail: `not typeable: ${last}` };
    if ((s.curse && s.curse.phase !== 'active') || s.jinx || s.stage === 'memory-study') { await sleep(150); continue; }
    if (s.curse) {
      const c0 = s.curse;
      if (c0.kind === 'swarm') {
        const g = c0.ghosts.find(x => !x.done); if (!g) return { ok: false, detail: 'no open ghost' };
        await p.keyboard.press(g.n[0]); await sleep(80);
        const t = (await readState(p)).curse; return { ok: Boolean(t) && (t.typed.length > 0 || t.ghosts.some((x, i) => x.done && !c0.ghosts[i]?.done)), detail: `ghost "${g.n}" typed "${t?.typed}"` };
      }
      if (c0.kind === 'bones' || c0.kind === 'storm') {
        await p.keyboard.press(c0.keys[c0.index]); await sleep(80);
        const t = (await readState(p)).curse; return { ok: !t || t.index === c0.index + 1, detail: `${c0.kind} pressed "${c0.keys[c0.index]}", index ${c0.index} -> ${t ? t.index : 'cleared'}` };
      }
      if (c0.wrong) { await p.keyboard.press('Backspace'); await sleep(60); continue; }
      const word = c0.kind === 'mirror' ? [...c0.word].reverse().join('') : c0.word;
      const ch = word[c0.typed.length]; await p.keyboard.press(ch); await sleep(80);
      const t = (await readState(p)).curse; return { ok: !t || t.typed.length === c0.typed.length + 1, detail: `${c0.kind} pressed "${ch}", typed "${c0.typed}" -> "${t?.typed ?? '(cleared)'}"` };
    }
    if (s.stage === 'choose') { await p.keyboard.press('1'); await sleep(200); continue; }
    if (s.stage === 'memory-ready') { await p.keyboard.press('Enter'); await sleep(200); continue; }
    if ((s.stage === 'cast' || s.stage === 'final' || s.stage === 'memory-hidden') && (s.inc || s.mem)) {
      const cur = s.inc ?? s.mem;
      if (cur.wrong) { await p.keyboard.press('Backspace'); await sleep(60); continue; }
      if (s.inc) {
        const ch = s.inc.text[s.inc.typed.length]; await p.keyboard.press(ch); await sleep(80);
        const t = (await readState(p)).inc; return { ok: Boolean(t) && t.typed.length === s.inc.typed.length + 1 && !t.wrong, detail: `pressed "${ch}", typed "${s.inc.typed}" -> "${t?.typed}" wrong "${t?.wrong}"` };
      }
      // memory recall: any key is a real attempt; a correct or wrong key both show up in the page (typed or wrong text)
      await p.keyboard.press('e'); await sleep(80);
      const t = (await readState(p)).mem; return { ok: Boolean(t) && (t.typed.length + t.wrong.length) > (s.mem.typed.length + s.mem.wrong.length), detail: `memory typed "${s.mem.typed}"+"${s.mem.wrong}" -> "${t?.typed}"+"${t?.wrong}"` };
    }
    await sleep(150);
  }
  return { ok: false, detail: `could not reach a typeable state within 4 s (last: ${last})` };
}
const closedToTyping = async (p, label) => {
  await rafs(p);
  const x = await info(p);
  c.ok(`${label}: after closing, no dialog is open and focus is the typing field within 2 frames`, x.n === 0 && x.typing, `dialogs ${x.names.join(',') || 'none'}, active ${x.active}`);
  const t = await typeProbe(p);
  c.ok(`${label}: typing works again (a real key shows up in the page)`, t.ok, t.detail);
};
async function openPauseWithEscape(p) { await p.keyboard.press('Escape'); await waitDialog(p, 'pause'); await sleep(470); }

/** Records every distinct data-screen the page shows (passive MutationObserver; it changes nothing). */
const installScreenLog = p => p.evaluate(() => {
  const read = () => document.querySelector('[data-screen]')?.getAttribute('data-screen') ?? '-';
  window.__seq = [read()];
  new MutationObserver(() => { const s = read(); if (window.__seq[window.__seq.length - 1] !== s) window.__seq.push(s); }).observe(document.documentElement, { attributes: true, subtree: true, childList: true, attributeFilter: ['data-screen'] });
});
const seqOf = p => p.evaluate(() => window.__seq.slice());
const screenOf = p => p.evaluate(() => document.querySelector('[data-screen]')?.getAttribute('data-screen'));
async function holdEnter(p, ms, step = 50) {
  await p.keyboard.down('Enter');
  const t = Date.now();
  while (Date.now() - t < ms && !qaCancelled()) { await realWait(step); await p.keyboard.down('Enter'); }
  await p.keyboard.up('Enter');
}
const line = p => p.locator('[data-scene]').getAttribute('data-line').then(Number);

// ---------------------------------------------------------------- 1. modals: focus trap and restore
const h = await track();
const p = h.page;
await section('1-pause', async () => {
  await startPractice(p, { rival: 'miso', wpm: 60, seed: 11 });
  await dismissHint(p);
  await p.keyboard.press('Escape');
  await waitDialog(p, 'pause');
  await sleep(100);
  await p.keyboard.press('Escape'); await sleep(120);
  c.ok('1 pause: a second Escape within 400 ms of opening does not close it (REQ-FLW-03 guard)', (await p.locator('dialog[data-dialog=pause][open]').count()) === 1, 'dialog closed by the early Escape');
  await sleep(400);
  let x = await info(p);
  c.ok('1 pause: exactly one dialog is open', x.n === 1, x.names.join(','));
  c.ok('1 pause: focus is inside the dialog, on Resume', x.inside && x.active === 'button[resume]', x.active);
  await shot(p, 'kbfocus-1-pause');
  const f = await cycle(p, 'fwd'); const b = await cycle(p, 'back');
  cycleChecks('1 pause', f, b);
  const thin = [...f.rings, ...b.rings].filter(r => r.ring < 2 || !r.fv);
  c.ok('1 pause: every dialog control shows a visible focus ring >= 2 px when reached by Tab', thin.length === 0 && f.rings.length > 0, thin.length ? thin.map(r => `${r.a} ring ${r.ring}px focus-visible ${r.fv}`).join('; ') : `${f.rings.length} stops`);
  // Land on Resume again, then Escape closes (>400 ms since open).
  await p.locator('[data-action=resume]').focus();
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog[open]', { state: 'detached', timeout: 2000 }).catch(() => undefined);
  await closedToTyping(p, '1 pause Escape');
  // Reopen, resume with Enter on the focused Resume button.
  await openPauseWithEscape(p);
  x = await info(p);
  await p.keyboard.press('Enter');
  await p.waitForSelector('dialog[open]', { state: 'detached', timeout: 2000 }).catch(() => undefined);
  c.ok('1 pause: Enter on the focused Resume closes it (focus started on Resume)', (await info(p)).n === 0, `focus before Enter: ${x.active}`);
  await closedToTyping(p, '1 pause Enter');
});

await section('1-settings', async () => {
  await startPractice(p, { rival: 'miso', wpm: 60, seed: 11 });
  await dismissHint(p);
  await p.locator('[data-action=settings]').click();
  await waitDialog(p, 'settings');
  await sleep(450);
  let x = await info(p);
  c.ok('1 settings: only the Settings dialog is open (no stacked pause dialog)', x.n === 1 && x.names[0] === 'settings', x.names.join(','));
  c.ok('1 settings: focus is inside the dialog', x.inside, x.active);
  await shot(p, 'kbfocus-1-settings');
  const f = await cycle(p, 'fwd'); const b = await cycle(p, 'back');
  cycleChecks('1 settings', f, b);
  await p.locator('[data-action=close-settings]').focus();
  await p.keyboard.press('Escape');
  await sleep(150);
  x = await info(p);
  log(`after Escape in settings: dialogs ${x.names.join(',') || 'none'} active ${x.active}`);
  c.ok('1 settings: Escape closes Settings and leaves exactly one dialog (the battle pause) with focus inside it', x.n === 1 && x.names[0] === 'pause' && x.inside, `dialogs ${x.names.join(',') || 'none'}, focus ${x.active}, inside ${x.inside}`);
  if (x.names[0] === 'pause') { await sleep(450); await p.locator('[data-action=resume]').click(); }
  await closedToTyping(p, '1 settings');
});

await section('1-quit', async () => {
  await startPractice(p, { rival: 'miso', wpm: 60, seed: 11 });
  await dismissHint(p);
  await openPauseWithEscape(p);
  await p.locator('[data-action=leave]').click();
  await waitDialog(p, 'quit');
  await sleep(470);
  let x = await info(p);
  c.ok('1 quit: only the quit dialog is open', x.n === 1 && x.names[0] === 'quit', x.names.join(','));
  c.ok('1 quit: focus is inside it, on "Stay and fight" (the safe choice)', x.inside && x.active === 'button[stay]', x.active);
  await shot(p, 'kbfocus-1-quit');
  const f = await cycle(p, 'fwd'); const b = await cycle(p, 'back');
  cycleChecks('1 quit', f, b);
  await p.locator('[data-action=stay]').focus();
  await p.keyboard.press('Escape');
  await sleep(200);
  x = await info(p);
  log(`after Escape in quit: screen ${x.screen} dialogs ${x.names.join(',') || 'none'} active ${x.active}`);
  c.ok('1 quit: Escape means stay: back in the battle, quit dialog gone (REQ-FLW-07)', x.screen === 'battle' && !x.names.includes('quit'), `screen ${x.screen}, dialogs ${x.names.join(',') || 'none'}`);
  c.ok('1 quit: at most one dialog open after Escape', x.n <= 1 && (x.n === 0 || x.inside), `dialogs ${x.names.join(',') || 'none'}, focus ${x.active}`);
  if (x.names[0] === 'pause') { await sleep(450); await p.locator('[data-action=resume]').click(); }
  await closedToTyping(p, '1 quit');
});

await section('1-hint', async () => {
  await startPractice(p, { rival: 'moth', wpm: 150, seed: 1 });
  const t0 = Date.now();
  try { await waitDialog(p, 'hint', 30000); } catch { c.ok('1 hint: a first-occurrence hint opened within 30 s (Practice moth 150 WPM seed 1, idle)', false, 'no hint dialog'); return; }
  log(`hint opened after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await p.evaluate(() => { window.__ev = []; addEventListener('blur', () => window.__ev.push('blur')); });
  await sleep(470);
  let x = await info(p);
  c.ok('1 hint: only one dialog is open and focus is inside it on "Got it"', x.n === 1 && x.inside && x.active === 'button[hint-ok]', `${x.names.join(',')} focus ${x.active}`);
  await shot(p, 'kbfocus-1-hint');
  const f = await cycle(p, 'fwd'); const b = await cycle(p, 'back');
  cycleChecks('1 hint', f, b);
  await p.locator('[data-action=hint-ok]').focus();
  await p.keyboard.press('Escape'); await sleep(200);
  x = await info(p);
  c.ok('1 hint: Escape does not dismiss the blocking hint and opens no second dialog (REQ-INS-03/04)', x.n === 1 && x.names[0] === 'hint', `dialogs ${x.names.join(',') || 'none'}`);
  log(`window events during the hint test: ${JSON.stringify(await p.evaluate(() => window.__ev))}`);
  await p.locator('[data-action=hint-ok]').click();
  await p.waitForSelector('dialog[open]', { state: 'detached', timeout: 2000 }).catch(() => undefined);
  const lateDialog = await info(p);
  if (lateDialog.names[0] === 'pause') log(`a pause dialog opened by itself during the hint test (window blur events: ${await p.evaluate(() => window.__ev.filter(e => e === 'blur').length)})`);
  c.ok('1 hint: closing the hint leaves no stray pause dialog (nothing paused it behind the hint)', lateDialog.n === 0, `dialogs ${lateDialog.names.join(',') || 'none'}; window blur events seen: ${await p.evaluate(() => window.__ev.filter(e => e === 'blur').length)}`);
  if (lateDialog.names[0] === 'pause') { await sleep(450); await p.locator('[data-action=resume]').click(); }
  await closedToTyping(p, '1 hint');
});

// ---------------------------------------------------------------- 2. real blur pause
let headlessBlur = null; // null = not attempted, true = real blur observed, false = headless could not blur
const hb = await track(); // own browser: earlier Tab-out-of-page tests leave Chrome's focus state such that bringToFront no longer blurs
await section('2-blur', async () => {
  const p = hb.page; const h = hb;
  await startPractice(p, { rival: 'miso', wpm: 90, seed: 11 });
  await dismissHint(p);
  await p.evaluate(() => { window.__ev = []; addEventListener('blur', () => window.__ev.push('blur')); addEventListener('focus', () => window.__ev.push('focus')); document.addEventListener('visibilitychange', () => window.__ev.push(`vis:${document.visibilityState}`)); });
  const a1 = await frozenRead(p); await sleep(900); const a2 = await frozenRead(p);
  c.ok('2 blur: control: the running battle moves (lane/rival-cast change over 0.9 s), so a freeze check means something', JSON.stringify(a1) !== JSON.stringify(a2), `${JSON.stringify(a1)} -> ${JSON.stringify(a2)}`);
  const cdpP = await h.ctx.newCDPSession(p);
  const other = await h.ctx.newPage(); await other.goto('about:blank');
  const cdpO = await h.ctx.newCDPSession(other);
  await cdpO.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  await cdpP.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  await other.bringToFront();
  await p.waitForFunction(() => !document.hasFocus(), null, { timeout: 3000 }).catch(() => undefined);
  const st = await p.evaluate(() => ({ focus: document.hasFocus(), vis: document.visibilityState, ev: window.__ev.slice() }));
  const reallyBlurred = st.focus === false && st.ev.includes('blur');
  headlessBlur = reallyBlurred;
  log(`headless blur state: ${JSON.stringify(st)}`);
  if (!reallyBlurred) {
    // Harness/platform capability, NOT an app verdict. The headful isolated-profile probe (section 2b) tries again; if that
    // cannot blur either, the run reports the blur path as UNVERIFIED (see the verdict item after 2b).
    log('headless bringToFront did not blur the page (hasFocus() true or no blur event); no pause/freeze observation is made from this attempt');
    await other.close().catch(() => undefined);
    return;
  }
  c.ok('2 blur (headless): the browser really blurred the app page (document.hasFocus() false and a window blur event fired)', true, JSON.stringify(st));
  await sleep(300);
  const x = await info(p);
  c.ok('2 blur: window blur opens the pause dialog (REQ-INP-05), exactly one dialog', x.n === 1 && x.names[0] === 'pause', `dialogs ${x.names.join(',') || 'none'}`);
  await shot(p, 'kbfocus-2-blur-paused');
  const f1 = await frozenRead(p); await realWait(1000); const f2 = await frozenRead(p);
  c.ok('2 blur: lane packets and rival-cast meter are frozen for 1 s while blurred', JSON.stringify(f1) === JSON.stringify(f2), `${JSON.stringify(f1)} -> ${JSON.stringify(f2)}`);
  await cdpO.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdpP.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await p.bringToFront();
  await p.waitForFunction(() => document.hasFocus(), null, { timeout: 3000 }).catch(() => undefined);
  const back = await p.evaluate(() => ({ focus: document.hasFocus(), ev: window.__ev.slice() }));
  c.ok('2 blur: focus really returned (hasFocus true, focus event fired)', back.focus && back.ev.includes('focus'), JSON.stringify(back));
  await other.close();
  await sleep(700);
  const r1 = await frozenRead(p); await sleep(700); const r2 = await frozenRead(p);
  const y = await info(p);
  c.ok('2 blur: returning to the window does NOT auto-resume (dialog still open, battle still frozen)', y.n === 1 && y.names[0] === 'pause' && JSON.stringify(r1) === JSON.stringify(r2), `dialogs ${y.names.join(',') || 'none'}; ${JSON.stringify(r1)} -> ${JSON.stringify(r2)}`);
  c.ok('2 blur: after return, focus is inside the pause dialog', y.inside, y.active);
  await shot(p, 'kbfocus-2-blur-returned');
  await p.keyboard.press('Enter');
  await p.waitForSelector('dialog[open]', { state: 'detached', timeout: 2000 }).catch(() => undefined);
  await closedToTyping(p, '2 blur Resume');
  const m1 = await frozenRead(p); await sleep(700); const m2 = await frozenRead(p);
  c.ok('2 blur: after Resume the battle runs again', JSON.stringify(m1) !== JSON.stringify(m2), `${JSON.stringify(m1)} -> ${JSON.stringify(m2)}`);
});
// ---------------------------------------------------------------- 2b. REAL blur / hidden tab in a HEADFUL Chrome with an isolated profile
// Runs only when the headless attempt could not blur (or QA_FORCE_HEADFUL=1). A dedicated Playwright-launched Chrome with a
// temporary user-data-dir (never the user's profile), real tab activation (CDP focus emulation OFF + bringToFront), trusted
// events only (event.isTrusted), closed in finally. QA_NO_HEADFUL=1 skips it (reported as 'skipped', never as a pass).
const blurProbe = { headless: headlessBlur === true ? 'blurred' : 'no-blur', headful: 'not-run', visibilityHidden: 'not-run' };
await section('2b-blur-headful', async () => {
  if (headlessBlur === true && process.env.QA_FORCE_HEADFUL !== '1') { blurProbe.headful = 'not needed (headless blur worked)'; return; }
  if (process.env.QA_NO_HEADFUL === '1') { blurProbe.headful = 'skipped (QA_NO_HEADFUL=1)'; return; }
  const L = '2b blur (headful, isolated profile)';
  let dir = ''; let ctx = null;
  const handle = { close: async () => { QA_OPEN.delete(handle); if (ctx) await Promise.race([ctx.close().catch(() => undefined), new Promise(r => setTimeout(r, 8000))]); if (dir) { try { rmSync(dir, { recursive: true, force: true }); } catch { /* temp dir */ } } } };
  QA_OPEN.add(handle);
  try {
    dir = mkdtempSync(join(tmpdir(), 'qa-headful-'));
    try {
      ctx = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: false, viewport: { width: 1280, height: 720 }, args: ['--no-first-run', '--no-default-browser-check'] });
    } catch (e) { blurProbe.headful = `error: ${String(e.message ?? e).split('\n')[0].slice(0, 160)}`; log(`headful Chrome could not start: ${blurProbe.headful}`); return; }
    ctx.setDefaultTimeout(10000);
    const p = ctx.pages()[0] ?? await ctx.newPage();
    await startPractice(p, { rival: 'miso', wpm: 90, seed: 11 });
    await dismissHint(p);
    await p.evaluate(() => {
      window.__ev = [];
      const rec = t => e => window.__ev.push({ t, trusted: e.isTrusted, focus: document.hasFocus(), vis: document.visibilityState });
      addEventListener('blur', rec('blur')); addEventListener('focus', rec('focus')); document.addEventListener('visibilitychange', rec('visibilitychange'));
    });
    const a1 = await frozenRead(p); await realWait(900); const a2 = await frozenRead(p);
    c.ok(`${L}: control: the running battle moves, so a freeze check means something`, JSON.stringify(a1) !== JSON.stringify(a2), `${JSON.stringify(a1)} -> ${JSON.stringify(a2)}`);
    const other = await ctx.newPage(); await other.goto('about:blank');
    const cdpP = await ctx.newCDPSession(p); const cdpO = await ctx.newCDPSession(other);
    await cdpO.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await cdpP.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await other.bringToFront();
    await p.waitForFunction(() => !document.hasFocus() || document.visibilityState === 'hidden', null, { timeout: 4000 }).catch(() => undefined);
    const st = await p.evaluate(() => ({ focus: document.hasFocus(), vis: document.visibilityState, ev: window.__ev.slice() }));
    const blurred = st.focus === false && st.ev.some(e => e.t === 'blur' && e.trusted);
    const hidden = st.vis === 'hidden' && st.ev.some(e => e.t === 'visibilitychange' && e.trusted && e.vis === 'hidden');
    blurProbe.headful = blurred || hidden ? 'observed' : 'no-blur';
    blurProbe.visibilityHidden = hidden ? 'observed' : 'not-observed';
    log(`headful blur state: ${JSON.stringify(st)}`);
    if (!blurred && !hidden) { await other.close().catch(() => undefined); return; }
    c.ok(`${L}: a real window blur and/or hidden tab was observed with trusted events (focus ${st.focus}, visibility ${st.vis})`, true, JSON.stringify(st.ev.map(e => `${e.t}${e.trusted ? '' : '(synthetic)'}`)));
    await realWait(400);
    const x = await info(p);
    c.ok(`${L}: blur/hidden opens the pause dialog (REQ-INP-05), exactly one dialog`, x.n === 1 && x.names[0] === 'pause', `dialogs ${x.names.join(',') || 'none'}`);
    const f1 = await frozenRead(p);
    await realWait(1000);
    c.ok(`${L}: nothing advances while away (lane packets and rival-cast meter unchanged for 1 s)`, JSON.stringify(f1) === JSON.stringify(await frozenRead(p)), JSON.stringify(f1));
    await cdpO.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => undefined);
    await cdpP.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => undefined);
    await p.bringToFront();
    await p.waitForFunction(() => document.hasFocus(), null, { timeout: 4000 }).catch(() => undefined);
    const back = await p.evaluate(() => ({ focus: document.hasFocus(), vis: document.visibilityState, ev: window.__ev.slice(-4) }));
    c.ok(`${L}: focus really returned (hasFocus true and a trusted focus/visibility event)`, back.focus && back.ev.some(e => e.trusted && (e.t === 'focus' || (e.t === 'visibilitychange' && e.vis === 'visible'))), JSON.stringify(back));
    await other.close().catch(() => undefined);
    await realWait(700);
    const y = await info(p);
    c.ok(`${L}: returning does NOT auto-resume (pause dialog still open, battle still where it was when it paused)`, y.n === 1 && y.names[0] === 'pause' && JSON.stringify(f1) === JSON.stringify(await frozenRead(p)), `dialogs ${y.names.join(',') || 'none'}`);
    c.ok(`${L}: after return, focus is inside the pause dialog`, y.inside, y.active);
    await p.keyboard.press('Enter');
    await p.waitForSelector('dialog[open]', { state: 'detached', timeout: 2000 }).catch(() => undefined);
    await closedToTyping(p, `${L} Resume`);
    const m1 = await frozenRead(p); await realWait(700); const m2 = await frozenRead(p);
    c.ok(`${L}: after Resume the battle runs again`, JSON.stringify(m1) !== JSON.stringify(m2), `${JSON.stringify(m1)} -> ${JSON.stringify(m2)}`);
    if (hidden) c.ok(`${L}: page lifecycle: visibilityState really became "hidden" with a trusted visibilitychange, and the app paused (REQ-INP-05 hidden path)`, x.n === 1 && x.names[0] === 'pause', `visibilityHidden observed; dialogs ${x.names.join(',')}`);
  } finally {
    await handle.close();
  }
});
const realBlur = headlessBlur === true || blurProbe.headful === 'observed';
c.ok(`2 blur: a REAL window blur or hidden tab was produced and observed (headless: ${blurProbe.headless}; headful isolated-profile probe: ${blurProbe.headful})${realBlur ? '' : ' - UNVERIFIED: harness/platform capability, NOT an app verdict'}`, realBlur, JSON.stringify(blurProbe));
if (!realBlur) notReached.push('2 blur: UNVERIFIED (not an app verdict). Neither headless bringToFront nor the headful isolated-profile probe produced a real blur, so pause-on-blur, freeze, no-auto-resume and resume focus were not observed. A synthetic event is not accepted as proof.');
if (blurProbe.visibilityHidden !== 'observed') notReached.push('2 blur: visibilitychange to hidden UNVERIFIED (not observed; headless Chrome keeps the tab "visible"' + (blurProbe.headful === 'observed' ? ', headful probe saw a blur but not a hidden tab' : '') + ')');
notReached.push('2 blur: duel "you are away" banner is covered by qa/duel, not here');

// ---------------------------------------------------------------- 5. quit dialog guard (held keys)
await section('5-quit-guard', async () => {
  await startPractice(p, { rival: 'miso', wpm: 60, seed: 11 });
  await dismissHint(p);
  await openPauseWithEscape(p);
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
  let x = await info(p);
  c.ok('5 quit guard: two Tab presses from Resume land on "Leave battle"', x.active === 'button[leave]', x.active);
  if (x.active !== 'button[leave]') await p.locator('[data-action=leave]').focus();
  // Hold Enter: down, then repeated keydown (repeat=true) for ~1.2 s, sampling the state each step.
  const samples = [];
  await p.keyboard.down('Enter');
  const t = Date.now();
  while (Date.now() - t < 1200 && !qaCancelled()) { await realWait(60); await p.keyboard.down('Enter'); const s = await info(p); samples.push(`${s.screen}/${s.names.join('+') || '-'}`); }
  await p.keyboard.up('Enter');
  await sleep(100);
  x = await info(p);
  const seen = [...new Set(samples)];
  log(`held Enter on Leave battle, states seen: ${seen.join(' | ')}; final ${x.screen}/${x.names.join('+') || '-'}`);
  c.ok('5 quit guard: held Enter on "Leave battle" opens the quit dialog and the held repeats do not dismiss it', x.names.includes('quit') && seen.every(s => /quit/.test(s) || s === seen[0]), `states: ${seen.join(' | ')}; final ${x.screen}/${x.names.join('+') || '-'}`);
  if (x.names.includes('quit')) {
    await shot(p, 'kbfocus-5-quit-after-held-enter');
    // Held Escape on the quit dialog must not mean "stay" for the first 400 ms or on repeats.
    await sleep(500);
    await p.locator('[data-action=stay]').focus();
    await p.locator('[data-action=stay]').click();
    await sleep(200);
  }
});
await section('5-esc-hold', async () => {
  await startPractice(p, { rival: 'miso', wpm: 60, seed: 11 });
  await dismissHint(p);
  // Hold Escape from the battle: the first press opens pause, the repeats must not close it again.
  const samples = [];
  const t = Date.now();
  await p.keyboard.down('Escape');
  while (Date.now() - t < 1200 && !qaCancelled()) { await realWait(60); await p.keyboard.down('Escape'); const s = await info(p); samples.push(`${Date.now() - t}ms:${s.names.join('+') || '-'}`); }
  await p.keyboard.up('Escape');
  const x = await info(p);
  const seenD = samples.map(s => s.split(':')[1]);
  log(`held Escape in battle: ${samples.filter((s, i) => i === 0 || seenD[i] !== seenD[i - 1]).join(' | ')}`);
  c.ok('5 held Escape: pause opens once and the key repeats do not close it', seenD.every(d => d === 'pause') && x.names[0] === 'pause', `dialogs over time: ${samples.filter((s, i) => i === 0 || seenD[i] !== seenD[i - 1]).join(' | ')}; final ${x.names.join('+') || '-'}`);
  await sleep(300);
  const f1 = await frozenRead(p); await sleep(800); const f2 = await frozenRead(p);
  const y = await info(p);
  c.ok('5 held Escape: the battle is never left frozen with no dialog on screen (no invisible pause)', !(y.n === 0 && JSON.stringify(f1) === JSON.stringify(f2)), `dialogs ${y.names.join('+') || 'none'}, screen ${y.screen}, lane/rival ${JSON.stringify(f1)} -> ${JSON.stringify(f2)}`);
  await shot(p, 'kbfocus-5-held-escape-battle');
});
await section('5-esc-quit', async () => {
  await startPractice(p, { rival: 'miso', wpm: 60, seed: 11 });
  await dismissHint(p);
  await openPauseWithEscape(p);
  await p.locator('[data-action=leave]').click();
  await waitDialog(p, 'quit');
  await sleep(100); // inside the 400 ms guard of the quit dialog
  const qs = [];
  const t2 = Date.now();
  await p.keyboard.down('Escape');
  while (Date.now() - t2 < 1000 && !qaCancelled()) { await realWait(60); await p.keyboard.down('Escape'); const s = await info(p); qs.push(`${Date.now() - t2}ms:${s.screen}/${s.names.join('+') || '-'}`); }
  await p.keyboard.up('Escape');
  const q = await info(p);
  const st = qs.map(s => s.split(':')[1]);
  log(`held Escape on the quit dialog from +100 ms: ${qs.filter((s, i) => i === 0 || st[i] !== st[i - 1]).join(' | ')}`);
  c.ok('5 held Escape: a key pressed 100 ms after the quit dialog opened and then repeating does not dismiss it (REQ-FLW-03)', q.names.includes('quit') && st.every(s => /quit/.test(s)), `states over time: ${qs.filter((s, i) => i === 0 || st[i] !== st[i - 1]).join(' | ')} (quit onEscape sends quit-cancel with hardcoded origin 'key' at BattleScreen.tsx:74)`);
  await sleep(300);
  const y = await info(p);
  c.ok('5 held Escape: the quit screen always has its dialog visible (not an invisible quit state)', !(y.screen === 'quit' && y.n === 0), `screen ${y.screen}, dialogs ${y.names.join('+') || 'none'}, focus ${y.active}`);
  await shot(p, 'kbfocus-5-held-escape-quit');
});

// ---------------------------------------------------------------- 7. browser Back
await section('7-back', async () => {
  await startPractice(p, { rival: 'miso', wpm: 60, seed: 11 });
  await dismissHint(p);
  await sleep(500);
  const origin = new URL(BASE).origin;
  const r = await p.goBack({ timeout: 4000 }).catch(e => `error:${e.message.split('\n')[0]}`);
  await sleep(500);
  let x = await info(p);
  log(`battle + goBack -> ${x.href} screen ${x.screen} dialogs ${x.names.join(',') || 'none'} (goBack returned ${r === null ? 'null' : typeof r === 'string' ? r : 'response'})`);
  c.ok('7 Back in battle: stays on the app origin', x.href.startsWith(origin), x.href);
  c.ok('7 Back in battle: still the battle screen, with the pause dialog open (REQ-FLW-08)', x.screen === 'battle' && x.names.includes('pause'), `url ${x.href}, screen ${x.screen}, dialogs ${x.names.join(',') || 'none'}`);
  await shot(p, 'kbfocus-7-back-in-battle');
  const f1 = await frozenRead(p); await sleep(800); const f2 = await frozenRead(p);
  c.ok('7 Back in battle: the paused battle is frozen', JSON.stringify(f1) === JSON.stringify(f2), `${JSON.stringify(f1)} -> ${JSON.stringify(f2)}`);
  if (x.names.includes('pause')) {
    await p.goBack({ timeout: 4000 }).catch(() => undefined); await sleep(400);
    x = await info(p);
    c.ok('7 Back again in the pause dialog: still on the app origin, still one pause dialog', x.href.startsWith(origin) && x.n === 1 && x.names[0] === 'pause', `${x.href} ${x.screen} ${x.names.join(',')}`);
    await sleep(470); await p.locator('[data-action=resume]').click();
    await closedToTyping(p, '7 Back then Resume');
  }
  // Non-battle screens.
  await p.goto(`${BASE}/?seed=11`); await p.waitForSelector('[data-action=begin],[data-action=practice]');
  const probes = [];
  for (let i = 0; i < 3; i++) { await p.goBack({ timeout: 3000 }).catch(() => undefined); await sleep(250); const y = await info(p); probes.push(`${y.href}#${y.screen}`); }
  c.ok('7 Back on the title (3 presses): never leaves the app, still shows the title', probes.every(u => u.startsWith(origin) && /#title$/.test(u)), probes.join(' | '));
  await p.locator('[data-action=practice]').click(); await waitScreen(p, 'practice');
  await p.goBack({ timeout: 3000 }).catch(() => undefined); await sleep(300);
  x = await info(p);
  c.ok('7 Back on the Practice setup: stays on the app origin and shows an app screen', x.href.startsWith(origin) && Boolean(x.screen), `${x.href} ${x.screen}`);
});

// ---------------------------------------------------------------- 8. title focus and rings (fresh profile)
const h8 = await track();
await section('8-title-focus', async () => {
  const q = h8.page;
  await q.goto(BASE); await q.waitForSelector('[data-action=begin]');
  let x = await info(q);
  c.ok('8 title: "Begin the story" has focus on load', x.active === 'button[begin]', x.active);
  const order = await q.evaluate(() => [...document.querySelectorAll('button,a[href],input,select,[tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled && e.getClientRects().length).map(e => e.getAttribute('data-action') ?? e.tagName.toLowerCase()));
  log(`title tab order (DOM): ${order.join(' > ')}`);
  c.ok('8 title: Begin is the first primary control in tab order', order.indexOf('begin') >= 0 && order.slice(0, order.indexOf('begin')).every(a => ['sound', 'settings'].includes(a)), order.join(' > '));
  const rings = []; const stops = [];
  for (let i = 0; i < order.length + 1; i++) { await q.keyboard.press('Tab'); const y = await info(q); stops.push(y.active); rings.push({ a: y.active, ring: y.ring, fv: y.fv }); }
  await shot(q, 'kbfocus-8-title-focus');
  const thin = rings.filter(r => r.a !== 'none' && r.a !== 'body' && (r.ring < 2 || !r.fv));
  c.ok('8 title: every control reached by Tab shows a focus ring >= 2 px (outline or box-shadow spread) and matches :focus-visible', thin.length === 0 && new Set(stops.filter(x => x !== 'body')).size >= order.length, thin.length ? thin.map(r => `${r.a} ring ${r.ring}px fv ${r.fv}`).join('; ') : `${new Set(stops).size} stops: ${[...new Set(stops)].join(' > ')}`);
});

// ---------------------------------------------------------------- 4 and 3. rapid Enter and held Enter (fresh profile)
await section('3-4-enter-guards', async () => {
  const q = h8.page;
  await q.goto(BASE); await q.waitForSelector('[data-action=begin]');
  await installScreenLog(q);
  await sleep(300);
  await holdEnter(q, 1500);
  const wiz = await screenOf(q);
  let seq = await seqOf(q);
  c.ok('3 title: holding Enter for 1.5 s visits at most one new screen (REQ-FLW-03)', seq.length <= 2 && wiz === 'opening', `screens seen: ${seq.join(' > ')}`);
  const tClick = Date.now();
  await passOpening(q);
  await waitScreen(q, 'cinematic', 3000).catch(() => undefined);
  c.ok('3 title: a click on the primary control straight after the keyboard transition works (not delayed or dropped)', (await screenOf(q)) === 'cinematic', `${Date.now() - tClick} ms, screen ${await screenOf(q)}`);
  // 4: rapid double Enter in a three-line cinematic.
  await q.waitForSelector('[data-scene]');
  await sleep(500);
  const l0 = await line(q);
  const total = Number(await q.locator('[data-scene]').getAttribute('data-lines'));
  await q.keyboard.press('Enter'); await realWait(100); await q.keyboard.press('Enter');
  await sleep(150);
  const l1 = (await screenOf(q)) === 'cinematic' ? await line(q) : 'left';
  c.ok('4 cinematic: two distinct Enter presses 100 ms apart advance exactly one line (REQ-FLW-03 400 ms guard)', l1 === l0 + 1, `line ${l0} -> ${l1} of ${total}`);
  if (l1 === l0 + 1 && (await screenOf(q)) === 'cinematic') {
    await shot(q, 'kbfocus-4-cinematic-line');
    await sleep(500);
    const m0 = await line(q);
    await installScreenLog(q);
    await holdEnter(q, 1500);
    const sc = await screenOf(q);
    const m1 = sc === 'cinematic' ? await line(q) : 'left';
    seq = await seqOf(q);
    c.ok('3 cinematic: holding Enter for 1.5 s advances at most one line and does not run through the scene', sc === 'cinematic' ? m1 - m0 <= 1 : seq.length <= 2, `line ${m0} -> ${m1} of ${total}, screens ${seq.join(' > ')}`);
  } else {
    c.ok('3 cinematic: holding Enter advances at most one line', false, 'not run: the double-Enter check already left the expected line');
  }
});

// ---------------------------------------------------------------- 3 (result) and 6: loss, no auto loops, click after key transition
const h3 = await track();
async function spamUntilLoss(q, maxMs = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs && !qaCancelled()) {
    const s = await readState(q);
    if (s.screen !== 'battle') return s.screen;
    if (s.dialog === 'hint') { await sleep(450); await q.locator('[data-action=hint-ok]').click().catch(() => undefined); continue; }
    if (s.dialog) { await sleep(60); continue; }
    if (s.curse) { if (s.curse.phase === 'active') await q.keyboard.press('x'); else await sleep(30); await sleep(10); continue; }
    if (s.stage === 'choose') { await q.keyboard.press('1'); await sleep(30); continue; }
    if (s.stage === 'memory-ready') { await q.keyboard.press('Enter'); await sleep(50); continue; }
    if ((s.stage === 'cast' || s.stage === 'final' || s.stage === 'memory-hidden') && (s.inc || s.mem)) {
      const wrong = (s.inc?.wrong ?? s.mem?.wrong ?? '').length;
      if (wrong >= 7) { for (let i = 0; i < wrong; i++) await q.keyboard.press('Backspace'); } else await q.keyboard.press('#');
      await sleep(8); continue;
    }
    await sleep(25);
  }
  return 'timeout';
}
await section('3-6-loss', async () => {
  const q = h3.page;
  await startPractice(q, { rival: 'miso', wpm: 90, seed: 11 });
  const where = await spamUntilLoss(q);
  // The loss was just seen. Keys that were "still in flight": Enter, Space, a letter, a held Enter, all inside 400 ms.
  const tLoss = Date.now();
  const inflight = [];
  await q.keyboard.press('Enter'); inflight.push(await screenOf(q));
  await realWait(60); await q.keyboard.press(' '); inflight.push(await screenOf(q));
  await realWait(60); await q.keyboard.press('x'); inflight.push(await screenOf(q));
  await q.keyboard.down('Enter'); await realWait(60); await q.keyboard.down('Enter'); await realWait(60); await q.keyboard.down('Enter');
  const elapsed = Date.now() - tLoss;
  inflight.push(await screenOf(q)); await q.keyboard.up('Enter');
  log(`loss -> ${where}; in-flight keys over ${elapsed} ms saw screens: ${inflight.join(' > ')}`);
  c.ok('3 result: the battle ends in the result panel (loss reached by real typo input)', where === 'result', where);
  c.ok('3 result: Enter, Space, a letter and a held Enter arriving within 400 ms of the loss do not press Retry (REQ-FLW-03)', inflight.every(s => s === 'result') && elapsed < 400, `screens ${inflight.join(' > ')} over ${elapsed} ms`);
  await shot(q, 'kbfocus-3-result-after-inflight');
  // 6: stays put for >= 3 s.
  const seqP = [];
  for (let i = 0; i < 13; i++) { seqP.push(await screenOf(q)); await realWait(250); }
  c.ok('6 loss: the result panel stays for >= 3 s with no automatic retry, restart or cinematic', seqP.every(s => s === 'result'), [...new Set(seqP)].join(' > '));
  const focusedRetry = await q.evaluate(() => document.activeElement?.getAttribute('data-action'));
  c.ok('6 loss: Retry chapter is focused on the result panel (REQ-FLW-06)', focusedRetry === 'retry', String(focusedRetry));
  await q.locator('[data-action=retry]').click();
  await sleep(150);
  const afterRetry = [];
  for (let i = 0; i < 13; i++) { afterRetry.push(await screenOf(q)); await realWait(250); }
  // Practice has no briefing: flow.ts sends Retry straight to the battle (story Retry -> Briefing is covered by qa/loss-retry).
  c.ok('6 retry: Retry (Practice) goes to the battle, never to a cinematic, and the screen stays put for 3 s', afterRetry.every(s => s === 'battle'), [...new Set(afterRetry)].join(' > '));
  notReached.push('6 retry: Story Retry -> Briefing (not an intro cinematic) is not exercised here (needs a full story run); see qa/loss-retry');
  await shot(q, 'kbfocus-6-battle-after-retry');
  // A pointer click straight after a battle-end transition: lose again, click Retry at once.
  const where2 = await spamUntilLoss(q);
  const t1 = Date.now();
  await q.locator('[data-action=retry]').click({ timeout: 2000 });
  const dt = Date.now() - t1;
  await sleep(100);
  c.ok('3 result: a click on Retry made immediately after the battle-end transition works (pointer is never guarded)', where2 === 'result' && (await screenOf(q)) === 'battle', `loss -> ${where2}; click took ${dt} ms; screen ${await screenOf(q)}`);
  // Leave flow ends at a stable screen: Briefing -> Begin -> pause -> leave -> confirm.
  await dismissHint(q);
  await q.keyboard.press('Escape'); await waitDialog(q, 'pause'); await sleep(470);
  await q.locator('[data-action=leave]').click(); await waitDialog(q, 'quit'); await sleep(470);
  await q.locator('[data-action=leave-confirm]').click();
  await sleep(200);
  const leave = [];
  for (let i = 0; i < 13; i++) { leave.push(await screenOf(q)); await realWait(250); }
  c.ok('6 leave: Leave battle (confirmed) ends at one stable screen for 3 s, with no win or loss panel', new Set(leave).size === 1 && !['result', 'cinematic', 'battle'].includes(leave[0]), [...new Set(leave)].join(' > '));
});

await h8.close();
await h3.close();
await hb.close();
c.ok('no external requests', [h, hb, h8, h3].every(x => x.external.length === 0), [h, hb, h8, h3].flatMap(x => x.external).join(','));
c.ok('no page errors', [h, hb, h8, h3].every(x => x.errors.length === 0), [h, hb, h8, h3].flatMap(x => x.errors).join(' | '));
for (const n of notReached) console.log(`NOT REACHED  ${n}`);
log(`wall time ${((Date.now() - T0) / 1000).toFixed(1)} s`);
await qaFinish({ notReached, blurProbe, wallSeconds: Math.round((Date.now() - T0) / 1000) });
