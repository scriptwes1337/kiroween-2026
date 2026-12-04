// Layout QA: measures every reachable screen at 1280x720, 1366x768 and touch 390x844 (REQ-LAY-01..03, design.md section 8).
// Real clicks, real keys, real viewport/touch emulation and the public ?seed=N aid only. Nothing is injected or overridden.
// Per viewport three workers run in parallel browser contexts: journey (title flow to memory, pause, quit, map),
// curses (swarm, ink, bones, storm, mirror, jinx), static (title, settings, gallery, credits, practice, result).
// Workers that need engine time use Playwright's clock (page.clock.runFor) on THEIR OWN page; the module-level virtual
// clock of chrome.mjs is not used because it would also drive the other workers' sleeps.
import { launch, Checks, shot, sleep, BASE, SIZES, scrollReport, smallTargets } from './lib/chrome.mjs';
import { enterThroughCinematic, screenOf, passOpening, openFirstNode } from './lib/journey.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { clipped, dismissHint } from './lib/practice.mjs';

// ---- bounded-run harness (same block in layout, keyboard-focus, privacy and feedback) -------------------------------
// Global wall-clock limit (env QA_MAX_MS, default 150000 ms). On timeout, SIGINT, SIGTERM, an uncaught exception or an
// unhandled rejection the partial result is saved as a FAILURE, every browser this script opened is closed (only those),
// and the process exits (124/130/143/1). Pages get a 10 s default action timeout so a failed locator cannot hang.
// v7 batch 4: the viewports now run one after another, so the default budget covers 3 x (journey + curses + statics).
const QA_MAX_MS = Number(process.env.QA_MAX_MS ?? 450000);
const c = new Checks('layout', QA_MAX_MS + 30000);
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
const MAX_MS = QA_MAX_MS; // justified default 150 s: 3 viewports x journey with a real 90 WPM story battle up to the memory ward (about 60 s)
const T0 = Date.now();
const CURSE_SEEDS = { swarm: 1, ink: 2, bones: 3, storm: 4, mirror: 5 };
const EXPECTED = ['title', 'settings', 'gallery', 'credits', 'practice', 'opening', 'prologue', ...['cast', 'typo', 'heal', 'long', 'counter', 'curse', 'curse-bones', 'curse-swarm', 'curse-mirror', 'curse-storm', 'memory', 'final', 'ultimate', 'boss'].flatMap(k => [`lesson-${k}`, `lesson-${k}-active`]),
  'chapter-intro', 'briefing', 'battle-hand', 'battle-cast', 'hint', 'memory-ready', 'memory-study', 'memory-hidden', 'pause', 'quit', 'map',
  'curse-swarm', 'curse-ink', 'curse-bones', 'curse-storm', 'curse-mirror', 'jinx-telegraph', 'result'];

