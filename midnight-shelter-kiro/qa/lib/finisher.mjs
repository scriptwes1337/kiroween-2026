// v4 finale helper for the existing suites. Contract: evidence/midnight-shelter-rebuild/v4/actual-flow-contract.md
// (published by the UI owner, read from source; re-read it if the UI changes). The dedicated video/timing checks live in
// the UI owner's qa/v4-cinematics.mjs; this helper only lets older suites get from a real battle end to the result
// with real input, and report what they saw.
//
// Contract used here (nothing else is assumed):
//   section[data-screen-name="finale"]  data-finale-kind finisher|death (duel-won|duel-lost reserved), data-finale-id,
//     data-beat, data-paused, data-ended, data-media, data-media-status, data-elapsed, data-outcome won|lost (being added;
//     until it exists the outcome is derived from the kind: finisher = won, death = lost, as the contract states).
//   Buttons: [data-action=finale-skip] (until ended), [data-action=finale-continue] (once ended, same element),
//     [data-action=finale-pause] (not reduced), [data-action=finale-next] (reduced, until ended).
//   Keys: Enter / Escape skip after a 400 ms guard (repeat ignored); reduced motion: Enter steps captions, Escape skips.
//   Pointer is never guarded. Finisher 6.583 s (v7 native film), death 6 s; nothing advances on a timer at the end (Continue is needed).
//   The App root shows [data-screen=finale] in Story; in a duel the root stays "duel" and the finale is an inner section,
//   so this helper always queries the section, never the root name.
import { sleep } from './chrome.mjs';

export const FINALE_SEL = 'section[data-screen-name="finale"]';
export const FINALE_GUARD_MS = 400;
// v7: the boss finisher is its native v7 film (158 frames at 24 fps, about 6.58 s) with no seal prefix; death and duel 6 s.
export const FINALE_SECONDS = { finisher: 158 / 24, death: 6, 'duel-won': 6, 'duel-lost': 6 };
const OUTCOME_OF_KIND = { finisher: 'won', 'duel-won': 'won', death: 'lost', 'duel-lost': 'lost' };

/** Read-only view of the finale, or null when none is on screen. */
export const readFinale = page => page.evaluate(({ sel, map }) => {
  const f = document.querySelector(sel);
  if (!f) return null;
  const a = k => f.getAttribute(k);
  const kind = a('data-finale-kind');
  return {
    kind, id: a('data-finale-id'), beat: a('data-beat'), paused: a('data-paused') === 'true', ended: a('data-ended') === 'true',
    media: a('data-media'), mediaStatus: a('data-media-status'), elapsed: Number(a('data-elapsed') ?? NaN),
    outcome: a('data-outcome') ?? map[kind] ?? null, outcomeFrom: a('data-outcome') ? 'data-outcome' : 'kind',
    caption: f.querySelector('[data-caption]')?.textContent?.trim() ?? null,
    title: f.querySelector('[data-finale-title]')?.textContent?.trim() ?? null,
    actions: [...f.querySelectorAll('[data-action]')].map(b => b.getAttribute('data-action')),
  };
}, { sel: FINALE_SEL, map: OUTCOME_OF_KIND });

/** Waits (bounded, page-clock aware) until a finale shows. Returns its view or null. */
export async function waitFinale(page, maxMs = 3000, stepMs = 50) {
  for (let t = 0; t <= maxMs; t += stepMs) { const f = await readFinale(page); if (f) return f; await sleep(stepMs); }
  return null;
}

/**
 * Leaves a showing finale with real input and returns { seen, kind, outcome, outcomeFrom, how, ended, after }.
 *  how: 'click-skip'  (pointer, immediate, the default), 'key-skip' (Escape after the 400 ms guard),
 *       'watch'       (no input until data-ended=true, bounded by the contract duration + 3 s, then Continue by click).
 * Never touches app state; if the finale does not leave, `after` stays 'finale' and the caller's check fails.
 */
export async function passFinale(page, { how = 'click-skip', maxExtraMs = 3000 } = {}) {
  const f0 = await readFinale(page);
  if (!f0) return { seen: false };
  if (how === 'key-skip') { await sleep(FINALE_GUARD_MS + 60); await page.keyboard.press('Escape'); }
  else if (how === 'watch') {
    const limit = (FINALE_SECONDS[f0.kind] ?? 8) * 1000 + maxExtraMs;
    let f = f0;
    for (let t = 0; t <= limit && f && !f.ended; t += 100) { await sleep(100); f = await readFinale(page); }
    if (f?.ended) await page.locator(`${FINALE_SEL} [data-action=finale-continue]`).click();
  } else await page.locator(`${FINALE_SEL} [data-action=finale-skip], ${FINALE_SEL} [data-action=finale-continue]`).first().click();
  let gone = false;
  for (let t = 0; t <= 2000 && !gone; t += 50) { gone = !(await readFinale(page)); if (!gone) await sleep(50); }
  const after = await page.evaluate(() => document.querySelector('[data-screen]')?.getAttribute('data-screen') ?? null);
  return { seen: true, kind: f0.kind, id: f0.id, outcome: f0.outcome, outcomeFrom: f0.outcomeFrom, how, gone, after };
}
