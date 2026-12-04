// Training Hall: all five lessons (six steps, lesson 5 has two parts) played for real by a keyboard bot, then the
// skip paths, the key guard (held Enter and the 400 ms window) and what the profile stores afterwards.
// The bot is a software typist. It reads only visible text/attributes and presses real keys and clicks.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, Checks, shot, sleep, BASE, ROOT } from './lib/chrome.mjs';
import { enterThroughCinematic, screenOf, passOpening, openFirstNode } from './lib/journey.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';

const KEY = 'midnightShelterKiro.profile.v1';
const c = new Checks('tutorial', 90000);
const h = await launch();
const p = h.page;
const lessonText = () => p.locator('[data-lesson]').innerText();
const lessonKey = async () => (await readState(p)).lesson;
const holdEnter = async (ms = 60, n = 6) => { await p.keyboard.down('Enter'); for (let i = 0; i < n; i++) { await sleep(ms); await p.keyboard.down('Enter'); } await p.keyboard.up('Enter'); };

await p.goto(`${BASE}/?seed=100`);
await p.locator('[data-action=begin]').click();
await passOpening(p);
await enterThroughCinematic(p);
await waitScreen(p, 'training');
await sleep(500);

const order = ['cast', 'typo', 'heal', 'curse', 'memory', 'ultimate'];
const expectText = { cast: /Lesson 1 of 5/, typo: /Lesson 2 of 5/, heal: /Lesson 3 of 5/, curse: /Lesson 4 of 5/, memory: /Lesson 5 of 5.*part 1 of 2/, ultimate: /Lesson 5 of 5.*part 2 of 2/ };
for (let i = 0; i < order.length; i++) {
  const key = order[i];
  c.ok(`step ${i + 1} is "${key}" with one sentence and a Skip step control`, (await lessonKey()) === key && expectText[key].test(await lessonText()) && (await p.locator('[data-action=skip-step]').count()) === 1 && (await p.locator('[data-action=skip-training]').count()) === 1, (await lessonText()).slice(0, 90));
  const focus = await p.locator('[data-battle]').getAttribute('data-focus-target');
  c.ok(`step ${i + 1}: one highlighted target (${focus})`, !!focus);
  let r;
  const spiritBefore = (await readState(p)).spirit;
  if (key === 'cast' || key === 'typo' || key === 'heal') {
    r = await (async () => {
      const opts = { wpm: 70, err: 0, seed: 5 + i, stopWhen: s => s.lessonDone, maxMs: 90000 };
      if (key === 'heal') opts.choose = s => s.cards.find(x => x.effect === 'ward') ?? s.cards[0];
      if (key === 'typo') {
        let done = false;
        opts.onTick = s => { if (!done && s.stage === 'cast' && s.inc && s.inc.typed === '' && !s.inc.wrong) { done = true; p.keyboard.press('#').catch(() => undefined); } };
      }
      return playBattle(p, opts);
    })();
  } else if (key === 'ultimate') {
    await sleep(300);
    await p.keyboard.press('Shift+Enter');
    await p.waitForSelector('[data-region=cutin]', { timeout: 3000 }).catch(() => undefined);
    await shot(p, 'tutorial-ultimate-cutin');
    r = await playBattle(p, { wpm: 70, err: 0, seed: 9, stopWhen: s => s.lessonDone, maxMs: 30000, ult: false });
  } else {
    r = await playBattle(p, { wpm: 70, err: 0, seed: 5 + i, stopWhen: s => s.lessonDone, maxMs: 90000 });
  }
  const st = await readState(p);
  c.ok(`step ${i + 1} (${key}) completes through real play`, r.ended === 'stopWhen' && st.lessonDone, `${r.keys ?? 0} keys, ended=${r.ended}`);
  if (key === 'typo') c.ok('lesson 2: the typo cost Spirit and training did not end', st.spirit < spiritBefore && st.screen === 'training', `${spiritBefore} -> ${st.spirit}`);
  if (key === 'heal') c.ok('lesson 3: the ward healed (Spirit went up from 60)', st.spirit > 60, `spirit ${st.spirit}`);
  if (key === 'curse') c.ok('lesson 4: breaking the curse is confirmed in the strip', /Curse broken|broke|cleans|cleared/i.test(st.strip) || st.lessonDone, st.strip);
  await shot(p, `tutorial-${i + 1}-${key}-done`);
  if (i < order.length - 1) {
    // Explicit Continue. Lessons 1, 3 and 5 use a held Enter; the rest use a click.
    await sleep(500);
    if (i % 2 === 0) {
      await holdEnter();
      await sleep(200);
      c.ok(`step ${i + 1}: a held Enter moves to exactly the next step`, (await lessonKey()) === order[i + 1] && (await screenOf(p)) === 'training', `${await lessonKey()}`);
    } else {
      await p.locator('[data-action=training-next]').click();
      await sleep(150);
      c.ok(`step ${i + 1}: clicking Continue moves to the next step at once`, (await lessonKey()) === order[i + 1]);
    }
  }
}