// ------------------------------------------------------------------ in-page measurement (read only)
const MEASURE = ({ phone }) => {
  const vw = innerWidth, vh = innerHeight;
  const name = el => {
    const r = el.getAttribute('data-region'), a = el.getAttribute('data-action');
    const cls = String(el.className?.baseVal ?? el.className ?? '').split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls ? '.' + cls : ''}${r ? `[region=${r}]` : ''}${a ? `[action=${a}]` : ''}`;
  };
  const closedDialog = e => e.tagName === 'DIALOG' && !e.open;
  const visible = el => {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.opacity === '0' || e.hidden || e.getAttribute('aria-hidden') === 'true' || closedDialog(e)) return false;
      if (e === el && cs.visibility === 'hidden') return false;
    }
    return true;
  };
  const rectOf = el => el.getBoundingClientRect();
  const clipRect = (el, r) => {
    let L = r.left, T = r.top, R = r.right, B = r.bottom;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.position === 'fixed') break;
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const ar = a.getBoundingClientRect();
        if (cs.overflowX !== 'visible') { L = Math.max(L, ar.left); R = Math.min(R, ar.right); }
        // On a phone a vertical auto/scroll container is reachable by scrolling: not a cut. overflow hidden/clip still is.
        if (cs.overflowY !== 'visible' && !(phone && /(auto|scroll)/.test(cs.overflowY))) { T = Math.max(T, ar.top); B = Math.min(B, ar.bottom); }
      }
    }
    return { left: L, top: T, right: R, bottom: B };
  };
  const inViewport = r => r.left >= -1 && r.right <= vw + 1 && (phone || (r.top >= -1 && r.bottom <= vh + 1));
  const fmt = r => `${Math.round(r.left)},${Math.round(r.top)}..${Math.round(r.right)},${Math.round(r.bottom)}`;
  const out = { controlsOutside: [], controlsClipped: [], wide: [], cut: [], textCut: [], regionOverlap: [], regionOut: [], dialogOut: [], regions: 0 };

  // Interactive controls
  const ctl = 'button, a[href], input:not([type=hidden]):not([data-typing]), select, textarea, [role=radio], [role=button]';
  for (const el of document.querySelectorAll(ctl)) {
    if (!visible(el)) continue;
    const r = rectOf(el);
    if (r.width < 4 || r.height < 4) continue;
    if (!inViewport(r)) out.controlsOutside.push(`${name(el)} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}" ${fmt(r)} in ${vw}x${vh}`);
    const k = clipRect(el, r);
    if (k.left > r.left + 2 || k.top > r.top + 2 || k.right < r.right - 2 || k.bottom < r.bottom - 2) out.controlsClipped.push(`${name(el)} box ${fmt(r)} clipped to ${fmt(k)}`);
  }
  // Open dialogs must be fully on screen
  for (const d of document.querySelectorAll('dialog[open]')) {
    const r = rectOf(d);
    if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.dialogOut.push(`${name(d)} ${fmt(r)} in ${vw}x${vh}`);
  }
  // Elements wider than the viewport / visible part past the side edges
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('[role=img]') || ['SCRIPT', 'STYLE', 'OPTION', 'path', 'g'].includes(el.tagName)) continue;
    const r = rectOf(el);
    if (r.width <= 2 || r.height <= 2 || !visible(el)) continue;
    const k = clipRect(el, r);
    if (k.right <= k.left || k.bottom <= k.top) continue;
    if (r.width > vw + 1) out.wide.push(`${name(el)} width ${Math.round(r.width)} > ${vw}`);
    else if (k.right > vw + 1 || k.left < -1) out.wide.push(`${name(el)} visible ${fmt(k)} past side edges of ${vw}`);
    else if (!phone && (k.bottom > vh + 1 || k.top < -1)) out.wide.push(`${name(el)} visible ${fmt(k)} past top/bottom of ${vh}`);
  }
  // Boxes that cut their own content (overflow hidden/clip with larger scroll size)
  for (const el of document.querySelectorAll('body, body *')) {
    if (el.closest('[role=img], .sr-only') || ['IMG', 'VIDEO', 'SVG', 'svg', 'CANVAS'].includes(el.tagName) || el.closest('svg')) continue;
    if (el.clientWidth <= 2 || el.clientHeight <= 2 || !visible(el)) continue;
    const cs = getComputedStyle(el);
    if (['hidden', 'clip'].includes(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) out.cut.push(`${name(el)} y scroll ${el.scrollHeight} > client ${el.clientHeight}`);
    if (['hidden', 'clip'].includes(cs.overflowX) && el.scrollWidth > el.clientWidth + 2) out.cut.push(`${name(el)} x scroll ${el.scrollWidth} > client ${el.clientWidth}`);
  }
  // Text nodes whose glyph boxes are cut by an overflow ancestor or pushed off the screen
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const t = n.nodeValue.trim();
    const p = n.parentElement;
    // .sr-only (base.css) is a deliberate 1x1 clipped box for screen-reader text, never visible text, so it is not a cut.
    if (!t || !p || ['SCRIPT', 'STYLE', 'OPTION', 'TITLE'].includes(p.tagName) || p.closest('[role=img], svg, .sr-only') || !visible(p)) continue;
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0);
    if (!rects.length) continue;
    const u = rects.reduce((a, r) => ({ left: Math.min(a.left, r.left), top: Math.min(a.top, r.top), right: Math.max(a.right, r.right), bottom: Math.max(a.bottom, r.bottom) }), { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 });
    if (u.right - u.left <= 2) continue;
    const k = clipRect(p, u);
    const lost = (u.right - u.left) * (u.bottom - u.top) - Math.max(0, k.right - k.left) * Math.max(0, k.bottom - k.top);
    const offscreen = u.left < -2 || u.right > vw + 2 || (!phone && (u.top < -2 || u.bottom > vh + 2));
    if (lost > 4 || offscreen) out.textCut.push(`${name(p)} "${t.slice(0, 24)}" text ${fmt(u)} ${lost > 4 ? 'clipped to ' + fmt(k) : 'off screen of ' + vw + 'x' + vh}`);
  }
  // Battle regions (design.md section 8): only lane-over-stage may overlap. Parent/child nesting is not an overlap.
  const regs = [...document.querySelectorAll('[data-region]')].filter(e => visible(e) && !['screen', 'cutin'].includes(e.getAttribute('data-region'))).map(e => ({ e, n: e.getAttribute('data-region'), r: rectOf(e) })).filter(x => x.r.width > 0 && x.r.height > 0);
  out.regions = regs.length;
  for (let i = 0; i < regs.length; i++) {
    const a = regs[i];
    if (a.r.left < -1 || a.r.right > vw + 1 || (!phone && (a.r.top < -1 || a.r.bottom > vh + 1))) out.regionOut.push(`${a.n} ${fmt(a.r)} in ${vw}x${vh}`);
    for (let j = i + 1; j < regs.length; j++) {
      const b = regs[j];
      if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 1 && h > 1 && !(new Set([a.n, b.n]).has('lane') && new Set([a.n, b.n]).has('stage'))) out.regionOverlap.push(`${a.n} ${fmt(a.r)} overlaps ${b.n} ${fmt(b.r)} by ${Math.round(w)}x${Math.round(h)}`);
    }
  }
  return out;
};

