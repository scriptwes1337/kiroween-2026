import { BASE, sleep } from './chrome.mjs';
import { waitScreen } from './bot.mjs';

/** Opens Practice for a boss and pace and starts the battle with real clicks. A `seed` in the URL is the documented QA aid. */
export async function startPractice(page, { rival = 'miso', wpm = null, seed = 11 } = {}) {
  await page.goto(`${BASE}/?seed=${seed}`);
  await page.locator('[data-action=practice]').click();
  await waitScreen(page, 'practice');
  await page.locator(`[data-rival=${rival}]`).click();
  if (wpm !== null) await page.locator(`[data-preset="${wpm}"]`).click();
  await page.locator('[data-action=start-practice]').click();
  await waitScreen(page, 'battle');
  await page.waitForSelector('[data-card]');
}

export const meters = page => page.evaluate(() => [...document.querySelectorAll('[data-region=hud] [role=meter]')].map(m => Number(m.getAttribute('aria-valuenow'))));

/** Elements inside the battle's regions whose content is cut off vertically (clipped by overflow: hidden). */
export const clipped = page => page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('[data-battle] [data-region], [data-battle] [data-region] *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || el.clientHeight === 0) continue;
    if (el.closest('[role=img]')) continue; // deliberate portrait crops
    if (el.closest('.sr-only')) continue; // deliberate 1x1 screen-reader text (base.css), not visible content
    if (cs.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 2) out.push(`${el.getAttribute('data-region') ?? el.tagName.toLowerCase() + '.' + String(el.className).split('_')[1]} ${el.scrollHeight}>${el.clientHeight}`);
  }
  return out;
});

/** Dismisses a first-occurrence hint only if one is actually open. Returns its text, or null. */
export async function dismissHint(page) {
  const open = await page.locator('dialog[data-dialog=hint][open]').count();
  if (!open) return null;
  const text = await page.locator('[data-hint-text]').textContent();
  await page.waitForTimeout(450); // longer than the dialog's 400 ms key guard; this is a click anyway
  await page.locator('[data-action=hint-ok]').click();
  await page.waitForTimeout(80);
  return text;
}
