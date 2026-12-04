// Combat v3 QA (REQ V3-BAT-01 and neighbours): a final seal in flight does not stop its caster, pause freezes every clock,
// reduced motion keeps the information, the rival's windup / flight / recovery are visible, the rival types at its stated
// honest pace, and no raw ids reach the player. Real keys and clicks only. Time moves only through Playwright's clock
// (useVirtualClock + sleep). The public ?seed= Practice aid is the only setup aid. Nothing is injected into game state.
// Read-only DOM reads only. CHAPTER_BALANCE is imported ONLY to read the devil's stated WPM constant.
// Parts run one after another (qa/lib/bot.mjs sleeps through one shared virtual clock):
//   A seal in flight keeps casting, B pause holds (inside the seal flight of A, and in a windup in D), C reduced motion,
//   D rival windup -> flight -> recovery visible, E honest pace, F no raw ids.
// A check whose element does not exist yet FAILS with 'PENDING UI CONTRACT: ...'; it is never passed.
import { launch, Checks, shot, useVirtualClock, sleep } from './lib/chrome.mjs';
import { playBattle, readState } from './lib/bot.mjs';
import { startPractice } from './lib/practice.mjs';
import { BASE } from './lib/chrome.mjs';
import { CHAPTER_BALANCE } from '../src/shared/engine/balance.ts';

// ---- bounded-run harness (same block as qa/feedback.mjs) -------------------------------------------------------------
// Global wall-clock limit (env QA_MAX_MS, default 150000 ms). On timeout, SIGINT, SIGTERM, an uncaught exception or an
// unhandled rejection the partial result is saved as a FAILURE, every browser this script opened is closed (only those),
// and the process exits (124/130/143/1). Pages get a 10 s default action timeout so a failed locator cannot hang.
const QA_MAX_MS = Number(process.env.QA_MAX_MS ?? 150000);
const c = new Checks('v3-combat', QA_MAX_MS + 30000);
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
  try { c.ok(label, false, detail); c.save({ aborted: detail, pending }); } catch { /* saving is best effort */ }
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
const left = () => QA_MAX_MS - (Date.now() - T0);
const pending = []; // PENDING UI CONTRACT and NOT REACHED lines, printed at the end
const ok = (part, label, cond, detail = '') => c.ok(`${part}: ${label}`, cond, detail);
const pend = (part, label, what) => { const d = `PENDING UI CONTRACT: ${what}`; pending.push(`${part}: ${label} -> ${d}`); c.ok(`${part}: ${label}`, false, d); };
const notReached = (part, label, why) => { const d = `NOT REACHED: ${why}`; pending.push(`${part}: ${label} -> ${d}`); c.ok(`${part}: ${label}`, false, d); };

