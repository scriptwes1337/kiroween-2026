// Feedback QA (REQ-FDB-01..08, REQ-BAT-02, REQ-LAY-04): panic portraits, typo cost and assist, reset warning and shake,
// reduced motion, pause freezing, the Soulfire cut-in, launch vs arrival text, no raw ids in the event strip, and
// legibility from computed styles. Real keys only. Time moves ONLY through Playwright's clock (page.clock.runFor): after the
// page is set up the clock is paused, so every duration below is exact engine time, not wall time. The public ?seed= aid
// on Practice makes the rival's order repeatable. Nothing is injected into game state.
// Parts run in parallel browser contexts, each with its own clock (so this file never uses the shared sleep() except in part U,
// whose bot (qa/lib/bot.mjs) sleeps through it).
import { launch, Checks, shot, useVirtualClock } from './lib/chrome.mjs';
import { playBattle, readState } from './lib/bot.mjs';
import { startPractice } from './lib/practice.mjs';
import { BALANCE } from '../src/shared/engine/balance.ts';

// ---- bounded-run harness (same block in layout, keyboard-focus, privacy and feedback) -------------------------------
// Global wall-clock limit (env QA_MAX_MS, default 120000 ms). On timeout, SIGINT, SIGTERM, an uncaught exception or an
// unhandled rejection the partial result is saved as a FAILURE, every browser this script opened is closed (only those),
// and the process exits (124/130/143/1). Pages get a 10 s default action timeout so a failed locator cannot hang.
const QA_MAX_MS = Number(process.env.QA_MAX_MS ?? 120000);
const c = new Checks('feedback', QA_MAX_MS + 30000);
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
const ok = (part, label, cond, detail = '') => c.ok(`${part}: ${label}`, cond, detail);
const notReached = (part, label, why) => c.ok(`${part}: ${label}`, false, `NOT REACHED: ${why}`);

/** Pauses the page clock a moment after setup. From here on time passes only through runFor(). */
async function freeze(p) { const t = await p.evaluate(() => Date.now()); await p.clock.pauseAt(t + 500); }
/** Advances in 50 ms steps (rAF fires inside every step) so frame-rate-dependent effects are reflected in the DOM. */
async function adv(p, ms) { let left = ms; while (left > 0 && !qaCancelled()) { const d = Math.min(50, left); await p.clock.runFor(d); left -= d; } }

/** One read of everything a player can see that these checks need. */
const snap = p => p.evaluate(() => {
  const q = s => document.querySelector(s);
  const qa = s => [...document.querySelectorAll(s)];
  const meters = qa('[data-region=hud] [role=meter]');
  const spirit = Number(meters[0]?.getAttribute('aria-valuenow'));
  const foe = Number(meters[meters.length - 1]?.getAttribute('aria-valuenow'));
  const castEl = q('[role=meter][aria-label="Rival casting"]');
  // Combat v3 meter: text "WINDUP · <move>[ ×n] typed/chars", bar fill width = typed / chars (unrounded). Read in standard
  // words (5 characters) so the 0.4-word typo assist (BALANCE.assistWords = 2 characters) keeps its meaning.
  // The move length in characters is the meter's aria-valuemax; aria-valuenow is the rounded typed count, so the exact
  // fraction is read from the fill bar (the last width-styled child; the trail before it may lag behind on purpose).
  const castChars = Number(castEl?.getAttribute('aria-valuemax') ?? 0);
  const castWords = /^WINDUP/.test((castEl?.textContent ?? '').trim()) ? castChars / 5 : 0;
  const fill = [...(castEl?.querySelectorAll('[style*=width]') ?? [])].at(-1)?.getAttribute('style') ?? '';
  const pct = Number(/width:\s*([\d.]+)%/.exec(fill)?.[1] ?? NaN);
  const inc = q('p[data-text]');
  const dlg = q('dialog[open]');
  return {
    spirit, foe, castWords, cast: castWords ? (pct / 100) * castWords : NaN, soulfire: Number(meters.find(m => m.getAttribute('aria-label') === 'Soulfire')?.getAttribute('aria-valuenow')),
    // v3: the wizard is either the painted portrait (span[data-avatar=painted]) or the drawn one (svg[data-avatar=custom]).
    wizPanicStage: q('[data-role=you] [data-avatar][data-panic]')?.getAttribute('data-panic') ?? null,
    wizPanicHud: q('[data-region=hud] [data-avatar][data-panic]')?.getAttribute('data-panic') ?? null,
    bossStage: q('[data-role=target] img')?.getAttribute('src') ?? null,
    bossHud: q('[data-region=hud] [role=img]:not([data-avatar]) img')?.getAttribute('src') ?? null,
    packets: qa('[data-packet]').map(e => ({ kind: e.getAttribute('data-packet'), from: e.getAttribute('data-from'), pos: e.getAttribute('data-pos'), text: e.textContent })),
    strip: q('[data-event-strip]')?.textContent ?? '',
    stats: q('[data-stats]')?.innerText.replace(/\s+/g, ' ') ?? '',
    cue: q('[data-typing-cue]')?.textContent ?? null,
    inc: inc ? { text: inc.getAttribute('data-text'), typed: inc.getAttribute('data-typed'), wrong: inc.getAttribute('data-wrong') } : null,
    dialog: dlg?.getAttribute('data-dialog') ?? null,
    dialogText: dlg?.innerText ?? '',
    stage: q('[data-battle]')?.getAttribute('data-stage') ?? null,
    phase: q('[data-battle]')?.getAttribute('data-phase') ?? null,
  };
});
const stress = src => /-stress\./.test(src ?? '');

