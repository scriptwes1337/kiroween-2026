// v5 journey map in real Chrome: real progression only (a chapter is won by real keys), the travel walk on the first
// map visit after that win, no replay on revisit or reload, reduced motion (no walk, same arrival text), the painted
// map bitmap and its error fallback, and layout at 1280x720, 1366x768 (no scroll), 1024 and 1279 wide (compact,
// honest: vertical scroll allowed, never horizontal) and 390 wide (no horizontal overflow). Read-only DOM checks;
// selectors from evidence/midnight-shelter-rebuild/v5/map-implementation.md. Nothing is injected into app state.
import { launch, Checks, shot, sleep, BASE } from './lib/chrome.mjs';
import { enterThroughCinematic, passOpening, openFirstNode } from './lib/journey.mjs';
import { playBattle, waitScreen } from './lib/bot.mjs';
import { passFinale, waitFinale } from './lib/finisher.mjs';

const LIMIT_MS = Number(process.env.QA_MAX_MS ?? 300000);
const c = new Checks('v5-map', LIMIT_MS);
const T0 = Date.now();
const left = () => LIMIT_MS - (Date.now() - T0) - 20000;
const mapAttrs = p => p.evaluate(() => {
  const s = document.querySelector('[data-screen-name=map]');
  const art = document.querySelector('[data-map-art]');
  const img = document.querySelector('img[data-map-art-img]');
  return s ? {
    current: s.getAttribute('data-map-current'), next: s.getAttribute('data-map-next'), travelling: s.getAttribute('data-map-travelling'), reduced: s.getAttribute('data-reduced'),
    status: document.querySelector('[data-map-status]')?.textContent?.trim() ?? null, art: art?.getAttribute('data-map-art') ?? null,
    img: img ? { src: new URL(img.currentSrc || img.src).pathname, w: img.naturalWidth, ok: img.complete && img.naturalWidth > 0 } : null,
    focus: document.activeElement?.getAttribute('data-action') ?? null, at: document.querySelector('[data-map-avatar]')?.getAttribute('data-map-at') ?? null,
  } : null;
});
const fit = p => p.evaluate(() => {
  const de = document.documentElement;
  const small = [...document.querySelectorAll('[data-screen-name=map] button')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.width < 44 || r.height < 44); }).map(b => b.getAttribute('data-action'));
  const labels = [...document.querySelectorAll('[data-screen-name=map] li[data-chapter] button')].map(b => (b.textContent ?? '').trim());
  return { docW: de.scrollWidth, docH: de.scrollHeight, vw: innerWidth, vh: innerHeight, small, labels };
});

/** Fresh story to the chapter 1 battle, win it with real keys, through the finisher and the release scene to the map. */
async function winChapterOne(p, watch) {
  await p.goto(`${BASE}/?seed=100`);
  await p.locator('[data-action=begin]').click();
  await passOpening(p);
  await enterThroughCinematic(p);
  await waitScreen(p, 'training');
  await p.locator('[data-action=skip-training]').click();
  await openFirstNode(p);
  await enterThroughCinematic(p);
  await waitScreen(p, 'briefing');
  await sleep(450);
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
  await playBattle(p, { wpm: 110, err: 0.01, seed: 44, maxMs: Math.max(30000, left() - 60000), hintReadMs: 300 });
  if (await waitFinale(p, 4000)) await passFinale(p, { how: 'click-skip' });
  await waitScreen(p, 'result', 8000);
  await sleep(450);
  await p.locator('[data-action=result-continue]').click();
  await enterThroughCinematic(p);
  // Sample the map from its first paint: was the walk running?
  const seen = { travelling: false, first: null };
  for (let i = 0; i < 40; i++) {
    const m = await mapAttrs(p);
    if (m) { seen.first ??= m; if (m.travelling === 'true') seen.travelling = true; if (watch && seen.travelling && m.travelling === 'false') break; }
    await sleep(50);
  }
  return seen;
}