const short = a => a.slice(0, 4).join(' | ') + (a.length > 4 ? ` | +${a.length - 4} more` : '');

/** Measures the current screen, records ONE check, takes the screenshot. */
async function measure(p, vp, screen, seen, { battle = false } = {}) {
  const phone = Boolean(vp.touch);
  const fails = [];
  const sr = await scrollReport(p);
  const info = [`doc ${sr.docW}x${sr.docH} in ${sr.vw}x${sr.vh}`];
  if (phone) {
    if (sr.docW > sr.vw + 1) fails.push(`horizontal overflow docW ${sr.docW} > ${sr.vw}`);
    const nx = sr.nested.filter(n => / x \d+>/.test(n));
    if (nx.length) fails.push(`nested horizontal scroller ${nx.join('; ')}`);
    if (sr.docH > sr.vh + 1) info.push(`vertical document scroll ${sr.docH}>${sr.vh} (allowed on phone)`);
  } else {
    if (sr.docH > sr.vh + 1) fails.push(`document scrollHeight ${sr.docH} > clientHeight ${sr.vh}`);
    if (sr.docW > sr.vw + 1) fails.push(`document scrollWidth ${sr.docW} > clientWidth ${sr.vw}`);
    if (sr.nested.length) fails.push(`nested scroller ${sr.nested.join('; ')}`);
  }
  const m = await p.evaluate(MEASURE, { phone });
  if (m.controlsOutside.length) fails.push(`control not fully in viewport: ${short(m.controlsOutside)}`);
  if (m.controlsClipped.length) fails.push(`control clipped by ancestor: ${short(m.controlsClipped)}`);
  if (m.dialogOut.length) fails.push(`dialog not fully on screen: ${short(m.dialogOut)}`);
  if (m.wide.length) fails.push(`element past viewport: ${short(m.wide)}`);
  if (m.cut.length) fails.push(`box cuts its content: ${short(m.cut)}`);
  if (m.textCut.length) fails.push(`text cut: ${short(m.textCut)}`);
  if (m.regionOut.length) fails.push(`region out of bounds: ${short(m.regionOut)}`);
  if (m.regionOverlap.length) fails.push(`region overlap: ${short(m.regionOverlap)}`);
  const small = await smallTargets(p);
  if (small.length) fails.push(`target < 44 px: ${short(small)}`);
  if (battle) { const cl = await clipped(p); if (cl.length) fails.push(`clipped (practice.mjs): ${short(cl)}`); }
  if (battle) info.push(`${m.regions} regions`);
  c.ok(`${vp.name} ${screen}: layout`, fails.length === 0, fails.length ? fails.join(' ;; ') : info.join(', '));
  seen.add(screen);
  await shot(p, `layout-${vp.name}-${screen}`);
}

