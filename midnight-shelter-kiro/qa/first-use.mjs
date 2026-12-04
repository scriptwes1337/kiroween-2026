// First launch, fresh profile: title, held Enter, opening (v7: replaces the removed wizard), prologue, Training Hall,
// map, chapter intro, briefing, battle start,
// plus browser Back (REQ-FLW-08) on the screens this journey passes. Real keyboard, mouse and the browser's own Back
// (Playwright page.goBack, the same history traversal as the Back button). Nothing is injected into app state.
import { launch, Checks, shot, sleep, BASE, scrollReport } from './lib/chrome.mjs';
import { enterThroughCinematic, screenOf, trainLesson, finishLesson } from './lib/journey.mjs';
import { readState, waitScreen } from './lib/bot.mjs';
import { lessonPanelIssues } from './lib/v7.mjs';

const LIMIT_MS = Number(process.env.MS_QA_TIMEOUT_MS ?? 120000);
const c = new Checks('first-use');
const T0 = Date.now();
let h = null;
let timedOut = false;
const hard = setTimeout(() => { timedOut = true; h?.close().catch(() => undefined); }, LIMIT_MS);

/** Browser Back. Same-document history, so there is no page load to wait for. */
async function back(p) {
  await p.goBack({ waitUntil: 'commit', timeout: 3000 }).catch(() => undefined);
  await sleep(250);
}
const openDialog = p => p.evaluate(() => document.querySelector('dialog[open]')?.getAttribute('data-dialog') ?? null);
const lineOf = async p => Number(await p.locator('[data-scene]').getAttribute('data-line'));

