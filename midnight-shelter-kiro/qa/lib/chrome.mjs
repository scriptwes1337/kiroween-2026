// Shared Playwright helpers. Real Chrome (channel 'chrome'), real DOM clicks and real keyboard events.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const BASE = process.env.MS_BASE ?? 'http://127.0.0.1:4182';
export const SHOTS = resolve(ROOT, '..', 'evidence', 'midnight-shelter-rebuild', 'screenshots');
export const RESULTS = join(ROOT, 'qa', 'results');
mkdirSync(SHOTS, { recursive: true });
mkdirSync(RESULTS, { recursive: true });

export async function launch(opts = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: opts.viewport ?? { width: 1280, height: 720 }, hasTouch: opts.touch ?? false, isMobile: opts.mobile ?? false, reducedMotion: opts.reducedMotion ?? 'no-preference', deviceScaleFactor: 1 });
  const external = [];
  const baseHost = new URL(BASE).host;
  // Any http(s) or ws(s) request to a host other than the app's own counts as external (REQ-PRV-05).
  ctx.on('request', r => { const u = new URL(r.url()); if (/^(https?|wss?):$/.test(u.protocol) && u.host !== baseHost) external.push(r.url()); });
  if (opts.spy) await ctx.addInitScript(AUDIO_SPY);
  // Sound is on by default (it starts at the first trusted gesture). The QA baseline keeps it OFF until a suite turns it on, as
  // every suite was written: a fresh browser gets a profile with settings.sound=false. A suite that tests the default or the
  // opt-out passes `launch({ sound: 'default' })`. The seed is written only when no profile exists, so reloads keep their state.
  if (opts.sound !== 'default') await ctx.addInitScript(`(() => { try { const K = 'midnightShelterKiro.profile.v1'; if (!localStorage.getItem(K)) localStorage.setItem(K, JSON.stringify({ v: 1, settings: { sound: false } })); } catch { /* no storage */ } })();`);
  const page = await ctx.newPage();
  page.on('websocket', ws => { const u = new URL(ws.url()); if (u.host !== baseHost) external.push(ws.url()); });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  // A failed load is reported once, with its URL (the console line alone does not say which file).
  page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  const audioRequests = [];
  ctx.on('request', r => { if (/^\/audio\//.test(new URL(r.url()).pathname)) audioRequests.push(new URL(r.url()).pathname); });
  return { browser, ctx, page, external, errors, audioRequests, close: () => browser.close() };
}

// Time. `sleep` is real time, unless a script called `useVirtualClock(page)`: then every sleep jumps that page's Playwright
// clock forward by that amount (timers, requestAnimationFrame and performance.now), so a long battle runs in seconds of wall
// time. After install the page clock also keeps flowing in real time, so page time is at least the sum of the sleeps, not
// exactly it: measure durations with in-page performance.now(), not by counting sleeps. Real keys and clicks stay the only input.
let clockPage = null;
const realSleep = ms => new Promise(r => setTimeout(r, ms));
export async function useVirtualClock(page) { await page.clock.install(); clockPage = page; }
export const sleep = async ms => { if (clockPage) await clockPage.clock.runFor(ms); else await realSleep(ms); };
export const realWait = realSleep;

export class Checks {
  /**
   * Hard wall-clock watchdog for the whole script. Effective cap = the LARGER of the script's explicit `maxMs` and the
   * `QA_MAX_MS` environment value (qa/run-all.mjs sets it per script); 180 s if neither is given. Never infinite.
   * On expiry the partial result is saved with `timedOut: true` and one failing check, and the process exits 124.
   */
  constructor(name, maxMs) {
    this.name = name; this.items = [];
    const env = Number(process.env.QA_MAX_MS);
    const explicit = Number(maxMs);
    const cap = Math.max(Number.isFinite(explicit) && explicit > 0 ? explicit : 0, Number.isFinite(env) && env > 0 ? env : 0) || 180000;
    this.maxMs = cap;
    this.timer = setTimeout(() => {
      this.ok(`finished within ${cap / 1000} s wall clock`, false, 'timeout');
      this.save({ timedOut: true });
      process.exit(124);
    }, cap);
  }
  ok(label, cond, detail = '') { this.items.push({ label, pass: Boolean(cond), detail: String(detail) }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? '  (' + detail + ')' : ''}`); return Boolean(cond); }
  save(extra = {}) {
    clearTimeout(this.timer);
    const failed = this.items.filter(i => !i.pass).length;
    writeFileSync(join(RESULTS, `${this.name}.json`), JSON.stringify({ name: this.name, base: BASE, at: new Date().toISOString(), passed: this.items.length - failed, failed, items: this.items, ...extra }, null, 2));
    console.log(`${this.name}: ${this.items.length - failed} passed, ${failed} failed`);
    return failed;
  }
}

export async function shot(page, name) { await page.screenshot({ path: join(SHOTS, `${name}.png`) }); }

/** Measures scroll and overflow of the document and every element that scrolls on its own. */
export async function scrollReport(page) {
  return page.evaluate(() => {
    const de = document.documentElement; const b = document.body;
    const nested = [];
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) nested.push(`${el.tagName}.${String(el.className).slice(0, 30)} y ${el.scrollHeight}>${el.clientHeight}`);
      if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) nested.push(`${el.tagName}.${String(el.className).slice(0, 30)} x ${el.scrollWidth}>${el.clientWidth}`);
    }
    return { docH: Math.max(de.scrollHeight, b.scrollHeight), vh: window.innerHeight, docW: Math.max(de.scrollWidth, b.scrollWidth), vw: window.innerWidth, nested };
  });
}

/** Visible interactive elements smaller than 44 px in either direction. */
export async function smallTargets(page) {
  return page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]):not([data-typing]), select, textarea, [role=radio]')) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
      if (el.closest('dialog:not([open])')) continue;
      const isBox = el.type === 'checkbox' && el.closest('label');
      const rr = isBox ? el.closest('label').getBoundingClientRect() : r;
      if (rr.width < 43.5 || rr.height < 43.5) out.push(`${el.tagName.toLowerCase()}[${(el.getAttribute('data-action') || el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}] ${Math.round(rr.width)}x${Math.round(rr.height)}`);
    }
    return out;
  });
}

/** Named regions: bounds inside the viewport and pairwise overlap. */
export async function regionReport(page) {
  return page.evaluate(() => {
    const regs = [...document.querySelectorAll('[data-region]')].map(el => ({ n: el.getAttribute('data-region'), r: el.getBoundingClientRect() })).filter(x => x.r.width > 0 && x.r.height > 0);
    const out = [];
    const inter = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    const skip = new Set(['screen', 'cutin']);
    for (let i = 0; i < regs.length; i++) {
      const a = regs[i];
      if (a.r.left < -1 || a.r.top < -1 || a.r.right > innerWidth + 1 || a.r.bottom > innerHeight + 1) out.push(`${a.n} out of bounds ${Math.round(a.r.left)},${Math.round(a.r.top)},${Math.round(a.r.right)},${Math.round(a.r.bottom)}`);
      for (let j = i + 1; j < regs.length; j++) {
        const b = regs[j];
        if (skip.has(a.n) || skip.has(b.n)) continue;
        const contains = (x, y) => x.r.left <= y.r.left + 1 && x.r.top <= y.r.top + 1 && x.r.right >= y.r.right - 1 && x.r.bottom >= y.r.bottom - 1;
        if (inter(a.r, b.r) && !contains(a, b) && !contains(b, a)) out.push(`${a.n} overlaps ${b.n}`);
      }
    }
    return out;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Audio observation. `launch({ spy: true })` installs this before the app loads. It only WATCHES the browser's own
// Web Audio calls (which node was created, connected, started, stopped, and every gain target the app set) and the
// app's visible data-voice attribute. It never changes the app, its state or its storage.
export const AUDIO_SPY = `(() => {
  const spy = { contexts: 0, closed: 0, suspends: 0, resumes: 0, nodes: [], edges: [], starts: [], stops: [], ended: 0, targets: [], voiceSeen: [], t0: performance.now() };
  window.__spy = spy;
  const kindOf = n => n.__k;
  const tag = (n, k) => { n.__id = spy.nodes.length; n.__k = k; spy.nodes.push({ id: n.__id, k, ctx: n.context.__cid }); return n; };
  const wrap = (proto, name, fn) => { const o = proto[name]; proto[name] = function (...a) { return fn.call(this, o, a); }; };
  const AC = window.AudioContext;
  window.AudioContext = class extends AC { constructor(...a) { super(...a); this.__cid = spy.contexts++; } };
  const B = BaseAudioContext.prototype;
  wrap(B, 'createGain', function (o, a) { const g = tag(o.apply(this, a), 'gain'); g.gain.__owner = g.__id; return g; });
  wrap(B, 'createDynamicsCompressor', function (o, a) { return tag(o.apply(this, a), 'comp'); });
  wrap(B, 'createBufferSource', function (o, a) { const s = tag(o.apply(this, a), 'src'); s.addEventListener('ended', () => { spy.ended++; }); return s; });
  wrap(AudioNode.prototype, 'connect', function (o, a) { if (this.__id !== undefined && a[0] && a[0].__id !== undefined) spy.edges.push([this.__id, a[0].__id]); return o.apply(this, a); });
  wrap(AudioParam.prototype, 'setTargetAtTime', function (o, a) { if (this.__owner !== undefined) spy.targets.push({ node: this.__owner, v: a[0], at: performance.now() - spy.t0 }); return o.apply(this, a); });
  wrap(AudioBufferSourceNode.prototype, 'start', function (o, a) { spy.starts.push({ id: this.__id, loop: this.loop, dur: this.buffer ? this.buffer.duration : 0, at: performance.now() - spy.t0 }); return o.apply(this, a); });
  wrap(AudioBufferSourceNode.prototype, 'stop', function (o, a) { spy.stops.push({ id: this.__id, at: performance.now() - spy.t0 }); return o.apply(this, a); });
  wrap(AC.prototype, 'suspend', function (o, a) { spy.suspends++; return o.apply(this, a); });
  wrap(AC.prototype, 'resume', function (o, a) { spy.resumes++; return o.apply(this, a); });
  wrap(AC.prototype, 'close', function (o, a) { spy.closed++; return o.apply(this, a); });
  const watch = () => {
    const seen = () => { const v = document.querySelector('[data-voice]')?.getAttribute('data-voice'); if (v && spy.voiceSeen[spy.voiceSeen.length - 1]?.k !== v) spy.voiceSeen.push({ k: v, at: performance.now() - spy.t0 }); };
    new MutationObserver(seen).observe(document.documentElement, { attributes: true, attributeFilter: ['data-voice'], subtree: true });
    seen();
  };
  if (document.documentElement) watch(); else document.addEventListener('DOMContentLoaded', watch);
})();`;

/** Derived audio facts: last gain target per bus (master, music, effects, voice), and which sources are playing on which bus. */
export function audioSnapshot(page) {
  return page.evaluate(() => {
    const s = window.__spy;
    if (!s) return null;
    const gains = s.nodes.filter(n => n.k === 'gain' && n.ctx === s.contexts - 1).map(n => n.id);
    const [master, music, effects, voice] = gains;
    const lastTarget = id => { const t = s.targets.filter(x => x.node === id); return t.length ? t[t.length - 1].v : null; };
    const into = id => s.edges.filter(e => e[1] === id).map(e => e[0]);
    const busOf = srcId => { const g = s.edges.find(e => e[0] === srcId)?.[1]; const b = s.edges.find(e => e[0] === g)?.[1]; return b === music ? 'music' : b === effects ? 'effects' : b === voice ? 'voice' : 'other'; };
    const stopped = new Set(s.stops.map(x => x.id));
    return {
      contexts: s.contexts, closed: s.closed, suspends: s.suspends, resumes: s.resumes,
      master: lastTarget(master), music: lastTarget(music), effects: lastTarget(effects), voice: lastTarget(voice),
      masterFeedsLimiter: s.edges.some(e => e[0] === master && s.nodes[e[1]]?.k === 'comp'), busesFeedMaster: [music, effects, voice].every(b => into(master).includes(b)),
      starts: s.starts.map(x => ({ ...x, bus: busOf(x.id), stopped: stopped.has(x.id) })), voiceSeen: s.voiceSeen.map(x => x.k),
    };
  });
}
export const appAttrs = page => page.evaluate(() => { const a = document.querySelector('[data-screen]'); return { screen: a?.getAttribute('data-screen'), sound: a?.getAttribute('data-sound'), music: a?.getAttribute('data-music'), voice: a?.getAttribute('data-voice'), ducked: a?.getAttribute('data-ducked'), motion: a?.getAttribute('data-motion') }; });

export const SIZES = [{ name: '1280x720', viewport: { width: 1280, height: 720 } }, { name: '1366x768', viewport: { width: 1366, height: 768 } }, { name: 'touch390x844', viewport: { width: 390, height: 844 }, touch: true, mobile: true }];

/** Resolves true when `fn` (evaluated in the page) returns truthy within `ms`. */
export async function until(page, fn, arg, ms = 4000) { try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 25 }); return true; } catch { return false; } }