let h = null;
try {
  // ---------------------------------------------------------------- A: real travel after a real win, at 1280x720
  h = await launch();
  const p = h.page;
  const t = await winChapterOne(p, true);
  await sleep(1300);
  const a = await mapAttrs(p);
  c.ok('A: after the real chapter 1 win the wizard token walks to the cleared stop (data-map-travelling true, then false)', t.travelling && a?.travelling === 'false' && a.current === 'miso' && a.next === 'rattle', JSON.stringify({ t, a }));
  c.ok('A: the arrival is announced in the one polite status region (names Elias and the next destination)', /Elias/.test(a?.status ?? '') && /Next destination/i.test(a?.status ?? ''), a?.status ?? '');
  c.ok('A: the painted map bitmap is loaded (data-map-art loaded, /v5/scenes/journey-map.webp decoded)', a?.art === 'loaded' && a.img?.src === '/v5/scenes/journey-map.webp' && a.img.ok, JSON.stringify(a?.img));
  c.ok('A: keyboard focus starts on the next chapter button', a?.focus === 'chapter-rattle', String(a?.focus));
  await shot(p, 'v5-map-1280x720-after-win');
  for (const [w, hgt, strict] of [[1280, 720, true], [1366, 768, true], [1279, 720, false], [1024, 768, false], [390, 844, false]]) {
    await p.setViewportSize({ width: w, height: hgt }); await sleep(300);
    const f = await fit(p);
    const ok = f.docW <= f.vw && (!strict || f.docH <= f.vh) && f.small.length === 0 && f.labels.every(Boolean);
    c.ok(`A: ${w}x${hgt}: ${strict ? 'no document scroll at all' : 'no horizontal overflow (vertical scroll allowed in the compact layout)'}, map buttons >= 44 px, every chapter button labelled`, ok, JSON.stringify(f));
    await shot(p, `v5-map-${w}x${hgt}`);
  }
  await p.setViewportSize({ width: 1280, height: 720 });
  // Tab reaches the chapter buttons in order (keyboard).
  const tabbed = [];
  for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); tabbed.push(await p.evaluate(() => document.activeElement?.getAttribute('data-action'))); }
  c.ok('A: Tab moves through the map controls (chapter buttons and Title/Practice/Gallery are all reachable)', ['chapter-rattle', 'map-title', 'map-practice', 'map-gallery'].every(x => tabbed.includes(x)), tabbed.join(','));
  // Revisit: Title -> Map in the same session: no new walk (no replay loop).
  await p.locator('[data-action=map-title]').click();
  await waitScreen(p, 'title');
  // v7: the title's Play game resumes a returning player on the map (there is no separate map button).
  await p.locator('[data-action=begin]').click();
  await waitScreen(p, 'map');
  let again = false;
  for (let i = 0; i < 20; i++) { if ((await mapAttrs(p))?.travelling === 'true') again = true; await sleep(50); }
  c.ok('A: revisiting the map in the same session does not walk again', !again && (await mapAttrs(p))?.current === 'miso');
  // Reload: no walk either (the shown state is memory-only, and a reload has no fresh win).
  await p.reload();
  await p.waitForSelector('[data-action=begin]');
  // v7: Play game resumes a returning player on the map (no separate title map button).
  await p.locator('[data-action=begin]').click();
  await waitScreen(p, 'map');
  let reloaded = false;
  for (let i = 0; i < 20; i++) { if ((await mapAttrs(p))?.travelling === 'true') reloaded = true; await sleep(50); }
  c.ok('A: after a reload the saved progress shows the token at Elias\'s stop without a walk', !reloaded && (await mapAttrs(p))?.current === 'miso');
  c.ok('A: no page errors, no external requests', h.errors.length === 0 && h.external.length === 0, [...h.errors, ...h.external].join(' | '));
  // C: the bitmap cannot load (a real network abort; routing also bypasses the HTTP cache): the drawn fallback shows.
  await p.route('**/v5/scenes/journey-map.webp', route => route.abort('failed'));
  await p.reload();
  await p.waitForSelector('[data-action=begin]');
  // v7: Play game resumes a returning player on the map (no separate title map button).
  await p.locator('[data-action=begin]').click();
  await waitScreen(p, 'map');
  await sleep(500);
  const fb = await mapAttrs(p);
  c.ok('C: with the bitmap aborted the map shows its drawn fallback (data-map-art fallback) and keeps every chapter control', fb?.art === 'fallback' && (await p.locator('[data-screen-name=map] li[data-chapter] button').count()) === 4, JSON.stringify(fb));
  await shot(p, 'v5-map-art-fallback');
  await h.close();

  // ---------------------------------------------------------------- B: reduced motion: same real win, no walk, same arrival text
  h = await launch({ reducedMotion: 'reduce' });
  const r = h.page;
  const tr = await winChapterOne(r, false);
  await sleep(300);
  const b = await mapAttrs(r);
  c.ok('B: reduced motion: no walk animation, the token is at the real stop and the same arrival sentence is announced', !tr.travelling && b?.reduced === 'true' && b.current === 'miso' && /Elias/.test(b.status ?? ''), JSON.stringify({ tr, b }));
  await shot(r, 'v5-map-reduced');
  await h.close();

} catch (e) {
  c.ok('script ran without an exception', false, String(e?.stack ?? e).slice(0, 400));
} finally {
  await h?.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