/** If the first-occurrence hint is open: measure it once per viewport, then dismiss by clicking Got it. */
async function clearHint(p, vp, seen, measureIt) {
  if (!(await p.locator('dialog[data-dialog=hint][open]').count())) return false;
  await sleep(120);
  if (measureIt && !seen.has('hint')) await measure(p, vp, 'hint', seen, { battle: true });
  await dismissHint(p);
  return true;
}

const adv = (p, ms) => p.clock.runFor(ms);

// ------------------------------------------------------------------ worker 1: journey (real time)
async function journey(vp, seen) {
  const h = await track({ viewport: vp.viewport, touch: vp.touch, mobile: vp.touch });
  const p = h.page;
  try {
    await p.goto(`${BASE}/?seed=100`);
    await p.waitForSelector('[data-action=begin]');
    await p.locator('[data-action=begin]').click();
    // v7: Play game opens the three-passage opening (the wizard screen is gone).
    await waitScreen(p, 'opening'); await sleep(900);
    await measure(p, vp, 'opening', seen);
    await passOpening(p);
    await waitScreen(p, 'cinematic'); await sleep(900);
    await measure(p, vp, 'prologue', seen);
    await enterThroughCinematic(p);
    await waitScreen(p, 'training');
    // v7: 14 lessons (each measured on its brief), then Skip training to the map and its first node.
    for (let i = 0; i < 14; i++) {
      await p.waitForSelector('[data-lesson]');
      const key = await p.locator('[data-lesson]').getAttribute('data-lesson');
      await sleep(800);
      await clearHint(p, vp, seen, false);
      await measure(p, vp, `lesson-${key}`, seen, { battle: true });
      // v7: Skip step exists only once the lesson is started; the active lesson is measured too.
      if (await p.locator('[data-action=lesson-start]').count()) await p.locator('[data-action=lesson-start]').click(); await sleep(400);
      await clearHint(p, vp, seen, false);
      await measure(p, vp, `lesson-${key}-active`, seen, { battle: true });
      if (i < 13) { await p.locator('[data-action=skip-step]').click(); await sleep(250); }
    }
    await p.locator('[data-action=skip-training]').click();
    await openFirstNode(p);
    await waitScreen(p, 'cinematic'); await sleep(900);
    await measure(p, vp, 'chapter-intro', seen);
    await enterThroughCinematic(p);
    await waitScreen(p, 'briefing'); await sleep(500);
    await measure(p, vp, 'briefing', seen);
    await p.locator('[data-action=begin-battle]').click();
    await waitScreen(p, 'battle'); await sleep(900);
    await clearHint(p, vp, seen, true);
    await sleep(300);
    await measure(p, vp, 'battle-hand', seen, { battle: true });
    // Play the story with real keys; stop at each new hint, at the first cast and at the memory ward.
    let castDone = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 45000 && !qaCancelled()) {
      const r = await playBattle(p, { wpm: 90, err: 0, seed: 3, ult: false, hintReadMs: 80, maxMs: 40000,
        stopWhen: s => s.stage === 'memory-ready' || (!castDone && s.stage === 'cast' && s.inc && s.inc.typed.length >= 2) });
      if (r.ended !== 'stopWhen') break;
      if (r.state.stage === 'memory-ready') break;
      castDone = true;
      await measure(p, vp, 'battle-cast', seen, { battle: true });
    }
    if ((await readState(p)).stage === 'memory-ready' || (await readState(p)).mem) {
      await sleep(300);
      await clearHint(p, vp, seen, true);
      await measure(p, vp, 'memory-ready', seen, { battle: true });
      await sleep(450); await p.keyboard.press('Enter'); await sleep(250);
      await measure(p, vp, 'memory-study', seen, { battle: true });
      await p.waitForSelector('[data-memory=unlocked]', { timeout: 6000 });
      await sleep(150);
      await measure(p, vp, 'memory-hidden', seen, { battle: true });
    }
    // Pause, then leave the battle through the quit dialog back to the map
    await p.keyboard.press('Escape'); await sleep(500);
    if (await p.locator('dialog[data-dialog=pause][open]').count()) {
      await measure(p, vp, 'pause', seen, { battle: true });
      await sleep(450);
      await p.locator('[data-action=leave]').click(); await sleep(400);
      await measure(p, vp, 'quit', seen, { battle: true });
      await p.locator('[data-action=leave-confirm]').click();
      await waitScreen(p, 'map'); await sleep(500);
      await measure(p, vp, 'map', seen);
    }
    c.ok(`${vp.name} journey: no page errors, no external requests`, h.errors.length === 0 && h.external.length === 0, [...h.errors, ...h.external].join(' | '));
  } catch (e) { c.ok(`${vp.name} journey worker ran to the end`, false, `${String(e.message).split('\n')[0]} (screen=${await screenOf(p).catch(() => '?')})`); await shot(p, `layout-${vp.name}-journey-error`).catch(() => undefined); }
  finally { await h.close(); }
}

