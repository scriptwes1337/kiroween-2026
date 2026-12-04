// Practice mode (REQ-BAT-12) through the real setup screen and real keys: any rival, pace 10-150 including 120, the pace
// actually drives the rival, no overall timer, real defeat, a win with low accuracy (no gate), free peeks, and story
// progress untouched. Page time runs on Playwright's virtual clock so long waits cost little wall time; durations are measured
// with in-page performance.now(); input stays real.
import { launch, Checks, shot, sleep, useVirtualClock, BASE } from './lib/chrome.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { startPractice, meters } from './lib/practice.mjs';
import { BOSS_PLANS } from '../src/shared/engine/balance.ts';

const KEY = 'midnightShelterKiro.profile.v1';
const c = new Checks('practice', 90000);
const h = await launch();
const p = h.page;
await useVirtualClock(p);
const dismissHint = async () => { if ((await readState(p)).dialog === 'hint') { await sleep(450); await p.locator('[data-action=hint-ok]').click(); await sleep(50); } };
// A first-occurrence hint dialog freezes the battle and keeps Esc for itself; close it with its button first (release fix).
const leave = async () => { await dismissHint(); await p.keyboard.press('Escape'); await p.locator('[data-action=leave]').click(); await p.locator('[data-action=leave-confirm]').click(); await waitScreen(p, 'practice'); };

// ---- setup screen
await p.goto(`${BASE}/?seed=11`);
await p.locator('[data-action=practice]').click();
await waitScreen(p, 'practice');
c.ok('four rivals can be chosen', (await p.locator('[data-rival]').count()) === 4);
const presets = await p.locator('[data-preset]').evaluateAll(els => els.map(e => Number(e.getAttribute('data-preset'))));
c.ok('pace presets include 10, 120 and 150', presets.includes(10) && presets.includes(120) && presets.includes(150), presets.join(','));
await p.locator('[data-rival=devil]').click();
c.ok('choosing the Devil sets the pace to 120', (await p.locator('[data-pace]').innerText()) === '120');
await p.locator('[data-slider=pace]').focus();
await p.keyboard.press('End');
c.ok('the pace slider tops out at 150', (await p.locator('[data-pace]').innerText()) === '150');
await p.keyboard.press('Home');
c.ok('the pace slider bottoms out at 10', (await p.locator('[data-pace]').innerText()) === '10');
// v5: no mode has an accuracy gate, so the setup promises none (no "need N%" / "N% accuracy" requirement) and says progress is safe.
c.ok('the setup states no accuracy requirement and that story progress is not affected', !/need \d+%|\d+% accuracy|accuracy (gate|requirement)/i.test(await p.locator('[data-screen-name=practice]').innerText()) && /story progress/i.test(await p.locator('[data-screen-name=practice]').innerText()));
await shot(p, 'practice-1-setup');

// ---- pace drives the rival: since combat v3 the rival types each move at the chosen pace. Grinwick's first move is
// BOSS_PLANS.miso act 1 'pie' (12 characters), so the first launch comes after 12 / (wpm x 5 / 60) seconds.
const PIE = BOSS_PLANS.miso.moves[BOSS_PLANS.miso.phases[0].pattern[0]].chars;
const firstAt = wpm => PIE / (wpm * 5 / 60);
// Measured in page time (performance.now in the page), from the moment the cards are shown to the first visible rival packet.
async function firstLaunchSeconds(wpm, limitS) {
  await startPractice(p, { rival: 'miso', wpm, seed: 11 });
  await dismissHint();
  const t0 = await p.evaluate(() => performance.now());
  for (let i = 0; i < limitS * 10; i++) {
    await sleep(100);
    const r = await p.evaluate(() => ({ now: performance.now(), n: document.querySelectorAll('[data-packet][data-from=b]').length }));
    if (r.n > 0) return Math.round((r.now - t0) / 10) / 100;
  }
  return null;
}
const t150 = await firstLaunchSeconds(150, 6);
c.ok(`at 150 WPM the rival launches after about ${firstAt(150).toFixed(2)} s (its ${PIE}-character windup at 12.5 characters/s)`, t150 !== null && Math.abs(t150 - firstAt(150)) <= 0.25, `${t150} s`);
await leave();
const t120 = await firstLaunchSeconds(120, 6);
c.ok(`at 120 WPM the rival launches after about ${firstAt(120).toFixed(2)} s`, t120 !== null && Math.abs(t120 - firstAt(120)) <= 0.25, `${t120} s`);
const hudText = await p.locator('[data-region=hud]').innerText();
c.ok('the battle HUD and stats show no overall countdown and no accuracy requirement', !/time left|remaining|\d+:\d\d/i.test(hudText) && !/need \d+%/.test(await p.locator('[data-stats]').innerText()), (await p.locator('[data-stats]').innerText()).replace(/\n/g, ' '));
await leave();
const t10 = await firstLaunchSeconds(10, 20);
c.ok(`at 10 WPM the rival launches after about ${firstAt(10).toFixed(1)} s`, t10 !== null && Math.abs(t10 - firstAt(10)) <= 0.6, `${t10} s`);
await leave();