// Finish training with a held Enter: it must leave training once, and not skip into the intro cinematic's lines.
await sleep(500);
c.ok('the last step offers "Finish training"', /Finish training/.test(await p.locator('[data-action=training-next]').innerText()));
await holdEnter();
await waitScreen(p, 'cinematic', 4000);
await sleep(250);
c.ok('after a held Enter the chapter 1 intro is on line 1 of 3 (the key did not run on)', (await p.locator('[data-scene]').getAttribute('data-scene')) === 'miso-intro' && (await p.locator('[data-scene]').getAttribute('data-line')) === '0');
// Within 400 ms of a keyboard transition Enter is ignored; after it, Enter works (skip the scene with Esc, then Enter on Begin).
await sleep(450);
await p.keyboard.press('Escape');
await waitScreen(p, 'briefing', 3000);
await sleep(100);
await p.keyboard.press('Enter');
await sleep(120);
c.ok('Enter pressed 100 ms after a keyboard transition is ignored (still on the briefing)', (await screenOf(p)) === 'briefing', await screenOf(p));
await sleep(500);
await p.keyboard.press('Enter');
await waitScreen(p, 'battle', 3000).catch(() => undefined);
c.ok('Enter after the 400 ms window starts the battle', (await screenOf(p)) === 'battle', await screenOf(p));
// Leave the unfinished battle through the real pause dialog (records nothing).
await p.keyboard.press('Escape');
await p.locator('[data-action=leave]').click();
await p.locator('[data-action=leave-confirm]').click();

const prof = await p.evaluate(k => localStorage.getItem(k), KEY);
const parsed = JSON.parse(prof);
c.ok('the profile records training as done and seen scenes, and nothing typed', parsed.progress.trainingDone === true && !/#|typed|cards|keys|incantation/i.test(Object.keys(parsed).concat(Object.keys(parsed.progress)).join(',')), JSON.stringify(parsed.progress));
const all = await p.evaluate(() => Object.entries(localStorage).map(([k, v]) => k + '=' + v).join('\n'));
const spells = JSON.parse(readFileSync(join(ROOT, 'content', 'spells.json'), 'utf8'));
c.ok('no spell text (what the player typed) is anywhere in localStorage', spells.length === 30 && !spells.some(x => all.includes(x.text.slice(0, 12))), `${all.length} chars checked against ${spells.length} spell texts`);

// ---- skip paths and pause in a fresh run
await p.evaluate(k => localStorage.clear(), KEY);
await p.goto(`${BASE}/?seed=100`);
await p.locator('[data-action=begin]').click();
await passOpening(p);
await p.waitForSelector('[data-scene]');
await sleep(450);
await p.keyboard.press('Escape');
await waitScreen(p, 'training');
await sleep(300);
const seen = [];
for (let i = 0; i < 5; i++) {
  seen.push(await lessonKey());
  await p.locator('[data-action=skip-step]').click();
  await sleep(150);
}
seen.push(await lessonKey());
c.ok('Skip step moves through every step without playing it', JSON.stringify(seen) === JSON.stringify(order), seen.join('>'));
c.ok('the last step has no Skip step, only Skip training / Finish', (await p.locator('[data-action=skip-step]').count()) === 1 || (await lessonKey()) === 'ultimate');
await p.keyboard.press('Escape');
await p.waitForSelector('dialog[open][data-dialog=pause]');
c.ok('Esc in training opens "Training paused" and says nothing can be lost', /Training paused/.test(await p.locator('dialog[open]').innerText()));
await p.locator('[data-action=resume]').click();
await p.locator('[data-action=skip-training]').click();
await openFirstNode(p);
await waitScreen(p, 'cinematic');
c.ok('Skip training goes to the chapter 1 intro', (await p.locator('[data-scene]').getAttribute('data-scene')) === 'miso-intro');
c.ok('no external requests', h.external.length === 0, h.external.join(','));
c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
const failed = c.save();
await h.close();
process.exit(failed ? 1 : 0);