/** The shaking / flashing state of the typing area, read from computed styles and the Web Animations API. */
const shakeInfo = p => p.evaluate(() => {
  const q = s => document.querySelector(s);
  const info = el => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      name: cs.animationName, duration: cs.animationDuration, translate: cs.translate, transform: cs.transform, fontSize: parseFloat(cs.fontSize), text: el.textContent?.trim(),
      visible: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none',
      anims: el.getAnimations().map(a => ({ name: a.animationName, current: Number(a.currentTime), duration: Number(a.effect.getComputedTiming().duration), state: a.playState })),
    };
  };
  const field = q('[data-error]');
  const fcs = field ? getComputedStyle(field) : null;
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(fcs?.outlineColor ?? '');
  return {
    again: info(q('[data-start-again]')), echo: info(q('[data-echo]')), cue: info(q('[data-typing-cue]')),
    field: field ? { error: field.getAttribute('data-error'), outlineStyle: fcs.outlineStyle, outlineWidth: parseFloat(fcs.outlineWidth), outlineColor: fcs.outlineColor, red: m ? Number(m[1]) > 120 && Number(m[1]) > 2 * Number(m[2]) && Number(m[1]) > 2 * Number(m[3]) : false, translate: fcs.translate, animation: fcs.animationName } : null,
    motion: q('[data-screen]')?.getAttribute('data-motion'),
    curse: q('[data-region=curse]') ? { kind: q('[data-region=curse]').getAttribute('data-curse'), phase: q('[data-region=curse]').getAttribute('data-phase'), index: Number(q('[data-curse-keys]')?.getAttribute('data-index') ?? -1), keys: q('[data-curse-keys]')?.getAttribute('data-curse-keys')?.split(',') ?? null } : null,
  };
});

const typeRest = async (p, A, until = 400) => {
  for (let i = 0; i < until; i++) {
    const s = await snap(p);
    if (!s.inc || s.inc.typed === s.inc.text) return s;
    if (s.inc.wrong) { await p.keyboard.press('Backspace'); await A(20); continue; }
    await p.keyboard.press(s.inc.text[s.inc.typed.length]); await A(20);
  }
  return snap(p);
};

