// V4 cinematics QA: finisher only after a real winning seal, death only after a real loss, skip/pause/reduced motion,
// the Soulfire cut-in held for its full 3.0 s (and held longer while paused), and the live (dynamic) avatar in the
// finale. Real Chrome, real keys and clicks, the documented ?seed= aid only; no state injection.
// Not yet run (written in the v4 implementation turns; the root operator runs QA serially). PvP endings need two
// browser contexts and a duel server: they are NOT covered here (see qa/duel.mjs, root-owned).
import { launch, Checks, shot, sleep, BASE } from './lib/chrome.mjs';
import { enterThroughCinematic, screenOf } from './lib/journey.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';

const LIMIT_MS = Number(process.env.QA_MAX_MS ?? process.env.MS_QA_TIMEOUT_MS ?? 240000);
const c = new Checks('v4-cinematics', LIMIT_MS + 15000);
const T0 = Date.now();
const finaleAttr = (p, a) => p.evaluate(n => document.querySelector('[data-screen-name=finale]')?.getAttribute(n) ?? null, a);
let h = null;
let timedOut = false;
const hard = setTimeout(() => { timedOut = true; h?.close().catch(() => undefined); }, LIMIT_MS);

async function toChapterOne(p, { custom = false } = {}) {
  await p.goto(`${BASE}/?seed=100`);
  await p.locator('[data-action=begin]').click();
  await waitScreen(p, 'wizard');
  if (custom) await p.locator('[data-mode=custom]').click();
  await p.locator('[data-action=wizard-continue]').click();
  await enterThroughCinematic(p);
  await waitScreen(p, 'training');
  await p.locator('[data-action=skip-training]').click();
  await enterThroughCinematic(p);
  await waitScreen(p, 'briefing');
  await sleep(450);
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
}