// ---- untimed: idle for 3 minutes of page time at pace 10 against Grinwick; nothing ends the battle except Spirit
await startPractice(p, { rival: 'miso', wpm: 10, seed: 12 });
for (let i = 0; i < 36; i++) { await sleep(5000); await dismissHint(); if ((await readState(p)).screen !== 'battle') break; }
const idle = await readState(p);
c.ok('practice is untimed: after 3 idle minutes the battle is still on (only Spirit can end it)', idle.screen === 'battle', `${idle.screen}, spirit ${idle.spirit}`);
await leave();

// ---- free peek
await startPractice(p, { rival: 'rattle', wpm: 10, seed: 13 });
const m = await playBattle(p, { wpm: 120, err: 0, seed: 3, maxMs: 25000, hintReadMs: 450, ult: false, stopWhen: st => st.stage === 'memory-hidden' });
if (m.ended === 'stopWhen') {
  // A first-occurrence hint (e.g. "Spells clash") can open at this instant or during the 450 ms key-guard wait, because
  // the battle keeps running while the word is hidden; it holds Enter. Close any hint, wait out the guard, and repeat
  // until no hint is open, then press Enter at once (release fix; the Peek assertion itself is unchanged).
  c.ok('the Peek control says it is free in practice', /free in practice/.test(await p.locator('[data-action=peek]').innerText()));
  for (let i = 0; i < 6; i++) { await dismissHint(); await sleep(450); if ((await readState(p)).dialog !== 'hint') break; }
  const sp0 = (await meters(p))[0];
  await p.keyboard.press('Enter');
  await sleep(150);
  const st = await readState(p);
  c.ok('Peek (Enter) re-shows the word and costs no Spirit in practice', st.mem?.state === 'locked' && (await meters(p))[0] === sp0, `${st.mem?.state}, ${sp0} -> ${(await meters(p))[0]} stage=${st.stage} dialog=${st.dialog} hold=${st.hold} strip=${st.strip} focus=${await p.evaluate(() => document.activeElement?.tagName + ':' + document.activeElement?.getAttribute('data-action'))}`);
} else c.ok('the memory ward is reached in a practice battle', false, `ended=${m.ended}`);
await leave();

// ---- win with low accuracy (v5: no gate in any mode)
await startPractice(p, { rival: 'miso', wpm: 10, seed: 14 });
const w = await playBattle(p, { wpm: 150, err: 0.2, seed: 7, maxMs: 30000, hintReadMs: 450 });
await waitScreen(p, 'result', 5000).catch(() => undefined);
const won = await p.locator('[data-outcome]').first().getAttribute('data-outcome').catch(() => null);
const res = won ? await p.locator('[data-screen-name=result]').innerText() : '';
const acc = Number(/Accuracy ([\d.]+)%/.exec(res)?.[1] ?? NaN);
c.ok('a practice win is possible below 90% accuracy, and the result shows accuracy as a score only (no "needed N%")', won === 'won' && acc < 90 && !/needed|need \d+%/.test(res), `outcome=${won}, accuracy=${acc}, keys=${w.keys}, wrong=${w.wrongKeys}`);
await shot(p, 'practice-2-low-accuracy-win');

// ---- real defeat, retry goes straight back to a practice battle
if (won) { await sleep(450); await p.locator('[data-action=result-continue]').click(); await waitScreen(p, 'practice'); }
await startPractice(p, { rival: 'devil', wpm: 150, seed: 15 });
for (let i = 0; i < 400; i++) {
  const st = await readState(p);
  if (st.screen !== 'battle') break;
  if (st.dialog === 'hint') { await dismissHint(); continue; }
  if (st.stage === 'choose') await p.keyboard.press('1');
  else if (st.curse?.phase === 'active') await p.keyboard.press('x');
  else if (st.inc && (st.inc.wrong ?? '').length >= 7) for (let k = 0; k < 7; k++) await p.keyboard.press('Backspace');
  else await p.keyboard.press('#');
  await sleep(20);
}
await waitScreen(p, 'result', 5000).catch(() => undefined);
const lost = await p.locator('[data-outcome]').first().getAttribute('data-outcome').catch(() => null);
c.ok('a practice battle can really be lost', lost === 'lost' && (await p.locator('[data-mode]').first().getAttribute('data-mode')) === 'practice');
await sleep(450);
await p.locator('[data-action=retry]').click();
await sleep(100);
c.ok('Retry in practice starts the same practice battle again (no briefing, no cinematic)', (await readState(p)).screen === 'battle');
await leave();

// ---- story progress is untouched by everything above
const prog = await p.evaluate(k => JSON.parse(localStorage.getItem(k) ?? '{}').progress ?? null, KEY);
c.ok('story progress is unchanged by practice (no chapter completed, no scene seen)', prog && prog.completed.length === 0 && prog.seenScenes.length === 0, JSON.stringify(prog));
c.ok('no external requests', h.external.length === 0, h.external.join(','));
c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
const failed = c.save({ firstLaunch: { 150: t150, 120: t120, 10: t10 } });
await h.close();
process.exit(failed ? 1 : 0);