// ================================================================== P: panic, typo cost, assist, Backspace, pause, launch and arrival
async function partP() {
  const P = 'P';
  const h = await track(); const p = h.page;
  const A = ms => adv(p, ms);
  try {
    await p.clock.install();
    await startPractice(p, { rival: 'moth', wpm: 10, seed: 1 });
    await freeze(p);
    const st = await readState(p);
    const pick = st.cards.filter(x => x.effect === 'damage').sort((a, b) => a.text.length - b.text.length)[0];
    await p.keyboard.press(String(pick.slot)); await A(100);
    let s = await snap(p);
    ok(P, 'a spell is chosen and its text is shown', s.stage === 'cast' && s.inc?.text === pick.text, pick.text);
    for (const ch of pick.text.slice(0, 2)) { await p.keyboard.press(ch); await A(30); }
    await A(100);
    const s0 = await snap(p);
    ok(P, 'before the typo neither portrait shows panic (wizard stage/HUD data-panic=false, boss image has no -stress)', s0.wizPanicStage === 'false' && s0.wizPanicHud === 'false' && !stress(s0.bossStage) && !stress(s0.bossHud), `${s0.wizPanicStage}/${s0.wizPanicHud} ${s0.bossStage}`);
    await p.keyboard.press('#'); // a real wrong key
    const s1 = await snap(p);
    ok(P, 'right after the typo the wizard shows the panic portrait (stage and HUD data-panic=true)', s1.wizPanicStage === 'true' && s1.wizPanicHud === 'true', `${s1.wizPanicStage}/${s1.wizPanicHud}`);
    ok(P, 'a player typo does not put the boss in panic', !stress(s1.bossStage) && !stress(s1.bossHud));
    ok(P, 'Black Veil typo costs 2 Spirit (REQ-BAT-02)', s0.spirit - s1.spirit === 2, `${s0.spirit} -> ${s1.spirit}`);
    const dCast = s1.cast - s0.cast;
    ok(P, 'the Rival casting meter jumps by 0.4 words at the typo (read with no time passing, so the baseline slope adds 0)', Math.abs(dCast - 0.4) < 0.02, `+${dCast.toFixed(3)} words of ${s1.castWords}`);
    ok(P, 'a wrong key shows a cue in the typing strip and red pending text', Boolean(s1.cue) && s1.inc?.wrong === '#', `cue="${s1.cue}" wrong="${s1.inc?.wrong}"`);
    await shot(p, 'feedback-panic-typo');
    await A(900);
    const s2 = await snap(p);
    ok(P, 'panic is still shown at 0.9 s of engine time', s2.wizPanicStage === 'true' && s2.wizPanicHud === 'true', `${s2.wizPanicStage}/${s2.wizPanicHud}`);
    const slope = (s2.cast - s1.cast) / 0.9;
    await A(200);
    const s3 = await snap(p);
    ok(P, 'panic is gone at 1.1 s (stage and HUD)', s3.wizPanicStage === 'false' && s3.wizPanicHud === 'false', `${s3.wizPanicStage}/${s3.wizPanicHud}`);
    ok(P, 'baseline slope of the rival meter is positive when no typo happens (rival at 10 WPM)', slope > 0, `${slope.toFixed(3)} words/s`);
    // Backspace repairs the red text; Spirit and accuracy stay.
    const acc1 = s3.stats; const sp1 = s3.spirit;
    await p.keyboard.press('Backspace'); await A(60);
    const s4 = await snap(p);
    ok(P, 'Backspace removes the red pending text', s4.inc?.wrong === '', `wrong="${s4.inc?.wrong}"`);
    ok(P, 'Backspace does not refund Spirit', s4.spirit === sp1, `${sp1} -> ${s4.spirit}`);
    // Only accuracy is compared: the pace beside it is a rolling 10 s window and changes with time on its own.
    const accOf = t => /Accuracy ([\d.]+%)/.exec(t)?.[1];
    ok(P, 'Backspace does not recover accuracy (history is not erased)', accOf(s4.stats) === accOf(acc1) && accOf(acc1) !== undefined && accOf(acc1) !== '100%', `"${acc1}" -> "${s4.stats}"`);
    // Panic boundaries a second time, plus the pause freeze.
    await p.keyboard.press('#');
    await A(950);
    let sp = await snap(p);
    ok(P, 'panic at 0.95 s is still on (exact one-second window)', sp.wizPanicStage === 'true', sp.wizPanicStage);
    await A(100);
    sp = await snap(p);
    ok(P, 'panic at 1.05 s is off', sp.wizPanicStage === 'false', sp.wizPanicStage);
    await p.keyboard.press('Backspace'); await A(30);
    await p.keyboard.press('#'); await A(300); // 0.7 s of panic left
    const bP = await snap(p);
    await p.keyboard.press('Escape'); await A(100);
    const pz = await snap(p);
    ok(P, 'Esc opens the Paused dialog', pz.dialog === 'pause', pz.dialog);
    await shot(p, 'feedback-pause');
    await A(2000);
    const pz2 = await snap(p);
    ok(P, 'while paused the panic portrait stays frozen on after 2 s of clock', pz.wizPanicStage === 'true' && pz2.wizPanicStage === 'true' && pz2.wizPanicHud === 'true', `${pz.wizPanicStage} -> ${pz2.wizPanicStage}`);
    ok(P, 'while paused the Rival casting meter does not move', pz2.cast === pz.cast, `${pz.cast} -> ${pz2.cast}`);
    ok(P, 'while paused Spirit does not change', pz2.spirit === pz.spirit && bP.spirit >= pz.spirit, `${pz.spirit} -> ${pz2.spirit}`);
    await p.keyboard.press('Escape'); await A(100);
    const rs = await snap(p);
    ok(P, 'Escape in the Paused dialog resumes the battle', rs.dialog === null && rs.phase === 'playing', `${rs.dialog}/${rs.phase}`);
    ok(P, 'after resume panic is still on (only about 0.2 s have run since the typo)', rs.wizPanicStage === 'true', rs.wizPanicStage);
    await A(900);
    const rs2 = await snap(p);
    ok(P, 'after resume panic ends once its remaining time has run', rs2.wizPanicStage === 'false', rs2.wizPanicStage);
    ok(P, 'after resume the rival meter moves again', rs2.cast > rs.cast, `${rs.cast.toFixed(3)} -> ${rs2.cast.toFixed(3)}`);
    // Failed word: Space inside an unfinished word after a repair.
    await p.keyboard.press('Backspace'); await A(30);
    const sw0 = await snap(p);
    const inc0 = (await readState(p)).inc;
    await p.keyboard.press('#'); await A(50);
    const fw = await shakeInfo(p); const fws = await snap(p); const inc1 = (await readState(p)).inc;
    ok(P, 'failed word (typo in a cast): the typing area shows a cue within 100 ms (REQ-FDB-06)', Boolean(fws.cue), `cue="${fws.cue}"`);
    ok(P, 'failed word: the typing text shakes (a CSS animation is running on [data-echo]) and lasts <= 400 ms', fw.echo?.name !== 'none' && fw.echo.anims.length > 0 && parseFloat(fw.echo.duration) * 1000 <= 400, JSON.stringify(fw.echo));
    ok(P, 'failed word: the typing field gets the red edge (data-error and a red outline)', fw.field?.error === 'true' && fw.field.outlineStyle !== 'none' && fw.field.outlineWidth >= 2 && fw.field.red, JSON.stringify(fw.field));
    // Spec decision (REQ-FDB-06): START AGAIN is for ordered challenges that truly restart (bones, storm). An ordinary word typo keeps
    // the typed word so Backspace can repair it, and its cue is "FIX THE WORD: Backspace". (An earlier version of this check expected START AGAIN here; that run's failure is preserved in raw/.)
    ok(P, 'failed word: the cue says FIX THE WORD and names Backspace (ordinary word typos are repaired, not restarted)', /FIX THE WORD/i.test(fws.cue ?? '') && /Backspace/i.test(fws.cue ?? ''), `cue="${fws.cue}" spirit ${sw0.spirit}->${fws.spirit}`);
    ok(P, 'failed word: the word typed so far is retained for repair (typed text unchanged, the wrong key is pending text), nothing was reset', Boolean(inc0 && inc1) && inc1.typed === inc0.typed && inc1.wrong === '#', `before typed="${inc0?.typed}" wrong="${inc0?.wrong}"; after typed="${inc1?.typed}" wrong="${inc1?.wrong}"`);
    ok(P, 'failed word: the cue does NOT say START AGAIN (that title is reserved for bones and storm restarts)', !/START AGAIN/.test(fws.cue ?? ''), `cue="${fws.cue}"`);
    await p.keyboard.press('Backspace'); await A(30);
    // Finish the spell: launch text, no rival loss before arrival, pause mid-flight, arrival text.
    const pre = await typeRest(p, A);
    ok(P, 'the spell was typed to the end with real keys', pre.inc === null || pre.inc.typed === pre.inc.text || pre.stage !== 'cast', `${pre.stage}`);
    const f0 = (await snap(p)).foe;
    const launched = await snap(p);
    // The UI merges the launch and the finished-card line: "<caster> casts <spell>: <n> damage at <target>. It lands in 2.8 seconds."
    // (the "<spell>: " part is optional so the plain engine wording also matches).
    const lm = /^(.+?) casts (?:(.+?): )?(\d+) damage at (.+?)\. It lands in 2\.8 seconds\.(?: .*)?$/.exec(launched.strip);
    ok(P, 'launch text names the caster, the damage, the target and "lands in 2.8 seconds"', Boolean(lm) && lm[4].length > 0, `"${launched.strip}"`);
    ok(P, 'launch text damage matches the card', Boolean(lm) && Number(lm[3]) === pick.dmg, `strip ${lm?.[3]} vs card ${pick.dmg}`);
    ok(P, 'my packet is in the lane after launch', launched.packets.some(x => x.from === 'a'), JSON.stringify(launched.packets));
    await shot(p, 'feedback-launch');
    let unchanged = true; let sawPos = 0; let mid = null; let arrived = null;
    for (let i = 0; i < 80; i++) {
      await A(50);
      const sn = await snap(p);
      const mine = sn.packets.filter(x => x.from === 'a');
      if (i === 8) {
        mid = sn; // about 0.45 s into flight: pause test
        await p.keyboard.press('Escape'); await A(100);
        const a1 = await snap(p);
        await A(2000);
        const a2 = await snap(p);
        ok(P, 'pause mid-flight: lane packet positions (data-pos) are frozen over 2 s of clock', JSON.stringify(a1.packets) === JSON.stringify(a2.packets) && a1.packets.length > 0, `${a1.packets.map(x => x.pos)} -> ${a2.packets.map(x => x.pos)}`);
        ok(P, 'pause mid-flight: the rival meter and rival Spirit are frozen', a1.cast === a2.cast && a1.foe === a2.foe, `${a1.cast} -> ${a2.cast}`);
        await p.keyboard.press('Escape'); await A(100);
        const a3 = await snap(p);
        ok(P, 'resume restores flight: the packet moves again', a3.dialog === null && a3.packets.some(x => x.from === 'a' && Number(x.pos) > Number(a2.packets.find(y => y.from === 'a').pos)), `${a2.packets.map(x => x.pos)} -> ${a3.packets.map(x => x.pos)}`);
        continue;
      }
      if (mine.length) sawPos++;
      if (sn.foe !== f0 && !arrived) { arrived = sn; break; }
      if (sn.foe !== f0) unchanged = false;
      if (!mine.length && i > 3) break;
    }
    ok(P, 'the rival Spirit meter does not change while my packet is in flight', unchanged && sawPos > 5, `${sawPos} samples at foe ${f0}`);
    if (!arrived) arrived = await snap(p);
    ok(P, 'the rival loses Spirit when the packet arrives', arrived.foe < f0, `${f0} -> ${arrived.foe}`);
    const im = /^(.+?)'s spell lands on (.+?): -(\d+) Spirit\.$/.exec(arrived.strip);
    ok(P, 'arrival text names sender, target and the Spirit lost ("-N Spirit")', Boolean(im), `"${arrived.strip}"`);
    ok(P, 'arrival text N equals the actual rival meter drop', Boolean(im) && Number(im[3]) === f0 - arrived.foe, `strip -${im?.[3]} vs meter ${f0}->${arrived.foe}`);
    ok(P, 'bot panic: the boss portrait switches to the stress image on impact (stage and HUD)', stress(arrived.bossStage) && stress(arrived.bossHud), `${arrived.bossStage} / ${arrived.bossHud}`);
    await shot(p, 'feedback-impact-boss-panic');
    await A(900);
    const b9 = await snap(p);
    ok(P, 'bot panic still on at ~0.9 s after impact', stress(b9.bossStage), b9.bossStage);
    await A(200);
    const b11 = await snap(p);
    ok(P, 'bot panic is off at ~1.1 s after impact', !stress(b11.bossStage) && !stress(b11.bossHud), `${b11.bossStage} / ${b11.bossHud}`);
    void mid;
  } catch (e) { ok(P, 'part ran without an exception', false, String(e).slice(0, 300)); }
  ok(P, 'no page errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();
}

// ================================================================== R: incoming packet label and arrival on the player
async function partR() {
  const P = 'R';
  const h = await track(); const p = h.page;
  const A = ms => adv(p, ms);
  try {
    await p.clock.install();
    await startPractice(p, { rival: 'miso', wpm: 150, seed: 1 });
    await freeze(p);
    let first = null; let spell = null; let before = null; let arrival = null;
    for (let i = 0; i < 400 && !arrival; i++) {
      await A(50);
      const s = await snap(p);
      if (s.dialog === 'hint') { await A(450); await p.keyboard.press('Enter'); await A(100); continue; }
      const inc = s.packets.filter(x => x.from === 'b');
      if (inc.length && !first) first = inc[0];
      const sp = inc.find(x => x.kind !== 'curse' && x.kind !== 'jinx');
      if (sp && !spell) { spell = sp; before = s; if (!spell) continue; }
      if (spell && before && /spell lands on/.test(s.strip) && s.spirit < before.spirit) arrival = s;
      if (spell && !arrival && s.packets.every(x => x.from !== 'b') && s.spirit < before.spirit) arrival = s;
      if (spell && before && !arrival && inc.length) before = { ...before, spirit: before.spirit };
    }
    ok(P, 'an incoming rival packet appeared', Boolean(first), first ? first.text : 'none within 20 s of engine time');
    if (first) console.log(`R: first incoming packet label: "${first.text}" (${first.kind})`);
    if (spell) console.log(`R: first incoming damage packet label: "${spell.text}"`);
    ok(P, 'incoming label shows source, damage and an arrival countdown (REQ-FDB-02): "<source>: N dmg · N.Ns" (v3: the arrow is an SVG chevron, so no ◀ glyph)', Boolean(spell) && /^(?:◀ )?\S+: \d+ dmg · \d+\.\ds$/.test(spell.text.trim()), spell ? `"${spell.text}"` : 'no incoming damage packet seen');
    if (!arrival) { notReached(P, 'an incoming spell reached the player', 'no arrival within budget'); }
    else {
      const m = /^(.+?)'s spell lands on (.+?): -(\d+) Spirit\.$/.exec(arrival.strip);
      ok(P, 'arrival on the player: strip names sender, target and "-N Spirit"', Boolean(m), `"${arrival.strip}"`);
      ok(P, 'arrival on the player: Spirit meter drops by the N in the strip', Boolean(m) && before.spirit - arrival.spirit >= Number(m[3]) && arrival.spirit < before.spirit, `strip -${m?.[3]}, meter ${before.spirit}->${arrival.spirit}`);
      ok(P, 'the hit wizard shows the panic portrait on arrival', arrival.wizPanicStage === 'true' && arrival.wizPanicHud === 'true', `${arrival.wizPanicStage}/${arrival.wizPanicHud}`);
      await shot(p, 'feedback-incoming-hit');
      await A(1100);
      ok(P, 'the hit wizard panic ends about 1.1 s after the hit', (await snap(p)).wizPanicStage === 'false');
    }
  } catch (e) { ok(P, 'part ran without an exception', false, String(e).slice(0, 300)); }
  ok(P, 'no page errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();
}

// ================================================================== B / S / M: curse hint ids and the ordered-curse reset
async function partCurse(P, seed, kind, { reduced = false } = {}) {
  const h = await track(reduced ? { reducedMotion: 'reduce' } : {}); const p = h.page;
  const A = ms => adv(p, ms);
  try {
    await p.clock.install();
    await startPractice(p, { rival: 'moth', wpm: 150, seed });
    await freeze(p);
    const RAW = /curse:[a-z]+|\bmemory\.|New: [a-z:]+[.\s]|^New: id/;
    // Wait for the first hint (the first curse arrives at ~6 s of engine time) or for the curse itself.
    let hintDone = false; let sawHint = false;
    for (let i = 0; i < 300; i++) {
      await A(50);
      const s = await snap(p);
      if (s.dialog === 'hint') {
        sawHint = true;
        ok(P, 'hint dialog text is player-facing prose (no raw id)', !RAW.test(s.dialogText) && /\w+ \w+ \w+/.test(s.dialogText), s.dialogText.replace(/\s+/g, ' ').slice(0, 160));
        ok(P, 'event strip while the hint is open has no raw id (no "curse:", "memory.", lowercase id after "New:")', !RAW.test(s.strip), `"${s.strip}"`);
        await shot(p, `feedback-hint-${kind}`);
        await A(450); await p.keyboard.press('Enter'); await A(150);
        const after = await snap(p);
        ok(P, 'event strip after the hint closes has no raw id', !RAW.test(after.strip) && after.dialog === null, `"${after.strip}" dialog=${after.dialog}`);
        hintDone = true; continue;
      }
      const sh = await shakeInfo(p);
      if (sh.curse?.phase === 'active') break;
    }
    if (!sawHint) notReached(P, 'the first-occurrence hint opened before the curse', 'no hint dialog');
    void hintDone;
    let sh = await shakeInfo(p);
    if (!sh.curse || sh.curse.phase !== 'active' || sh.curse.kind !== kind) { notReached(P, `an active ${kind} curse`, `curse=${JSON.stringify(sh.curse)}`); await h.close(); return; }
    ok(P, `an ordered ${kind} curse is active with its key order shown`, sh.curse.keys?.length >= 3, sh.curse.keys?.join(','));
    ok(P, 'motion mode matches the context', sh.motion === (reduced ? 'reduce' : 'full'), sh.motion);
    const keys = sh.curse.keys;
    const pool = kind === 'bones' ? ['j', 'k', 'l'] : ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
    const wrongFor = want => pool.find(k => k !== want);
    await p.keyboard.press(keys[0]); await A(60);
    sh = await shakeInfo(p);
    ok(P, 'a correct first key moves the index to 1', sh.curse.index === 1, `index ${sh.curse.index}`);
    const sBefore = await snap(p);
    await p.keyboard.press(wrongFor(keys[1])); await A(50);
    sh = await shakeInfo(p); const sAfter = await snap(p);
    ok(P, 'a wrong key returns the index to the first key', sh.curse.index === 0, `index ${sh.curse.index}`);
    ok(P, 'a wrong key costs 1 Spirit in a defence', sBefore.spirit - sAfter.spirit === 1, `${sBefore.spirit}->${sAfter.spirit}`);
    ok(P, 'the BIG warning "START AGAIN" is visible', Boolean(sh.again?.visible) && /START AGAIN/.test(sh.again.text), JSON.stringify(sh.again));
    ok(P, 'the START AGAIN warning is >= 22 px computed', (sh.again?.fontSize ?? 0) >= 22, `${sh.again?.fontSize}px`);
    ok(P, 'the typing strip cue also says START AGAIN', /START AGAIN/.test(sh.cue?.text ?? ''), `cue="${sh.cue?.text}" ${sh.cue?.fontSize}px`);
    ok(P, 'the typing field has the red edge (data-error=true, solid red outline >= 2 px)', sh.field?.error === 'true' && sh.field.outlineStyle !== 'none' && sh.field.outlineWidth >= 2 && sh.field.red, JSON.stringify(sh.field));
    ok(P, 'the pending wrong-input panic portrait swaps (data-panic=true)', sAfter.wizPanicStage === 'true' && sAfter.wizPanicHud === 'true', `${sAfter.wizPanicStage}/${sAfter.wizPanicHud}`);
    if (!reduced) {
      ok(P, 'the typing text has a shake animation within ~100 ms (computed animationName)', sh.echo?.name !== 'none' && sh.echo.anims.length > 0, `animationName=${sh.echo?.name} anims=${JSON.stringify(sh.echo?.anims)}`);
      ok(P, 'the shake lasts <= 400 ms (computed animationDuration)', parseFloat(sh.echo?.duration) * 1000 <= 400 && sh.echo.anims.every(a => a.duration <= 400), `${sh.echo?.duration}`);
      ok(P, 'the START AGAIN badge shakes too and also lasts <= 400 ms', sh.again?.name !== 'none' && parseFloat(sh.again.duration) * 1000 <= 400, `${sh.again?.name} ${sh.again?.duration}`);
      await shot(p, `feedback-reset-${kind}`);
      const t1 = sh.echo.anims[0]?.current ?? NaN;
      await A(100); await p.keyboard.press(keys[0]); await A(100); // about 250-300 ms after the first wrong key
      const mid = (await shakeInfo(p)).echo;
      await p.keyboard.press(wrongFor(keys[1])); await A(20);
      sh = await shakeInfo(p);
      const cur = sh.echo?.anims[0]?.current ?? NaN;
      ok(P, 'a SECOND wrong key restarts the shake (new animation starts again near 0 ms, not continuing)', cur < 100 && sh.echo.anims.length > 0, `first at ${t1} ms; before the 2nd key the running one was at ${mid?.anims[0]?.current ?? 'ended'}; after the 2nd key currentTime=${cur} ms`);
      ok(P, 'the second wrong key re-shows START AGAIN as a new restart (index back to 0)', sh.curse.index === 0 && /START AGAIN/.test(sh.again?.text ?? ''), `index ${sh.curse.index} ${sh.again?.text}`);
      const ba = sh.again?.anims[0]?.current ?? NaN;
      ok(P, 'the START AGAIN badge animation also restarted (currentTime < 100 ms)', ba < 100, `${ba} ms`);
    } else {
      ok(P, 'reduced motion: no shake animation on the typing text (animationName none, no running animation)', sh.echo?.name === 'none' && sh.echo.anims.length === 0, JSON.stringify(sh.echo));
      ok(P, 'reduced motion: no animation on START AGAIN', sh.again?.name === 'none' && sh.again.anims.length === 0, JSON.stringify(sh.again));
      ok(P, 'reduced motion: no translate/transform on the typing text, badge, or field', [sh.echo?.translate, sh.again?.translate, sh.field?.translate].every(v => v === 'none' || v === '0px') && [sh.echo?.transform, sh.again?.transform].every(v => v === 'none'), `echo ${sh.echo?.translate}/${sh.echo?.transform}, again ${sh.again?.translate}/${sh.again?.transform}, field ${sh.field?.translate}`);
      ok(P, 'reduced motion: the field animation is none', sh.field?.animation === 'none', sh.field?.animation);
      await shot(p, 'feedback-reduced-reset');
      await A(400);
      await p.keyboard.press(keys[0]); await A(60);
      await p.keyboard.press(wrongFor(keys[1])); await A(20);
      sh = await shakeInfo(p);
      ok(P, 'reduced motion: a second wrong key still shows START AGAIN and the static outline', /START AGAIN/.test(sh.again?.text ?? '') && sh.field?.error === 'true' && sh.field.red && sh.again.anims.length === 0, JSON.stringify(sh.again));
    }
  } catch (e) { ok(P, 'part ran without an exception', false, String(e).slice(0, 300)); }
  ok(P, 'no page errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();
}

// ================================================================== U: Soulfire cut-in
async function partU() {
  const P = 'U';
  const h = await track(); const p = h.page;
  await useVirtualClock(p); // the bot sleeps through the shared sleep(), which advances this page's clock
  const A = ms => adv(p, ms);
  try {
    await startPractice(p, { rival: 'moth', wpm: 10, seed: 21 });
    await freeze(p);
    const cheapest = s => s.cards.filter(x => x.effect === 'damage').sort((a, b) => a.text.length - b.text.length)[0] ?? s.cards[0];
    const r = await playBattle(p, { wpm: 110, err: 0, seed: 5, ult: false, hintReadMs: 100, maxMs: 40000, choose: cheapest, stopWhen: s => s.ultReady && s.phase === 'playing' && !s.dialog && !s.curse && !/^memory/.test(s.stage ?? '') });
    if (r.ended !== 'stopWhen') { notReached(P, 'a charged Soulfire ultimate with real play', `bot ended "${r.ended}" after ${r.keys} keys`); await h.close(); return; }
    console.log(`U: ultimate charged after ${r.keys} real key presses, ${r.wrongKeys} wrong, hints ${r.hints.length}`);
    const pre = await snap(p);
    const preLane = JSON.stringify(pre.packets.map(x => x.pos));
    await p.keyboard.press('Shift+Enter');
    const probe = () => p.evaluate(() => {
      const el = document.querySelector('[data-region=cutin]');
      if (!el) return null;
      const f = s => { const e = el.querySelector(s); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; };
      const title = [...el.querySelectorAll('p')].find(e => /SOULFIRE CONVERGENCE/.test(e.textContent));
      const sub = [...el.querySelectorAll('p')].find(e => e !== title);
      const svg = el.querySelector('svg');
      const r = el.getBoundingClientRect(); const ty = document.querySelector('[data-region=typing]')?.getBoundingClientRect();
      const sr = svg?.getBoundingClientRect();
      return {
        shown: r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden', title: title?.textContent, titleSize: title ? parseFloat(getComputedStyle(title).fontSize) : 0,
        sub: sub?.textContent ?? '', subSize: sub ? parseFloat(getComputedStyle(sub).fontSize) : 0, portrait: Boolean(svg) && sr.width > 60 && sr.height > 60, portraitBox: sr ? `${Math.round(sr.width)}x${Math.round(sr.height)}` : null,
        overlapsTyping: Boolean(ty) && Math.min(r.right, ty.right) - Math.max(r.left, ty.left) > 1 && Math.min(r.bottom, ty.bottom) - Math.max(r.top, ty.top) > 1, size: f('p'),
      };
    });
    const t0 = await probe();
    ok(P, 'Shift+Enter shows the cut-in (data-region=cutin visible) at once', Boolean(t0?.shown), JSON.stringify(t0));
    ok(P, 'cut-in title is SOULFIRE CONVERGENCE at >= 18 px', t0?.title === 'SOULFIRE CONVERGENCE' && t0.titleSize >= 18, `${t0?.title} ${t0?.titleSize}px`);
    ok(P, 'cut-in effect text is >= 14 px', t0?.subSize >= 14, `${t0?.subSize}px`);
    const sentences = (t0?.sub.match(/[.!?](\s|$)/g) ?? []).length;
    ok(P, 'cut-in effect text is ONE sentence (REQ-FDB-07)', sentences === 1, `${sentences} sentences: "${t0?.sub}"`);
    // v5: a painted preset's identity is in its own ultimate film (no drawn figure); a custom wizard gets a framed medallion.
    const cutFilm = await p.evaluate(() => ({ film: document.querySelector('[data-region=cutin]')?.getAttribute('data-cutin-film'), src: document.querySelector('[data-region=cutin] video')?.getAttribute('src') ?? document.querySelector('[data-region=cutin] img')?.getAttribute('src') }));
    ok(P, 'the cut-in shows the wizard: the painted preset\'s own film, or a large framed portrait for a custom wizard', /^wizard-/.test(cutFilm.film ?? '') ? /^\/v5\/video\/[a-z]+-ultimate\.(mp4|webp)$/.test(cutFilm.src ?? '') : Boolean(t0?.portrait), JSON.stringify({ ...cutFilm, box: t0?.portraitBox }));
    ok(P, 'the cut-in does not cover the typing strip', t0 && !t0.overlapsTyping);
    const castOf = async () => (await snap(p));
    const base = await castOf();
    // press real input while the cut-in shows: it must be ignored
    await A(300);
    const t3 = await probe(); const s3 = await castOf();
    await p.keyboard.press('1'); await p.keyboard.press('#');
    if (pre.inc) await p.keyboard.press(pre.inc.text[pre.inc.typed.length] ?? 'a'); else await p.keyboard.press('a');
    await A(20);
    const s3b = await castOf();
    await shot(p, 'feedback-cutin');
    ok(P, 'cut-in still shown at 0.3 s', Boolean(t3?.shown));
    ok(P, 'typing is ignored during the cut-in (Spirit, typed text, stage unchanged after keys 1, # and the next letter)', s3b.spirit === base.spirit && s3b.stage === base.stage && JSON.stringify(s3b.inc) === JSON.stringify(base.inc), `spirit ${base.spirit}->${s3b.spirit}, stage ${base.stage}->${s3b.stage}, inc ${JSON.stringify(base.inc)} -> ${JSON.stringify(s3b.inc)}`);
    // v4: the cut-in length is BALANCE.ultimate.cutinSeconds (3.0 s, matched to the ultimate clip), read, not hard-coded.
    // Page time so far is about 0.32 s; the probes sit 0.3 s and 0.05 s before the end, and 0.2 s after it.
    const CUT = BALANCE.ultimate.cutinSeconds;
    await A(Math.round((CUT - 0.3) * 1000) - 320);
    const t10 = await probe(); const s10 = await castOf();
    ok(P, `cut-in still shown at ${(CUT - 0.3).toFixed(2)} s`, Boolean(t10?.shown));
    await A(250);
    const t115 = await probe(); const s115 = await castOf();
    ok(P, `cut-in still shown at ${(CUT - 0.05).toFixed(2)} s (readable for the whole ${CUT} s of engine time)`, Boolean(t115?.shown));
    ok(P, 'lane packets and the rival meter are frozen during the cut-in', JSON.stringify(s115.packets.filter(x => x.kind !== 'ultimate').map(x => x.pos)) === preLane && s115.cast === base.cast && s10.cast === base.cast, `lane ${preLane} -> ${JSON.stringify(s115.packets.map(x => x.pos))}, cast ${base.cast} -> ${s115.cast}`);
    await A(250); // about CUT + 0.2 s
    const t14 = await probe(); const s14 = await snap(p);
    ok(P, `cut-in is gone by about ${(CUT + 0.2).toFixed(1)} s`, t14 === null, JSON.stringify(t14));
    await A(100);
    const after = await snap(p);
    const wave = after.packets.find(x => x.kind === 'ultimate' && x.from === 'a');
    ok(P, 'afterwards a 25-damage wave packet is in the lane', Boolean(wave) && /25/.test(wave.text), wave ? wave.text : `packets ${JSON.stringify(after.packets)}`);
    ok(P, 'play resumes after the cut-in (phase playing)', s14.phase === 'playing' || after.phase === 'playing', `${s14.phase}/${after.phase}`);
    ok(P, 'the Soulfire meter is spent', after.soulfire < 100, `${after.soulfire}%`);
  } catch (e) { ok(P, 'part ran without an exception', false, String(e).slice(0, 300)); }
  ok(P, 'no page errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();
}

// ================================================================== C: legibility from computed styles
/** Runs in the page. Measures every visible text element under `scope`: size, colour, effective background, contrast. */
const MEASURE = scope => {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const ctx2 = canvas.getContext('2d', { willReadFrequently: true });
  const parse = col => {
    const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/.exec(col);
    if (m) { const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4]); return [Number(m[1]), Number(m[2]), Number(m[3]), a]; }
    ctx2.clearRect(0, 0, 1, 1); ctx2.fillStyle = '#000'; ctx2.fillStyle = col; ctx2.fillRect(0, 0, 1, 1);
    const d = ctx2.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (f, b) => { const a = f[3]; return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1]; };
  const lum = ([r, g, b]) => { const t = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * t(r) + 0.7152 * t(g) + 0.0722 * t(b); };
  const stops = str => (str.match(/rgba?\([^)]*\)/g) ?? []).map(parse);
  const lerp = (x, y, t) => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t, x[3] + (y[3] - x[3]) * t];
  /**
   * Candidate backdrops (solid colours) behind `el`'s text. Group opacity of an element and all its ancestors scales every
   * layer it paints (alpha * cumulative opacity). A gradient layer contributes its stops plus 5 interpolated samples between
   * neighbouring stops, so the result is a bounded worst case, not a single guess. A url() image cannot be measured:
   * the element is reported as unverified instead of being passed or failed.
   */
  const effective = el => {
    const chain = []; for (let e = el; e; e = e.parentElement) chain.push(e);
    chain.reverse();
    const cum = []; let o = 1; for (const e of chain) { o *= Number(getComputedStyle(e).opacity); cum.push(o); }
    // walk upward until a layer is effectively opaque
    let start = 0; let hitOpaque = false;
    for (let i = chain.length - 1; i >= 0; i--) {
      const cs = getComputedStyle(chain[i]);
      if (cs.backgroundImage === 'none' && parse(cs.backgroundColor)[3] * cum[i] >= 0.999) { start = i; hitOpaque = true; break; }
    }
    let cands = [[255, 255, 255, 1]]; // the browser's default canvas when nothing opaque is found
    for (let i = start; i < chain.length; i++) {
      const cs = getComputedStyle(chain[i]);
      const col = parse(cs.backgroundColor);
      if (col[3] > 0) cands = cands.map(base => over([col[0], col[1], col[2], col[3] * cum[i]], base));
      if (cs.backgroundImage !== 'none') {
        if (/url\(/.test(cs.backgroundImage)) return { unverified: `image background on <${chain[i].tagName.toLowerCase()} class="${String(chain[i].className).slice(0, 40)}">` };
        const st = stops(cs.backgroundImage);
        if (!st.length) return { unverified: `unreadable background-image on <${chain[i].tagName.toLowerCase()}>: ${cs.backgroundImage.slice(0, 40)}` };
        const samples = [];
        for (let k = 0; k < st.length; k++) { samples.push(st[k]); if (k + 1 < st.length) for (let t = 1; t <= 5; t++) samples.push(lerp(st[k], st[k + 1], t / 6)); }
        let next = [];
        for (const base of cands) for (const sm of samples) next.push(over([sm[0], sm[1], sm[2], sm[3] * cum[i]], base));
        if (next.length > 96) next = next.sort((x, y) => lum(x) - lum(y)).filter((_, idx, arr) => idx % Math.ceil(arr.length / 96) === 0 || idx === arr.length - 1);
        cands = next;
      }
    }
    return { cands, opacity: cum[cum.length - 1], note: hitOpaque ? '' : 'no opaque ancestor: assumed white canvas' };
  };
  const out = [];
  for (const root of document.querySelectorAll(scope)) {
    const els = [root, ...root.querySelectorAll('*')];
    for (const el of els) {
      if (el.closest('svg') || el.closest('dialog:not([open])')) continue;
      const own = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).map(n => n.textContent.trim()).join(' ');
      if (!own) continue;
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
      const eff = effective(el);
      const rec = { tag: `${el.tagName.toLowerCase()}${el.getAttribute('data-region') ? '[' + el.getAttribute('data-region') + ']' : ''}.${String(el.className).split(' ')[0].slice(0, 28)}`, text: own.slice(0, 40), size: parseFloat(cs.fontSize), color: cs.color, disabled: Boolean(el.closest(':disabled, [aria-disabled=true]')) };
      if (eff.unverified) { rec.unverified = eff.unverified; out.push(rec); continue; }
      const fg = parse(cs.color); const a = fg[3] * eff.opacity;
      let worst = Infinity; let worstBg = eff.cands[0];
      for (const bgc of eff.cands) {
        const fgc = over([fg[0], fg[1], fg[2], a], bgc);
        const l1 = lum(fgc); const l2 = lum(bgc);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        if (ratio < worst) { worst = ratio; worstBg = bgc; }
      }
      rec.bg = `rgb(${worstBg.slice(0, 3).map(Math.round)})${eff.cands.length > 1 ? ' (worst of ' + eff.cands.length + ' sampled backdrop colours)' : ''}`;
      rec.ratio = Number(worst.toFixed(2));
      if (eff.note) rec.note = eff.note;
      out.push(rec);
    }
  }
  return out;
};
const measure = (p, scope) => p.evaluate(MEASURE_SRC, scope);
const MEASURE_SRC = new Function('scope', `return (${MEASURE.toString()})(scope);`);