const RAW = /\b[a-z]+:[a-z]+\b|undefined|NaN|\[object/;
const battleTexts = []; // { where, text } collected for part F
const stripTexts = [];
const meterTexts = [];

/** One read of everything these checks need. Read-only. */
const snap = p => p.evaluate(() => {
  const q = s => document.querySelector(s);
  const qa = s => [...document.querySelectorAll(s)];
  const castEl = q('[role=meter][aria-label="Rival casting"]');
  const inc = q('p[data-text]');
  const dlg = q('dialog[open]');
  const battle = q('[data-battle]');
  return {
    t: performance.now(),
    screen: q('[data-screen]')?.getAttribute('data-screen') ?? null,
    motion: q('[data-screen]')?.getAttribute('data-motion') ?? null,
    stage: battle?.getAttribute('data-stage') ?? null,
    phase: battle?.getAttribute('data-phase') ?? null,
    dialog: dlg?.getAttribute('data-dialog') ?? null,
    seal: q('[data-seal-flight]')?.textContent ?? null,
    sealId: q('[data-seal-flight]')?.getAttribute('data-seal-flight') ?? null,
    cards: qa('[data-card]').length,
    inc: inc ? { text: inc.getAttribute('data-text'), typed: inc.getAttribute('data-typed'), wrong: inc.getAttribute('data-wrong') } : null,
    packets: qa('[data-packet]').map(e => ({ kind: e.getAttribute('data-packet'), from: e.getAttribute('data-from'), pos: e.getAttribute('data-pos'), lethal: e.getAttribute('data-lethal'), text: (e.textContent ?? '').replace(/\s+/g, ' ').trim() })),
    cast: castEl ? { now: castEl.getAttribute('aria-valuenow'), text: (castEl.textContent ?? '').replace(/\s+/g, ' ').trim() } : null,
    paceB: q('[data-pace=b]')?.textContent ?? null,
    curse: q('[data-region=curse]')?.getAttribute('data-phase') ?? null,
    jinx: Boolean(q('[data-jinx]')),
    strip: q('[data-event-strip]')?.textContent ?? '',
    text: battle?.innerText.replace(/\s+/g, ' ') ?? '',
    outcome: q('[data-outcome]')?.getAttribute('data-outcome') ?? null,
  };
});
const remember = (where, s) => { if (s.text) battleTexts.push({ where, text: s.text }); if (s.strip) stripTexts.push({ where, text: s.strip }); if (s.cast?.text) meterTexts.push({ where, text: s.cast.text }); };
const freezeKey = s => JSON.stringify({ pk: s.packets.map(x => [x.from, x.kind, x.pos]), cast: s.cast, seal: s.seal });
const sealSeconds = s => Number(/lands in ([\d.]+)s/.exec(s.seal ?? '')?.[1] ?? NaN);
const isSeal = x => /FINAL SEAL/.test(x.text);
const dismissHint = async p => {
  if ((await snap(p)).dialog !== 'hint') return false;
  await sleep(450); await p.locator('[data-action=hint-ok]').click(); await sleep(60); return true;
};

/** Breaks the ward with a 120-WPM bot (as qa/counters.mjs part C), types the seal with real keys, waits for the seal to fly. */
async function reachSealFlight(h, part) {
  const p = h.page;
  await useVirtualClock(p);
  await startPractice(p, { rival: 'miso', wpm: 60, seed: 11 });
  await dismissHint(p);
  const r = await playBattle(p, { wpm: 120, err: 0, seed: 21, maxMs: 40000, hintReadMs: 450, ult: false, stopWhen: st => qaCancelled() || st.stage === 'final' });
  ok(part, 'a 120-WPM bot breaks the ward and the final seal opens (setup)', r.ended === 'stopWhen' && r.state?.stage === 'final', `ended=${r.ended} stage=${r.state?.stage}`);
  if (r.state?.stage !== 'final') return null;
  await dismissHint(p);
  let s = await readState(p);
  const text = s.inc?.text ?? '';
  for (const ch of text) {
    if (qaCancelled()) return null;
    await dismissHint(p);
    await p.keyboard.press(ch); await sleep(40);
  }
  for (let i = 0; i < 80 && !qaCancelled(); i++) {
    const sn = await snap(p);
    if (sn.seal) { remember(`${part} seal`, sn); return sn; }
    await sleep(25);
  }
  return null;
}

// ================================================================== A (+ B on the seal flight): seal in flight keeps casting
async function partA() {
  const A = 'A';
  const h = await track();
  const p = h.page;
  try {
    const s0 = await reachSealFlight(h, A);
    if (!s0) { notReached(A, 'a final seal in flight', 'no [data-seal-flight] after typing the seal'); return; }
    ok(A, 'the seal in flight is announced as text with a countdown ("Your final seal is in flight: lands in N.Ns. Keep casting.")', /Your final seal is in flight: lands in [\d.]+s\. Keep casting\./.test(s0.seal), s0.seal);
    ok(A, 'the seal travels the lane as an own packet labelled FINAL SEAL', s0.packets.some(x => x.from === 'a' && isSeal(x)), JSON.stringify(s0.packets.map(x => x.text)));

    // ---- B: pause during seal flight
    const B = 'B';
    await p.keyboard.press('Escape'); await sleep(100);
    const z1 = await snap(p); remember('B seal pause', z1);
    ok(B, 'Esc during seal flight opens the pause dialog', z1.dialog === 'pause', String(z1.dialog));
    await sleep(1000);
    const z2 = await snap(p);
    ok(B, 'paused: lane positions (data-pos), the Rival casting meter and the seal text do not change over 1 s of virtual clock', z1.dialog === 'pause' && freezeKey(z1) === freezeKey(z2), `${freezeKey(z1).slice(0, 160)} -> ${freezeKey(z2).slice(0, 160)}`);
    ok(B, 'paused: seal secondsLeft text is unchanged', z1.seal === z2.seal && z1.seal !== null, `"${z1.seal}" -> "${z2.seal}"`);
    await p.keyboard.press('Escape'); await sleep(100);
    const z3 = await snap(p);
    ok(B, 'Esc again resumes (dialog closed)', z3.dialog === null, String(z3.dialog));
    await sleep(200);
    const z4 = await snap(p);
    const posOf = s => Number(s.packets.find(x => x.from === 'a' && isSeal(x))?.pos ?? NaN);
    ok(B, 'after resume the seal keeps flying (position grows, countdown shrinks)', posOf(z4) > posOf(z1) && sealSeconds(z4) < sealSeconds(z1), `pos ${posOf(z1)} -> ${posOf(z4)}, secs ${sealSeconds(z1)} -> ${sealSeconds(z4)}`);
    await shot(p, 'v3-combat-A-seal-flight');

    // ---- A: the caster can choose and cast while the seal flies
    await dismissHint(p);
    let s1 = await snap(p); remember('A seal', s1);
    if (!s1.seal) { notReached(A, 'choosing a card while the seal flies', `the seal landed before the hand was read (stage ${s1.stage})`); return; }
    ok(A, 'the hand is choosable again while the seal flies (data-stage choose and [data-card] present)', s1.stage === 'choose' && s1.cards > 0, `stage=${s1.stage} cards=${s1.cards}`);
    const st = await readState(p);
    const card = st.cards.find(x => x.effect === 'damage') ?? st.cards[0];
    if (!card) { notReached(A, 'launching a card while the seal flies', 'no [data-card] to choose'); return; }
    await p.keyboard.press(String(card.slot)); await sleep(80);
    const afterPick = await snap(p);
    ok(A, 'pressing a card number while the seal flies starts the card spell (a task is shown)', afterPick.inc !== null && afterPick.inc.text === card.text, `inc=${afterPick.inc?.text} want=${card.text}`);
    let typedGrew = false; let launched = null; let sealGoneEarly = false;
    for (const ch of card.text) {
      if (qaCancelled()) break;
      const before = await snap(p);
      if (!before.seal) { sealGoneEarly = true; break; }
      await p.keyboard.press(ch); await sleep(40);
      const after = await snap(p); remember('A cast', after);
      if (after.inc && (after.inc.typed ?? '').length > (before.inc?.typed ?? '').length) typedGrew = true;
    }
    ok(A, 'typing a card while the seal flies grows data-typed', typedGrew, sealGoneEarly ? 'seal landed before the card was typed' : '');
    for (let i = 0; i < 40 && !qaCancelled(); i++) {
      const sn = await snap(p); remember('A launch', sn);
      const own = sn.packets.find(x => x.from === 'a' && !isSeal(x));
      if (own) { launched = { seal: sn.seal, own: own.text }; break; }
      if (!sn.seal) break;
      await sleep(25);
    }
    ok(A, 'a card is launched (an own non-seal [data-packet][data-from=a]) BEFORE the seal arrives', launched !== null && launched.seal !== null, launched ? `${launched.own} while "${launched.seal}"` : 'no own non-seal packet seen while the seal flew');
    // The seal arrives and the practice is won.
    const end = await playBattle(p, { wpm: 120, err: 0, seed: 22, maxMs: 20000, hintReadMs: 450, ult: false, stopWhen: () => qaCancelled() });
    for (let i = 0; i < 60 && !qaCancelled(); i++) { if (await p.locator('[data-outcome]').count()) break; await sleep(100); }
    const outcome = await p.locator('[data-outcome]').first().getAttribute('data-outcome').catch(() => null);
    ok(A, 'the seal arrives and the practice is won ([data-outcome]=won)', outcome === 'won', `outcome=${outcome} bot=${end.ended}`);
    await shot(p, 'v3-combat-A-won');
    ok(A, 'no external requests and no page errors', h.external.length === 0 && h.errors.length === 0, [...h.external, ...h.errors].join(' | ').slice(0, 300));
  } finally { await h.close(); }
}

// ================================================================== C: reduced motion
async function partC() {
  const C = 'C';
  const h = await track({ reducedMotion: 'reduce' });
  const p = h.page;
  try {
    const s0 = await reachSealFlight(h, C);
    if (!s0) { notReached(C, 'seal flight under reduced motion', 'no [data-seal-flight]'); return; }
    ok(C, 'the app reports reduced motion (data-motion=reduce)', s0.motion === 'reduce', String(s0.motion));
    const anims = await p.evaluate(() => {
      const root = document.querySelector('[data-battle]');
      const all = document.getAnimations().filter(a => { const t = a.effect?.target; return t && root?.contains(t); });
      const mk = a => `${a.constructor.name}:${a.animationName ?? a.transitionProperty ?? ''}:${a.playState}`;
      return { cssAnimations: all.filter(a => a.constructor.name === 'CSSAnimation' && a.playState === 'running').map(mk), transitions: all.filter(a => a.constructor.name === 'CSSTransition' && a.playState === 'running').map(mk), other: all.filter(a => !['CSSAnimation', 'CSSTransition'].includes(a.constructor.name) && a.playState === 'running').map(mk) };
    });
    ok(C, 'no running CSS animations on [data-battle] descendants (element.getAnimations())', anims.cssAnimations.length === 0 && anims.other.length === 0, JSON.stringify(anims).slice(0, 300));
    await sleep(300);
    const s1 = await snap(p); remember('C seal', s1);
    ok(C, 'the seal text stays visible under reduced motion', /Your final seal is in flight: lands in [\d.]+s/.test(s1.seal ?? ''), String(s1.seal));
    ok(C, 'packet labels stay visible under reduced motion (own FINAL SEAL packet)', s1.packets.some(x => x.from === 'a' && isSeal(x)), JSON.stringify(s1.packets.map(x => x.text)));
    ok(C, 'the hand stays usable under reduced motion', s1.stage === 'choose' && s1.cards > 0, `stage=${s1.stage} cards=${s1.cards}`);
    await shot(p, 'v3-combat-C-reduced');
  } finally { await h.close(); }
}

// ================================================================== D + E (+ B on a windup, lethal probe): the Devil at its default pace
async function partDE() {
  const D = 'D'; const E = 'E'; const B = 'B';
  const h = await track();
  const p = h.page;
  try {
    await useVirtualClock(p);
    await p.goto(`${BASE}/?seed=11`);
    await p.locator('[data-action=practice]').click();
    await p.waitForFunction(() => document.querySelector('[data-screen]')?.getAttribute('data-screen') === 'practice');
    await p.locator('[data-rival=devil]').click();
    const stated = Number((await p.locator('[data-pace]').first().textContent()) ?? NaN);
    const tile = (await p.locator('[data-rival=devil]').innerText()).replace(/\s+/g, ' ');
    const WPM = CHAPTER_BALANCE.devil.wpm;
    ok(E, `Practice states the Devil's pace and it equals CHAPTER_BALANCE.devil.wpm (${WPM})`, stated === WPM, `stated ${stated}`);
    ok(E, `the Devil tile states "${WPM} WPM"`, tile.includes(`${WPM} WPM`), tile);
    await p.locator('[data-action=start-practice]').click();
    await p.waitForFunction(() => document.querySelector('[data-screen]')?.getAttribute('data-screen') === 'battle');
    await p.waitForSelector('[data-card]');

    const order = []; // distinct consecutive steps seen: windup, flight, recovery, stagger
    const push = k => { if (order.at(-1) !== k) order.push(k); };
    let prev = null; let measuredMs = 0; let measuredChars = 0; let pairs = 0;
    // During an ACTIVE player curse the engine deliberately slows the rival (BossPlan.defenceTempo, a fair action window),
    // so the honest base pace is measured only on samples with no active curse; the curse-time rate is reported separately.
    let curseMs = 0; let curseChars = 0;
    const trans = []; // { t, from, to } step transitions seen on the Rival casting meter
    const fresh = []; // page times at which a just-launched rival packet (pos >= 0.9, it flies from 1 to 0) is on the lane
    let lastStep = null;
    let pauseDone = false; let lethalSeen = false; let lethalProbed = false; let paceBShown = null; let everMove = false;
    const virtStart = (await snap(p)).t;
    for (let i = 0; i < 1800 && !qaCancelled() && left() > 20000; i++) {
      const s = await snap(p); remember('DE idle', s);
      if (s.screen !== 'battle') break;
      if (s.dialog === 'hint') { await dismissHint(p); prev = null; continue; }
      if (s.dialog) { prev = null; await sleep(100); continue; }
      const txt = s.cast?.text ?? '';
      const mw = /^WINDUP · (.+?)(?: ×\d+)? ([\d.]+)\/(\d+)$/.exec(txt);
      const step = mw ? 'windup' : /^OPENING/.test(txt) ? 'recovery' : /^STAGGERED/.test(txt) ? 'stagger' : null;
      if (step) { everMove = true; push(step); if (lastStep && lastStep !== step) trans.push({ t: s.t, from: lastStep, to: step }); lastStep = step; }
      if (s.packets.some(x => x.from === 'b')) push('flight');
      if (s.packets.some(x => x.from === 'b' && Number(x.pos) >= 0.9)) fresh.push(s.t);
      if (mw && paceBShown === null && s.paceB) paceBShown = s.paceB;
      const cur = mw ? { name: mw[1], typed: Number(mw[2]), t: s.t } : null;
      // clear = no curse region at all (no telegraph, active curse or result) and no jinx telegraph: the contract rate applies.
      if (cur) { cur.curse = s.curse === 'active'; cur.clear = s.curse === null && !s.jinx; }
      if (cur && prev && prev.name === cur.name && cur.typed >= prev.typed && cur.t > prev.t && cur.t - prev.t <= 500) {
        if (cur.clear && prev.clear) { measuredMs += cur.t - prev.t; measuredChars += cur.typed - prev.typed; pairs++; }
        else if (cur.curse && prev.curse) { curseMs += cur.t - prev.t; curseChars += cur.typed - prev.typed; }
      }
      prev = cur;
      // B: pause during the windup
      if (!pauseDone && cur && cur.typed >= 2) {
        pauseDone = true;
        await p.keyboard.press('Escape'); await sleep(100);
        const z1 = await snap(p); remember('B windup pause', z1);
        await sleep(1000);
        const z2 = await snap(p);
        ok(B, 'Esc during the rival windup opens the pause dialog', z1.dialog === 'pause', String(z1.dialog));
        ok(B, 'paused: lane positions (data-pos) and the Rival casting meter text/value do not change over 1 s of virtual clock', z1.dialog === 'pause' && freezeKey(z1) === freezeKey(z2), `${z1.cast?.text} -> ${z2.cast?.text}`);
        await p.keyboard.press('Escape'); await sleep(150);
        const z3 = await snap(p);
        const typedOf = x => Number(/([\d.]+)\/\d+$/.exec(x.cast?.text ?? '')?.[1] ?? NaN);
        ok(B, 'resume continues the windup (dialog closed, the rival meter moves again or the move has launched)', z3.dialog === null && (typedOf(z3) > typedOf(z2) || !/^WINDUP/.test(z3.cast?.text ?? '') || z3.packets.some(x => x.from === 'b')), `${z2.cast?.text} -> ${z3.cast?.text}`);
        prev = null; continue;
      }
      // Lethal probe: a lethal incoming packet must not lock typing.
      if (s.packets.some(x => x.lethal === 'in' && x.from === 'b')) lethalSeen = true;
      if (lethalSeen && !lethalProbed && !s.dialog && s.stage === 'choose' && s.cards > 0) {
        lethalProbed = true;
        const st = await readState(p);
        const card = st.cards.find(x => x.effect === 'damage') ?? st.cards[0];
        await p.keyboard.press(String(card.slot)); await sleep(80);
        const a = await snap(p);
        const first = card.text[0];
        await p.keyboard.press(first); await sleep(60);
        const b2 = await snap(p);
        ok(D, 'with a lethal incoming packet ([data-lethal]) on the lane, a key still changes data-typed', (b2.inc?.typed ?? '').length > (a.inc?.typed ?? '').length, `typed "${a.inc?.typed}" -> "${b2.inc?.typed}"`);
        prev = null; continue;
      }
      const virtMs = s.t - virtStart;
      if (measuredMs >= 10000 && order.includes('recovery') && order.includes('flight') && pauseDone && trans.filter(x => x.from === 'windup' && x.to === 'recovery').length >= 2) break;
      if (virtMs >= 80000) break;
      await sleep(50);
    }
    await shot(p, 'v3-combat-DE-devil');

    // ---- D
    if (!everMove) {
      pend(D, 'the rival move view changes through windup -> flight -> recovery', 'rival move view (botMoveView) not rendered (the "Rival casting" meter never showed WINDUP / OPENING text)');
    } else {
      ok(D, 'the Rival casting meter shows a WINDUP with progress (typed/chars)', order.includes('windup'), order.join(' > '));
      ok(D, 'the launch is visible as a rival packet in the lane ([data-packet][data-from=b])', order.includes('flight'), order.join(' > '));
      ok(D, 'the recovery is shown ("OPENING" on the Rival casting meter)', order.includes('recovery'), order.join(' > '));
      // Flight and recovery overlap (the rival recovers while its packet flies), so the order is checked per launch:
      // every windup -> recovery transition must come with a freshly launched rival packet within 0.6 s.
      const launches = trans.filter(x => x.from === 'windup' && x.to === 'recovery');
      const withPacket = launches.filter(x => fresh.some(t => t >= x.t - 100 && t <= x.t + 600));
      ok(D, 'each windup ends in a launch: the meter goes WINDUP -> OPENING and a just-launched rival packet is on the lane within 0.6 s', launches.length >= 2 && withPacket.length === launches.length, `${withPacket.length}/${launches.length} launches with a fresh packet; transitions ${trans.slice(0, 12).map(x => x.from + '>' + x.to).join(', ')}`);
      ok(D, 'recovery (OPENING) only follows a windup or a stagger, never comes from nowhere', trans.filter(x => x.to === 'recovery').every(x => x.from === 'windup' || x.from === 'stagger'), trans.filter(x => x.to === 'recovery').map(x => x.from).join(','));
    }
    // Lethal probe, AFTER the E samples are taken (typos add characters to the rival windup and would corrupt E).
    // Real input only: choose a card and press wrong keys (each costs typo damage) until Spirit is low, then wait for a
    // rival damage packet the UI marks data-lethal=in (Lane.tsx: in = would end me, out = finishing), clear the wrong keys with Backspace, and press the next correct key.
    let lethal = { lowest: null, wrongKeys: 0, seenAt: null, ended: null };
    if (!lethalProbed) {
      const LOW = 22; // Devil Hellfire damage (BOSS_PLANS.devil), so one in-flight packet can reach the remaining Spirit
      for (let i = 0; i < 2000 && !qaCancelled() && left() > 15000; i++) {
        const st = await readState(p);
        const s = await snap(p);
        if (st.screen !== 'battle') { lethal.ended = `screen ${st.screen} outcome ${s.outcome}`; break; }
        if (st.dialog === 'hint') { await dismissHint(p); continue; }
        if (st.dialog) { await sleep(100); continue; }
        lethal.lowest = lethal.lowest === null ? st.spirit : Math.min(lethal.lowest, st.spirit);
        const isLethal = s.packets.some(x => x.lethal === 'in' && x.from === 'b');
        if (isLethal && lethal.seenAt === null) lethal.seenAt = st.spirit;
        if (st.stage === 'choose' && st.cards.length) { const card = st.cards.find(x => x.effect === 'damage') ?? st.cards[0]; await p.keyboard.press(String(card.slot)); await sleep(60); continue; }
        if (st.stage !== 'cast' || !st.inc?.text) { await sleep(60); continue; }
        if (isLethal) {
          for (let k = 0; k < 12 && ((await readState(p)).inc?.wrong ?? '') !== ''; k++) { await p.keyboard.press('Backspace'); await sleep(20); }
          const a = await snap(p);
          if (!a.packets.some(x => x.lethal === 'in' && x.from === 'b') || !a.inc || a.inc.wrong) { continue; }
          const next = a.inc.text[a.inc.typed.length];
          await p.keyboard.press(next); await sleep(40);
          const b2 = await snap(p); remember('D lethal', b2);
          lethalProbed = true;
          ok(D, 'with a lethal incoming packet ([data-lethal]) on the lane, the next correct key still changes data-typed', (b2.inc?.typed ?? '').length > a.inc.typed.length, `Spirit ${st.spirit}; typed "${a.inc.typed}" -> "${b2.inc?.typed}" (${lethal.wrongKeys} real wrong keys used to lower Spirit)`);
          await shot(p, 'v3-combat-D-lethal');
          break;
        }
        if (st.spirit > LOW) {
          const want = st.inc.text[(st.inc.typed ?? '').length] ?? 'a';
          const wrongKey = want === 'q' ? 'z' : 'q';
          if ((st.inc.wrong ?? '').length >= 8) await p.keyboard.press('Backspace');
          else { await p.keyboard.press(wrongKey); lethal.wrongKeys++; }
          await sleep(40);
        } else await sleep(50);
      }
      console.log(`INFO  D lethal probe: ${JSON.stringify(lethal)}`);
    }
    if (!lethalProbed) notReached(D, 'a lethal incoming packet did not lock typing', `no probe after real typos: ${JSON.stringify(lethal)}`);

    // ---- E
    if (!everMove || pairs === 0) {
      pend(E, "the rival's typed characters advance at the stated pace", 'rival typed characters not visible (no WINDUP typed/chars text in the Rival casting meter)');
    } else {
      const cps = measuredChars / (measuredMs / 1000);
      const want = WPM * 5 / 60;
      ok(E, `measured over ${(measuredMs / 1000).toFixed(1)} s of windup (${pairs} samples) the rival types ${want} chars/s (CHAPTER_BALANCE.devil.wpm ${WPM} x 5 / 60) within 10 %`, measuredMs >= 5000 && Math.abs(cps - want) <= want * 0.1, `measured ${cps.toFixed(2)} chars/s over ${(measuredMs / 1000).toFixed(1)} s`);
      console.log(`INFO  E: during an active player curse the rival typed ${curseMs > 0 ? (curseChars / (curseMs / 1000)).toFixed(2) : 'n/a'} chars/s over ${(curseMs / 1000).toFixed(1)} s (engine defenceTempo slows it on purpose)`);
      ok(E, `the rival's own pace label ([data-pace=b]) states ${WPM} WPM`, paceBShown !== null && paceBShown.includes(`${WPM} WPM`), String(paceBShown));
    }
    ok(E, 'no external requests and no page errors', h.external.length === 0 && h.errors.length === 0, [...h.external, ...h.errors].join(' | ').slice(0, 300));
  } finally { await h.close(); }
}

// ================================================================== F: no raw ids in the strip or visible battle text
function partF() {
  const F = 'F';
  const hits = (arr, rx) => arr.filter(x => rx.test(x.text)).map(x => `${x.where}: ${(rx.exec(x.text) ?? [''])[0]}`);
  const sBad = hits(stripTexts, RAW); const bBad = hits(battleTexts, RAW);
  ok(F, `the event strip never matches ${RAW} (${stripTexts.length} strip reads)`, stripTexts.length > 0 && sBad.length === 0, sBad.length ? [...new Set(sBad)].slice(0, 5).join(' | ') : stripTexts.length ? '' : 'no strip read');
  ok(F, `visible battle text never matches the raw-id pattern (${battleTexts.length} reads)`, battleTexts.length > 0 && bBad.length === 0, bBad.length ? [...new Set(bBad)].slice(0, 5).join(' | ') : battleTexts.length ? '' : 'no battle text read');
  const longNum = meterTexts.filter(x => /\d+\.\d{3,}/.test(x.text)).map(x => x.text);
  ok(F, 'the Rival casting meter prints no unrounded numbers (no 3+ decimals)', meterTexts.length > 0 && longNum.length === 0, longNum.length ? [...new Set(longNum)].slice(0, 2).join(' | ') : '');
}

// ---------------------------------------------------------------------------------------------------------------------
async function guarded(name, minLeftMs, fn) {
  if (qaCancelled()) return;
  if (left() < minLeftMs) { notReached(name, 'part run', `only ${Math.round(left() / 1000)} s of the ${QA_MAX_MS / 1000} s budget left`); return; }
  try { await fn(); } catch (e) { c.ok(`${name}: part completed without an exception`, false, String(e?.stack ?? e).slice(0, 400)); }
}
await guarded('A/B', 60000, partA);
await guarded('C', 45000, partC);
await guarded('D/E', 30000, partDE);
partF();
for (const l of pending) console.log(l.includes('PENDING') ? `PENDING  ${l}` : `NOT REACHED  ${l}`);
await qaFinish({ pending, budgetMs: QA_MAX_MS, usedMs: Date.now() - T0 });
