// Reusable real-input steps of the player journey.
import { sleep } from './chrome.mjs';
import { playBattle, readState, waitScreen } from './bot.mjs';

export const screenOf = page => page.evaluate(() => document.querySelector('[data-screen]')?.getAttribute('data-screen'));

/** Presses Enter through every line of the current cinematic with real key presses (waits out the 400 ms guard). */
export async function enterThroughCinematic(page) {
  await waitScreen(page, 'cinematic');
  for (let n = 0; n < 12; n++) {
    if ((await screenOf(page)) !== 'cinematic') return n;
    await sleep(450);
    await page.keyboard.press('Enter');
    await sleep(60);
  }
  throw new Error('cinematic did not end');
}

/**
 * v7: the wizard (customization) screen is gone. Play game goes to the three-passage opening. This skips it with a real
 * Esc after its 400 ms guard (the fixed hero needs no setup); the caller continues at the story-intro cinematic.
 * Kept under the old name so older suites keep their journey; it never clicks a customization control.
 */
export async function doWizardContinue(page) { await passOpening(page); }
export async function passOpening(page, how = 'skip') {
  await waitScreen(page, 'opening');
  if (how === 'skip') { await sleep(450); await page.keyboard.press('Escape'); }
  else { for (let n = 0; n < 3; n++) { await sleep(450); await page.keyboard.press('Enter'); } }
  await page.waitForFunction(() => document.querySelector('[data-screen]')?.getAttribute('data-screen') !== 'opening', null, { timeout: 5000 });
}
/** Title -> Play game -> opening (skipped) -> story intro (skipped) -> Skip training -> map. Real clicks and keys only. */
export async function playGameToMap(page) {
  await page.locator('[data-action=begin]').click();
  await passOpening(page);
  await waitScreen(page, 'cinematic');
  await sleep(450); await page.keyboard.press('Escape');
  await waitScreen(page, 'training');
  await page.locator('[data-action=skip-training]').click();
  await waitScreen(page, 'map');
}

/** One Training Hall lesson played for real. Returns bot stats. */
export async function trainLesson(page, key, seed = 5) {
  const opts = { wpm: 70, err: 0, seed, stopWhen: s => s.lessonDone, maxMs: 90000 };
  if (key === 'heal') opts.choose = s => s.cards.find(c => c.effect === 'ward') ?? s.cards[0];
  if (key === 'typo') {
    // The game itself types a prefix and one wrong key; keys pressed meanwhile are swallowed. Wait for the wrong letter, then
    // the bot (as the player) presses Backspace and finishes the spell.
    opts.hook = async s => {
      if (s.stage === 'cast' && s.inc && !s.inc.wrong && !opts._sawWrong) { await sleep(60); return true; }
      if (s.inc?.wrong) opts._sawWrong = true;
      return false;
    };
  }
  const r = await playBattle(page, opts);
  return r;
}

/** v7 guided training: a real success advances by itself (no Enter). Wait for the next lesson (or the map after the last). */
export async function finishLesson(page) {
  await page.waitForFunction(() => {
    const t = document.querySelector('[data-lesson]');
    return !t || t.getAttribute('data-lesson-phase') !== 'done' || document.querySelector('[data-lesson-ack]');
  }, null, { timeout: 15000 });
  await sleep(100);
}
export { playBattle, readState, waitScreen };

/** v7: Skip training (or finishing it) lands on the map with the next level highlighted; this opens that node with a click. */
export async function openFirstNode(page) {
  await waitScreen(page, 'map');
  await page.locator('[data-state=open] [data-action^=chapter-], [data-state=open] button').first().click();
}