const INFO = []; const UNVERIFIED = [];
/** Disabled controls are exempt from WCAG 1.4.3 (inactive components). They are measured and reported as INFO, never counted as a pass or a fail. */
function judge(P, label, list, { minSize, minRatio = 4.5 }) {
  if (!list.length) { ok(P, `${label}: found something to measure`, false, 'no element matched'); return; }
  const live = list.filter(x => !x.disabled);
  const dis = list.filter(x => x.disabled);
  for (const x of dis) { const m = `${label}: DISABLED control text "${x.text}" ${x.size}px ${x.ratio ?? 'unverified'}:1 (${x.color} on ${x.bg ?? '?'}); WCAG 1.4.3 exempts inactive components, so this is information, not a verdict. REQ-FDB-08 wording has no such exception: the spec owner should decide.`; INFO.push(m); console.log('INFO  ' + m); }
  for (const x of live.filter(y => y.unverified)) { const m = `${P}: ${label}: "${x.text}" ${x.unverified}`; UNVERIFIED.push(m); console.log('UNVERIFIED  ' + m); }
  if (!live.length) return;
  const small = live.filter(x => x.size < minSize);
  ok(P, `${label}: computed font-size >= ${minSize}px`, small.length === 0, small.length ? small.map(x => `${x.tag} "${x.text}" ${x.size}px`).join('; ') : `min ${Math.min(...live.map(x => x.size))}px over ${live.length} elements`);
  const measured = live.filter(x => x.ratio !== undefined); const low = measured.filter(x => x.ratio < minRatio);
  if (!measured.length) { ok(P, `${label}: contrast >= ${minRatio}:1 could be measured`, false, 'every element was unverified (image background)'); return; }
  ok(P, `${label}: contrast >= ${minRatio}:1 (computed colour with opacity composited, worst case over gradient samples)`, low.length === 0,
    low.length ? low.map(x => `${x.tag} "${x.text}" ${x.ratio}:1 (${x.color} on ${x.bg}${x.note ? '; ' + x.note : ''})`).join('; ') : `min ${Math.min(...measured.map(x => x.ratio))}:1 over ${measured.length} measured`);
}