try {
  h = await launch();
  const p = h.page;

  // ---------------------------------------------------------------- A: real win -> seal hold -> finisher -> result
  await toChapterOne(p, { custom: true });
  let lastStrip = '';
  let countered = 0;
  const r = await playBattle(p, {
    wpm: 110, err: 0.02, seed: 40, maxMs: 120000, hintReadMs: 300,
    onTick: s => {
      if (/final seal was countered|Cast it again/.test(s.strip)) countered++;
      if (s.screen === 'battle') lastStrip = s.strip;
    },
    stopWhen: s => s.screen !== 'battle',
  });
  const strikeSeen = await p.locator('[data-seal-strike]').count().catch(() => 0);
  await waitScreen(p, 'finale', 5000).catch(() => undefined);
  c.ok('A: after the real winning seal the finisher opens (story)', (await screenOf(p)) === 'finale' && (await finaleAttr(p, 'data-finale-kind')) === 'finisher', `${await screenOf(p)} after ${r.keys} keys`);
  c.ok('A: the finale says the outcome is a win', (await finaleAttr(p, 'data-outcome')) === 'won');
  // The battle's last visible event before the finisher must be the engine's real win (the seal arrived and held).
  c.ok('A: the finisher followed the real winning seal arrival, not a forecast', /final seal arrives|contract breaks/i.test(lastStrip), `last battle line: "${lastStrip}"`);
  c.ok(countered > 0 ? 'A: a countered or failed seal did not open the finisher (play went on)' : 'NOT REACHED (not a pass): a countered seal in this seeded run', countered > 0, `countered events seen: ${countered}`);
  void strikeSeen;
  const status = await finaleAttr(p, 'data-media-status');
  c.ok('A: the delivered finisher clip plays (or, if Chrome refuses playback, the poster with an honest label)',
    status === 'delivered' ? (await p.locator('[data-screen-name=finale] video[src="/v4/video/clown.mp4"]').count()) === 1
      : status === 'failed' ? (await p.locator('[data-still-label]').count()) === 1 : false, String(status));
  c.ok('A: the live custom wizard is drawn over the finale (no baked face)', (await p.locator('[data-layer=wizard] [data-avatar=custom]').count()) === 1);
  await shot(p, 'v4-finisher-1-start');
  await sleep(2600);
  c.ok('A: during the beam the wizard casts', (await finaleAttr(p, 'data-beat')) !== 'beam' || (await p.locator('[data-layer=wizard] [data-pose=cast]').count()) === 1, String(await finaleAttr(p, 'data-beat')));
  await shot(p, 'v4-finisher-2-beam');
  // Space pauses the timeline (and the clip, when there is one).
  await p.keyboard.press(' ');
  const e1 = await finaleAttr(p, 'data-elapsed'); await sleep(1000); const e2 = await finaleAttr(p, 'data-elapsed');
  c.ok('A: Space pauses the finale timeline', (await finaleAttr(p, 'data-paused')) === 'true' && e1 === e2, `${e1} -> ${e2}`);
  await p.keyboard.press(' ');
  // Held Enter: one skip only; the result must not be skipped too.
  await p.keyboard.down('Enter'); for (let i = 0; i < 6; i++) { await sleep(60); await p.keyboard.down('Enter'); } await p.keyboard.up('Enter');
  await sleep(200);
  c.ok('A: Enter skips to the won result, and a held Enter does not go further', (await screenOf(p)) === 'result' && (await p.locator('[data-outcome=won]').count()) === 1, await screenOf(p));
  await shot(p, 'v4-finisher-3-result');

  // ---------------------------------------------------------------- B: real loss -> death finale -> result -> Retry -> briefing
  await sleep(450);
  await p.locator('[data-action=result-continue]').click();
  await enterThroughCinematic(p).catch(() => undefined);
  await waitScreen(p, 'map');
  await p.locator('[data-action=chapter-rattle]').click();
  await enterThroughCinematic(p).catch(() => undefined);
  await waitScreen(p, 'briefing');
  await sleep(450);
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
  for (let i = 0; i < 400 && (await screenOf(p)) === 'battle'; i++) {
    const s = await readState(p);
    if (s.dialog === 'hint') { await sleep(420); await p.locator('[data-action=hint-ok]').click(); continue; }
    if (s.stage === 'choose') await p.keyboard.press('1');
    else if (s.inc?.wrong?.length >= 7) for (let k = 0; k < 7; k++) await p.keyboard.press('Backspace');
    else await p.keyboard.press('#');
    await sleep(15);
  }
  await waitScreen(p, 'finale', 5000).catch(() => undefined);
  c.ok('B: the first real story loss of the chapter opens the death finale', (await finaleAttr(p, 'data-finale-kind')) === 'death' && (await finaleAttr(p, 'data-outcome')) === 'lost');
  c.ok('B: the live wizard is drawn in the death finale', (await p.locator('[data-layer=wizard] [data-avatar]').count()) === 1);
  await shot(p, 'v4-death-1');
  await sleep(450);
  await p.locator('[data-action=finale-skip], [data-action=finale-continue]').first().click();
  await waitScreen(p, 'result');
  c.ok('B: skip goes to the lost result, with Retry focused', (await p.locator('[data-outcome=lost]').count()) === 1 && await p.evaluate(() => document.activeElement?.getAttribute('data-action') === 'retry'));
  await p.locator('[data-action=retry]').click();
  await waitScreen(p, 'briefing');
  c.ok('B: Retry goes straight to the briefing (no cinematic, no second death finale)', (await screenOf(p)) === 'briefing');
  // Second loss of the same chapter: fast result with an optional "Replay the death".
  await sleep(450);
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
  for (let i = 0; i < 400 && (await screenOf(p)) === 'battle'; i++) {
    const s = await readState(p);
    if (s.dialog === 'hint') { await sleep(420); await p.locator('[data-action=hint-ok]').click(); continue; }
    if (s.stage === 'choose') await p.keyboard.press('1');
    else if (s.inc?.wrong?.length >= 7) for (let k = 0; k < 7; k++) await p.keyboard.press('Backspace');
    else await p.keyboard.press('#');
    await sleep(15);
  }
  await waitScreen(p, 'result', 5000).catch(() => undefined);
  c.ok('B: a repeated loss goes straight to the result (no automatic death)', (await screenOf(p)) === 'result' && (await p.locator('[data-outcome=lost]').count()) === 1, await screenOf(p));
  await p.locator('[data-action=replay-death]').click();
  await waitScreen(p, 'finale');
  c.ok('B: Replay the death opens it on request', (await finaleAttr(p, 'data-finale-kind')) === 'death');
  await sleep(450);
  await p.keyboard.press('Escape');
  await waitScreen(p, 'result');
  c.ok('B: Esc returns to the same lost result', (await p.locator('[data-outcome=lost]').count()) === 1);
  c.ok('A+B: no page errors, no external requests', h.errors.length === 0 && h.external.length === 0, [...h.errors, ...h.external].join(' | '));
  await h.close();

  // ---------------------------------------------------------------- C: Soulfire cut-in lasts 3.0 s and pauses with the engine
  h = await launch();
  const q = h.page;
  await q.goto(`${BASE}/?seed=100`);
  await q.locator('[data-action=begin]').click();
  await q.locator('[data-action=wizard-continue]').click();
  await enterThroughCinematic(q);
  await waitScreen(q, 'training');
  for (let i = 0; i < 5; i++) { await q.locator('[data-action=skip-step]').click(); await sleep(150); }
  c.ok('C: the Training Hall Soulfire lesson is reached', (await readState(q)).lesson === 'ultimate');
  await sleep(300);
  await q.keyboard.press('Shift+Enter');
  await q.waitForSelector('[data-region=cutin]', { timeout: 3000 });
  const t0 = Date.now();
  c.ok('C: the delivered 3.0 s ultimate clip is used (or an honest still if Chrome refuses it)', ['video', 'still'].includes(await q.locator('[data-region=cutin]').getAttribute('data-media')) && ['delivered', 'failed'].includes(await q.locator('[data-region=cutin]').getAttribute('data-media-status')));
  await sleep(800);
  await q.keyboard.press('Escape');
  await q.waitForSelector('dialog[data-dialog=pause][open]', { timeout: 2000 });
  const l1 = await q.locator('[data-region=cutin]').getAttribute('data-cutin-left'); await sleep(1500); const l2 = await q.locator('[data-region=cutin]').getAttribute('data-cutin-left');
  c.ok('C: pausing during the cut-in holds its clock (engine and clip together)', l1 === l2 && (await q.locator('[data-region=cutin]').getAttribute('data-paused')) === 'true', `${l1} -> ${l2}`);
  await shot(q, 'v4-ultimate-paused');
  await q.locator('[data-action=resume]').click();
  await q.waitForSelector('[data-region=cutin]', { state: 'detached', timeout: 6000 });
  const wall = (Date.now() - t0) / 1000;
  c.ok('C: the cut-in lasted at least 3.0 s of play plus the pause', wall >= 3.0 + 1.4, `${wall.toFixed(2)} s wall`);
  c.ok('C: no page errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();

  // ---------------------------------------------------------------- D: reduced motion: still image and the same captions stepped by hand
  h = await launch({ reducedMotion: 'reduce' });
  const m = h.page;
  await toChapterOne(m);
  await playBattle(m, { wpm: 110, err: 0.01, seed: 41, maxMs: 120000, hintReadMs: 300, stopWhen: s => s.screen !== 'battle' });
  await waitScreen(m, 'finale', 5000).catch(() => undefined);
  c.ok('D: reduced motion shows a still and no video', (await finaleAttr(m, 'data-media')) === 'still' && (await m.locator('[data-screen-name=finale] video').count()) === 0);
  const captions = [];
  for (let i = 0; i < 8; i++) {
    captions.push(await m.locator('[data-caption]').textContent());
    if ((await finaleAttr(m, 'data-ended')) === 'true') break;
    await sleep(450);
    await m.keyboard.press('Enter');
    await sleep(80);
  }
  c.ok('D: every caption can be stepped with Enter and the title appears', new Set(captions).size >= 5 && (await m.locator('[data-finale-title]').count()) === 1, captions.join(' | '));
  await shot(m, 'v4-finisher-reduced');
  c.ok('D: no page errors', h.errors.length === 0, h.errors.join(' | '));
} catch (e) {
  c.ok(timedOut ? `finished within ${LIMIT_MS / 1000} s` : 'script ran without an exception', false, String(e).slice(0, 300));
} finally {
  clearTimeout(hard);
  await h?.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