// ------------------------------------------------------------------ worker 2: curses and jinx (page clock)
async function startPracticeClocked(p, rival, wpm, seed) {
  await p.goto(`${BASE}/?seed=${seed}`);
  await p.locator('[data-action=practice]').click();
  await waitScreen(p, 'practice');
  await p.locator(`[data-rival=${rival}]`).click();
  await p.locator(`[data-preset="${wpm}"]`).click();
  await p.locator('[data-action=start-practice]').click();
  await waitScreen(p, 'battle');
  await p.waitForSelector('[data-card]');
}

async function curses(vp, seen) {
  const h = await track({ viewport: vp.viewport, touch: vp.touch, mobile: vp.touch });
  const p = h.page;
  try {
    await p.clock.install();
    for (const [kind, seed] of Object.entries(CURSE_SEEDS)) {
      try {
        await startPracticeClocked(p, 'moth', 150, seed);
        let s = null;
        for (let i = 0; i < 70; i++) {
          if (await clearHint(p, vp, seen, false)) continue;
          s = await readState(p);
          if (s.curse?.phase === 'active' || s.screen !== 'battle') break;
          await adv(p, 250);
        }
        if (s?.curse?.phase === 'active') {
          if (s.curse.kind !== kind) c.ok(`${vp.name} curse-${kind}: seed ${seed} brought ${s.curse.kind}`, false, 'seed mapping changed; measured anyway');
          await measure(p, vp, `curse-${kind}`, seen, { battle: true });
        }
      } catch (e) { c.ok(`${vp.name} curse-${kind} worker step`, false, String(e.message).split('\n')[0]); }
    }
    // Jinx (combat v3): the rival fires a status move only when the player is not busy (no curse, no grace, no status packet
    // in the lane), otherwise its fallback damage move (battle.ts fireMove). Black Veil's pattern is veil, swarm, whisper
    // (BOSS_PLANS.moth); at the 10 WPM preset the 14-character Whisper windup (16.8 s) outlasts the swarm flight, its curse
    // and the 3 s grace, so the Whisper jinx lands while a long card is being cast (about 60 s of page-clock time).
    try {
      await startPracticeClocked(p, 'moth', 10, 3);
      const s0 = await readState(p);
      const long = [...s0.cards].sort((a, b) => b.text.length - a.text.length)[0];
      await p.keyboard.press(String(long.slot));
      let typed = 0;
      for (let i = 0; i < 450 && !seen.has('jinx-telegraph'); i++) {
        if (await clearHint(p, vp, seen, false)) continue;
        const s = await readState(p);
        if (s.screen !== 'battle') break;
        if (s.jinx && s.inc) { await measure(p, vp, 'jinx-telegraph', seen, { battle: true }); break; }
        if (s.curse?.phase === 'active') { await p.keyboard.press('Shift+Enter'); await adv(p, 150); continue; }
        if (s.stage === 'choose') { await p.keyboard.press(String(long.slot)); }
        if (s.stage === 'cast' && s.inc && !s.inc.wrong && typed < 9) { await p.keyboard.press(s.inc.text[s.inc.typed.length]); typed++; }
        await adv(p, 200);
      }
    } catch (e) { c.ok(`${vp.name} jinx worker step`, false, String(e.message).split('\n')[0]); }
    c.ok(`${vp.name} curses: no page errors, no external requests`, h.errors.length === 0 && h.external.length === 0, [...h.errors, ...h.external].join(' | '));
  } catch (e) { c.ok(`${vp.name} curses worker ran to the end`, false, String(e.message).split('\n')[0]); }
  finally { await h.close(); }
}