async function partC() {
  const P = 'C';
  const h = await track(); const p = h.page;
  const A = ms => adv(p, ms);
  try {
    await p.clock.install();
    await startPractice(p, { rival: 'moth', wpm: 10, seed: 1 });
    await freeze(p);
    await A(200);
    const evS = await measure(p, '[data-event-strip]');
    judge(P, 'event strip', evS, { minSize: 14 });
    judge(P, 'card name and text', await measure(p, '[data-card]'), { minSize: 14 });
    judge(P, 'disabled Soulfire button', await measure(p, 'button[data-action=ultimate]'), { minSize: 14 });
    const dis = await p.evaluate(() => document.querySelector('button[data-action=ultimate]')?.disabled);
    ok(P, 'the Soulfire button measured is the disabled one', dis === true, String(dis));
    judge(P, 'HUD labels (names, meters)', await measure(p, '[data-region=hud] [role=meter], [data-region=hud] [class*=name]'), { minSize: 14 });
    const all0 = await measure(p, '[data-battle]');
    await shot(p, 'feedback-legibility-choose');
    const st = await readState(p);
    const pick = st.cards.filter(x => x.effect === 'damage').sort((a, b) => b.text.length - a.text.length)[0];
    await p.keyboard.press(String(pick.slot)); await A(100);
    for (const ch of pick.text.slice(0, 2)) { await p.keyboard.press(ch); await A(30); }
    await p.keyboard.press('#'); await A(60);
    const typing = await measure(p, 'p[data-text], [data-echo]');
    console.log('C: typing text measurements ' + JSON.stringify(typing.map(x => [x.tag, x.text, x.size, x.ratio ?? x.unverified])));
    judge(P, 'typing text (spell and echo, including the red wrong text)', typing, { minSize: 22 });
    await shot(p, 'feedback-legibility-typing');
    const strip2 = await measure(p, '[data-event-strip]'); judge(P, 'event strip (after a typo)', strip2, { minSize: 14 });
    const all1 = await measure(p, '[data-battle]');
    const all = [...all0, ...all1];
    const seen = new Set(); const uniq = all.filter(x => { const k = `${x.tag}|${x.text}|${x.size}|${x.color}`; if (seen.has(k)) return false; seen.add(k); return true; });
    const tiny = uniq.filter(x => x.size < 14);
    ok(P, 'sweep: no visible text in the battle below 14 px', tiny.length === 0, tiny.length ? tiny.map(x => `${x.tag} "${x.text}" ${x.size}px`).join('; ') : `${uniq.length} distinct text elements`);
    const liveAll = uniq.filter(x => !x.disabled);
    const lowAll = liveAll.filter(x => x.ratio !== undefined && x.ratio < 4.5);
    const unverAll = liveAll.filter(x => x.unverified);
    for (const x of uniq.filter(y => y.disabled)) INFO.push(`C sweep: DISABLED "${x.text}" ${x.ratio ?? 'unverified'}:1 (exempt under WCAG 1.4.3; information only)`);
    for (const x of unverAll) { UNVERIFIED.push(`C sweep: "${x.text}" ${x.unverified}`); console.log(`UNVERIFIED  C sweep: ${x.tag} "${x.text}" ${x.unverified}`); }
    ok(P, 'sweep: no visible enabled text in the battle below 4.5:1 contrast (opacity composited, worst case over gradient samples)', lowAll.length === 0, lowAll.length ? lowAll.map(x => `${x.tag} "${x.text}" ${x.ratio}:1 ${x.color} on ${x.bg}`).join('; ') : `none below, ${liveAll.filter(x => x.ratio !== undefined).length} measured, ${unverAll.length} unverified (image backgrounds, listed in the result file)`);
    console.log('C: all measured text ' + JSON.stringify(uniq.map(x => [x.tag, x.text, x.size, x.ratio ?? 'n/a'])));
  } catch (e) { ok(P, 'part ran without an exception', false, String(e).slice(0, 300)); }
  ok(P, 'no page errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();
}

await Promise.all([partP(), partR(), partCurse('B', 3, 'bones'), partCurse('S', 4, 'storm'), partCurse('M', 3, 'bones', { reduced: true }), partU(), partC()]);
const secs = Math.round((Date.now() - T0) / 1000);
console.log(`wall time ${secs}s`);
await qaFinish({ wallSeconds: secs, info: INFO, unverified: UNVERIFIED });