try {
  h = await launch();
  const p = h.page;
  await p.goto(BASE);
  await p.waitForSelector('[data-action=begin]');
  c.ok('title shows "Begin the story" focused', await p.evaluate(() => document.activeElement?.getAttribute('data-action') === 'begin'));
  await shot(p, 'first-use-1-title');

  // Hold Enter: the first press begins; repeats and the 400 ms window must not skip the opening.
  await p.keyboard.down('Enter');
  for (let i = 0; i < 6; i++) { await sleep(60); await p.keyboard.down('Enter'); }
  await p.keyboard.up('Enter');
  await sleep(150);
  const passage = () => p.evaluate(() => document.querySelector('[data-screen-name=opening]')?.getAttribute('data-passage') ?? null);
  c.ok('held Enter from the title reaches the opening and stops on its first passage', (await screenOf(p)) === 'opening' && (await passage()) === 'opening-1', `${await screenOf(p)} ${await passage()}`);
  await shot(p, 'first-use-2-opening');

  // v7: Back on the opening is ignored by the flow (src/app/flow.ts refuses 'open' from the opening): it stays on the same
  // passage, never skips ahead and never leaves the origin. (The v6 wizard went back to the title; the opening has its
  // own Back button for passages.)
  await back(p);
  c.ok('Back: the opening stays on the same passage (nothing skipped)', (await screenOf(p)) === 'opening' && (await passage()) === 'opening-1', `${await screenOf(p)} ${await passage()}`);
  c.ok('Back: still on the app origin', new URL(p.url()).origin === new URL(BASE).origin, p.url());

  // A deliberate click right after a key transition is never delayed or dropped.
  await p.locator('[data-action=opening-skip]').click();
  await waitScreen(p, 'cinematic');
  c.ok('a click straight after a keyboard transition works', (await p.locator('[data-scene]').getAttribute('data-scene')) === 'story-intro');
  await shot(p, 'first-use-3-prologue');

  // Held Enter inside the prologue advances at most one line.
  const l0 = await lineOf(p);
  await sleep(500);
  await p.keyboard.down('Enter');
  for (let i = 0; i < 6; i++) { await sleep(40); await p.keyboard.down('Enter'); }
  await p.keyboard.up('Enter');
  const l1 = await lineOf(p);
  c.ok('held Enter advances one prologue line, not all three', l1 === l0 + 1, `${l0} -> ${l1}`);
  // Back in a cinematic goes to the previous line, never forward and never out of the scene.
  await back(p);
  c.ok('Back: cinematic goes to the previous line', (await screenOf(p)) === 'cinematic' && (await lineOf(p)) === l0, `line ${await lineOf(p)}`);
  await enterThroughCinematic(p);
  await waitScreen(p, 'training');
  c.ok('prologue leads to the Training Hall (not straight to a battle)', (await screenOf(p)) === 'training');
  await sleep(300);
  await shot(p, 'first-use-4-training');
  const m = await scrollReport(p);
  c.ok('training screen has no scroll at 1280x720', m.docH <= m.vh && m.docW <= m.vw && m.nested.length === 0, JSON.stringify(m));

  // Back in training pauses (nothing is skipped or lost); Resume continues the same lesson.
  const lessonBefore = (await readState(p)).lesson;
  await back(p);
  c.ok('Back: training opens the pause dialog and stays in the lesson', (await openDialog(p)) === 'pause' && (await screenOf(p)) === 'training', `${await openDialog(p)} ${await screenOf(p)}`);
  await shot(p, 'first-use-4b-training-back-paused');
  await p.locator('[data-action=resume]').click();
  await sleep(150);
  c.ok('Resume returns to the same lesson', (await openDialog(p)) === null && (await readState(p)).lesson === lessonBefore, String((await readState(p)).lesson));

  // Lesson 1 is playable on arrival (no Start): the action-first instruction, then the first genuine key 1 selects a card.
  c.ok('lesson 1 is playable at once with the action-first instruction and no Start button', (await p.locator('[data-action=lesson-start]').count()) === 0 && (await p.locator('[data-lesson-phase=practice]').count()) === 1 && /Click a spell card or press 1, 2, or 3\./.test(await p.locator('[data-lesson-action]').innerText()));
  const panelIssues = await lessonPanelIssues(p);
  c.ok('lesson 1: the one instruction panel sits between the HUD and the arena, above the fold, sharp, action visible and uncovered', panelIssues.length === 0, panelIssues.join(' | '));
  await p.keyboard.press('1');
  await sleep(250);
  c.ok('key 1 selects the card once, focuses the typing field and shows a typing instruction', (await readState(p)).stage === 'cast' && (await p.evaluate(() => document.activeElement?.hasAttribute('data-typing'))) && /Now type/.test(await p.locator('[data-lesson-action]').innerText()));
  const r = await trainLesson(p, 'cast');
  c.ok('lesson 1 completes by casting a real spell', r.ended === 'stopWhen' && r.keys > 0, `${r.keys} keys`);
  await shot(p, 'first-use-5-lesson1-done');
  await finishLesson(p);
  c.ok('lesson 2 opens automatically after the success, with no Enter', (await readState(p)).lesson === 'typo');
  // Skip the rest with the visible button (v7: it lands on the map; the first node opens the chapter 1 intro).
  await p.locator('[data-action=skip-training]').click();
  await waitScreen(p, 'map');
  await p.locator('[data-action=chapter-miso]').click();
  await waitScreen(p, 'cinematic');
  c.ok('skip training goes to the map, whose first chapter opens the chapter 1 intro cinematic', (await p.locator('[data-scene]').getAttribute('data-scene')) === 'miso-intro');
  await enterThroughCinematic(p);
  await waitScreen(p, 'briefing');
  await shot(p, 'first-use-6-briefing');
  c.ok('briefing shows at most three lines and a Begin button', (await p.locator('ul li').count()) <= 3 && (await p.locator('[data-action=begin-battle]').count()) === 1);

  // Back on the briefing goes to the chapter map; the map leads back to the same briefing (intro already seen).
  await back(p);
  c.ok('Back: briefing -> chapter map', (await screenOf(p)) === 'map', await screenOf(p));
  await p.locator('[data-action=chapter-miso]').click();
  await waitScreen(p, 'briefing');
  c.ok('the map reopens the chapter 1 briefing without replaying the intro', (await screenOf(p)) === 'briefing');

  await sleep(450);
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
  await sleep(700);
  await shot(p, 'first-use-7-battle');
  c.ok('battle starts at the card choice', (await readState(p)).stage === 'choose', (await readState(p)).stage);

  // Back in a battle pauses (clocks stop); Leave asks for confirmation; Back in the quit dialog stays; Stay returns.
  // Let the rival's casting meter move first, so "stopped" is measured on a clock that was running.
  await p.waitForFunction(() => Number(document.querySelector('[role=meter][aria-label="Rival casting"]')?.getAttribute('aria-valuenow') ?? 0) >= 1, null, { timeout: 15000 });
  await back(p);
  c.ok('Back: battle opens the pause dialog (still in the battle)', (await openDialog(p)) === 'pause' && (await screenOf(p)) === 'battle', `${await openDialog(p)} ${await screenOf(p)}`);
  const frozen = () => p.evaluate(() => [...document.querySelectorAll('[data-packet]')].map(e => e.getAttribute('data-pos')).join(',') + '|' + document.querySelector('[role=meter][aria-label="Rival casting"]')?.textContent);
  const f1 = await frozen(); await sleep(800); const f2 = await frozen();
  c.ok('the battle clocks are stopped while paused by Back', f1 === f2, `${f1} vs ${f2}`);
  await shot(p, 'first-use-8-battle-back-paused');
  await p.locator('[data-action=leave]').click();
  await sleep(150);
  c.ok('Leave battle asks for confirmation', (await openDialog(p)) === 'quit' && (await screenOf(p)) === 'quit');
  await back(p);
  c.ok('Back: the quit confirmation stays open (no leave, no result)', (await openDialog(p)) === 'quit' && (await screenOf(p)) === 'quit', `${await openDialog(p)} ${await screenOf(p)}`);
  await p.locator('[data-action=stay]').click();
  await sleep(200);
  const afterStay = await openDialog(p);
  if (afterStay === 'pause') await p.locator('[data-action=resume]').click();
  await sleep(150);
  c.ok('Stay and fight returns to the same battle, nothing recorded', (await screenOf(p)) === 'battle' && (await openDialog(p)) === null && (await readState(p)).stage === 'choose', `${await screenOf(p)} dialog=${await openDialog(p)}`);
  c.ok('no external requests', h.external.length === 0, h.external.join(','));
  c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
} catch (e) {
  c.ok(timedOut ? `finished within ${LIMIT_MS} ms` : 'script ran without an exception', false, String(e).slice(0, 300));
} finally {
  clearTimeout(hard);
  await h?.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000), notCovered: 'Back on the title (leaves the app), result, map, practice, gallery, credits and duel screens' });
process.exit(failed ? 1 : 0);
