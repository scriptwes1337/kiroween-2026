// Four chapters won through the real UI by a keyboard bot (fixed bot seed), through every cinematic.
// The bot is a software typist (speed and mistake rate are parameters), not a human result.
import { launch, Checks, shot, sleep, BASE } from './lib/chrome.mjs';
import { enterThroughCinematic, screenOf, passOpening } from './lib/journey.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { passFinale, waitFinale } from './lib/finisher.mjs';

const FINISHER_ID = ['finisher-clown', 'finisher-undertaker', 'finisher-revenant', 'finisher-devil'];

const BOT = [
  { wpm: 110, err: 0.02 }, { wpm: 120, err: 0.015 }, { wpm: 140, err: 0.01 }, { wpm: 170, err: 0.01 },
];
// The runner's QA_MAX_MS wins, then MS_QA_TIMEOUT_MS, then the root-approved 360 s for four full chapters.
const LIMIT_MS = Number(process.env.QA_MAX_MS ?? process.env.MS_QA_TIMEOUT_MS ?? 360000);
// The shared Checks watchdog defaults to 90 s; this script plays four full chapters (root-approved 360 s ceiling).
const c = new Checks('story-wins', LIMIT_MS + 15000);
const T0 = Date.now();
const log = [];
let h = null;
let timedOut = false;
// Hard ceiling: close the browser (which makes any pending Playwright call throw), record the failure, exit.
const hardStop = setTimeout(() => { timedOut = true; h?.close().catch(() => undefined); }, LIMIT_MS);
try {
h = await launch();
const p = h.page;
await p.goto(`${BASE}/?seed=100`);
await p.locator('[data-action=begin]').click();
await passOpening(p);
await enterThroughCinematic(p);
await waitScreen(p, 'training');
await p.locator('[data-action=skip-training]').click();
for (let ch = 0; ch < 4; ch++) {
  if ((await screenOf(p)) === 'map') await p.locator('[data-state=open] [data-action^=chapter-], [data-state=open] button').first().click();
  if ((await screenOf(p)) === 'cinematic') await enterThroughCinematic(p);
  await waitScreen(p, 'briefing');
  await sleep(450);
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
  if (ch === 3) {
    // Lose the Devil once on purpose (no typing), then Retry. v4: the first story loss in a chapter plays the death finale
    // once (skippable), then the result panel; the old soul-taken scene no longer plays by itself (it stays an optional
    // "Watch the town fall"). Retry goes to the Briefing, never back through a cinematic.
    const tl = Date.now();
    while ((await screenOf(p)) === 'battle' && Date.now() - tl < 90000) {
      if (await p.locator('dialog[data-dialog=hint][open]').count()) { await sleep(450); await p.locator('[data-action=hint-ok]').click(); }
      await sleep(200);
    }
    // v7 batch 3/4: the FIRST Devil story loss plays the complete defeat scene (the Ember townfall film) instead of the
    // death finale; Escape after the 400 ms guard leaves it for the result.
    const scene = (await screenOf(p)) === 'cinematic' ? await p.locator('[data-scene]').getAttribute('data-scene') : null;
    c.ok('Devil defeat (first story loss in the chapter): the complete defeat scene plays (no death finale)', scene === 'defeat' && !(await waitFinale(p, 300)), JSON.stringify({ scene }));
    if (scene) { await sleep(1500); await shot(p, 'v7-story-devil-first-loss-defeat'); }
    await sleep(450); await p.keyboard.press('Escape');
    await waitScreen(p, 'result', 8000).catch(() => undefined);
    c.ok('Devil defeat: Escape (after the 400 ms guard) leaves the defeat scene for the result', (await screenOf(p)) === 'result', String(await screenOf(p)));
    await waitScreen(p, 'result');
    c.ok('Devil defeat: result panel with Retry focused and "Watch the town fall"', (await p.locator('[data-outcome=lost]').count()) === 1
      && await p.evaluate(() => document.activeElement?.getAttribute('data-action') === 'retry') && (await p.locator('[data-action=watch-defeat]').count()) === 1);
    await shot(p, 'story-devil-lost-result');
    await sleep(450);
    await p.keyboard.press('Enter');
    await waitScreen(p, 'briefing');
    c.ok('Retry (Enter) goes straight to the Briefing, not a cinematic', (await screenOf(p)) === 'briefing');
    await sleep(450);
    await p.locator('[data-action=begin-battle]').click();
    await waitScreen(p, 'battle');
  }
  const t0 = Date.now();
  const r = await playBattle(p, { ...BOT[ch], seed: 40 + ch, maxMs: Math.max(1000, LIMIT_MS - (Date.now() - T0) - 20000), hintReadMs: 400 });
  const secs = Math.round((Date.now() - t0) / 1000);
  // v4: a story win plays the boss finisher once the winning seal has really landed, then the result.
  const fin = await waitFinale(p, 3000);
  c.ok(`chapter ${ch + 1}: the winning seal leads to this boss's finisher (kind finisher, outcome won)`, fin?.kind === 'finisher' && fin.outcome === 'won' && fin.id === FINISHER_ID[ch], JSON.stringify(fin));
  if (fin) { await sleep(1500); await shot(p, `v4-story-finisher-ch${ch + 1}`); const left = await passFinale(p, { how: 'click-skip' }); c.ok(`chapter ${ch + 1}: Skip (a click) leaves the finisher for the result`, left.gone && left.after === 'result', JSON.stringify(left)); }
  await waitScreen(p, 'result', 8000).catch(() => undefined);
  const res = await p.locator('[data-screen-name=result][data-outcome]').first().getAttribute('data-outcome').catch(() => null);
  log.push({ chapter: ch + 1, bot: BOT[ch], outcome: res, seconds: secs, keys: r.keys, wrongKeys: r.wrongKeys, hints: r.hints.length, curses: [...r.curses], ults: r.ults, memories: r.memories });
  console.log(JSON.stringify(log.at(-1)));
  c.ok(`chapter ${ch + 1} won by the bot`, res === 'won', JSON.stringify(log.at(-1)));
  if (res !== 'won') break;
  await shot(p, `story-ch${ch + 1}-won`);
  await sleep(450);
  await p.locator('[data-action=result-continue]').click();
  // release cinematic (and for the Devil: victory), then map or credits
  await waitScreen(p, 'cinematic');
  await enterThroughCinematic(p);
  const after = await screenOf(p);
  c.ok(`after chapter ${ch + 1} the player lands on ${ch === 3 ? 'credits' : 'the map'}`, after === (ch === 3 ? 'credits' : 'map'), after);
}
c.ok('no external requests', h.external.length === 0, h.external.join(','));
c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
} catch (e) {
  c.ok(timedOut ? `finished within ${LIMIT_MS / 1000} s` : 'script ran without an exception', false, String(e).slice(0, 300));
} finally {
  clearTimeout(hardStop);
  await h?.close().catch(() => undefined);
}
const failed = c.save({ log, wallSeconds: Math.round((Date.now() - T0) / 1000), bot: 'software keyboard controller at fixed WPM and error rate; not a human result' });
process.exit(failed ? 1 : 0);