// ------------------------------------------------------------------ worker 3: static screens and result
async function statics(vp, seen) {
  const h = await track({ viewport: vp.viewport, touch: vp.touch, mobile: vp.touch });
  const p = h.page;
  try {
    await p.goto(`${BASE}/?seed=7`);
    await p.waitForSelector('[data-action=begin]'); await sleep(600);
    await measure(p, vp, 'title', seen);
    await p.locator('[data-action=settings]').click(); await sleep(500);
    await measure(p, vp, 'settings', seen);
    await p.locator('[data-action=close-settings]').click(); await sleep(300);
    await p.locator('[data-action=gallery]').click(); await waitScreen(p, 'gallery'); await sleep(500);
    await measure(p, vp, 'gallery', seen);
    await p.locator('[data-action=gallery-back]').click(); await waitScreen(p, 'title');
    await p.locator('[data-action=credits]').click(); await waitScreen(p, 'credits'); await sleep(500);
    await measure(p, vp, 'credits', seen);
    await p.locator('[data-action=credits-back]').click(); await waitScreen(p, 'title');
    await p.clock.install();
    await p.goto(`${BASE}/?seed=11`);
    await p.locator('[data-action=practice]').click(); await waitScreen(p, 'practice'); await sleep(400);
    await p.locator('[data-rival=moth]').click(); await p.locator('[data-preset="150"]').click(); await sleep(200);
    await measure(p, vp, 'practice', seen);
    await p.locator('[data-action=start-practice]').click();
    await waitScreen(p, 'battle');
    // Idle player at 150 WPM loses; hints are dismissed by clicking
    for (let i = 0; i < 90; i++) {
      if (await clearHint(p, vp, seen, false)) continue;
      if ((await screenOf(p)) === 'result') break;
      await adv(p, 3000);
    }
    if ((await screenOf(p)) === 'result') { await sleep(500); await measure(p, vp, 'result', seen); }
    c.ok(`${vp.name} statics: no page errors, no external requests`, h.errors.length === 0 && h.external.length === 0, [...h.errors, ...h.external].join(' | '));
  } catch (e) { c.ok(`${vp.name} statics worker ran to the end`, false, `${String(e.message).split('\n')[0]} (screen=${await screenOf(p).catch(() => '?')})`); await shot(p, `layout-${vp.name}-statics-error`).catch(() => undefined); }
  finally { await h.close(); }
}

// v7 batch 4: strictly sequential (AGENTS.md): one browser at a time, viewport after viewport, worker after worker.
// (The earlier version ran 3 viewports x 3 workers = nine browsers at once.)
for (const vp of SIZES) {
  const seen = new Set();
  await journey(vp, seen);
  await curses(vp, seen);
  await statics(vp, seen);
  for (const s of EXPECTED) if (!seen.has(s)) c.ok(`NOT REACHED (skipped, not a pass): ${vp.name} ${s}`, false, 'not reached within the bounded run');
}
const secs = Math.round((Date.now() - T0) / 1000);
console.log(`wall time ${secs}s`);
await qaFinish({ wallSeconds: secs, maxMs: MAX_MS });
