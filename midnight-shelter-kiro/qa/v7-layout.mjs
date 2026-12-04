// v7 batch 4: layout, labels, focus and touch at the current candidate, sequentially, one browser at a time.
//  T  Tutorial at 1280x720, 1366x768 and 390x844: every lesson's one instruction panel between the HUD and the arena, above the
//     fold, sharp, text fully visible and clear of the controls, no scroll (done texts at 1280x720: v7-tutorial).
//  B  Battle at 1280x720, 1366x768 and 390x844: Preparing/Released labels in their reserved row, clear of the figures,
//     not wrapping; no document/nested scroll on laptop, no horizontal overflow on phone; touch targets >= 44 px.
//  A  Every boss battle (live) stands in its empty arena.
//  S  Key screens (title, opening, story cinematic, map, practice, gallery, duel menu): no scroll on laptop, no horizontal
//     overflow on phone, visible keyboard focus, 44 px targets.
import { launch, Checks, shot, sleep, realWait, BASE, scrollReport, smallTargets } from './lib/chrome.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { startPractice } from './lib/practice.mjs';
import { castLabelIssues, instructionIssues, lessonPanelIssues, oldProfile, seedProfile } from './lib/v7.mjs';

const c = new Checks('v7-layout', 420000);
const T0 = Date.now();
const opened = [];
const SIZES = [{ name: '1280x720', vp: { width: 1280, height: 720 } }, { name: '1366x768', vp: { width: 1366, height: 768 } }, { name: '390x844', vp: { width: 390, height: 844 }, phone: true }];
const scrollOk = (sr, phone) => (phone ? sr.docW <= sr.vw : sr.docH <= sr.vh && sr.docW <= sr.vw && sr.nested.length === 0);

try {
  // ------------------------------------------------------------ T
  // Every lesson at laptop and phone sizes: the one instruction panel sits between the HUD and the arena, above the fold,
  // fully visible, sharp and clear of its controls; no document scroll on laptop, no horizontal overflow on phone.
  for (const size of SIZES) {
    const h = await launch({ viewport: size.vp, touch: size.phone, mobile: size.phone });
    opened.push(h);
    const p = h.page;
    await seedProfile(p, oldProfile({ seenScenes: ['opening', 'story-intro'] }), '?seed=7001');
    await p.locator('[data-action=begin]').click();
    await waitScreen(p, 'training');
    const bad = [];
    for (let i = 0; i < 14; i++) {
      const key = await p.evaluate(() => document.querySelector('[data-lesson]')?.getAttribute('data-lesson'));
      const b1 = [...(await instructionIssues(p)), ...(await lessonPanelIssues(p))];
      // Only the five timed curse drills open frozen behind Start curse challenge; every other lesson is already active.
      if (await p.locator('[data-action=lesson-start]').count()) await p.locator('[data-action=lesson-start]').click();
      await sleep(250);
      const b2 = [...(await instructionIssues(p)), ...(await lessonPanelIssues(p))];
      const sr = await scrollReport(p);
      if (b1.length || b2.length || !scrollOk(sr, size.phone)) bad.push(`${key}: ${[...b1, ...b2].join(', ')} ${scrollOk(sr, size.phone) ? '' : JSON.stringify(sr)}`);
      if (size.name === '1366x768' && key === 'memory') await shot(p, 'v7b4-23-tutorial-memory-1366');
      if (size.name === '1366x768' && key === 'boss') await shot(p, 'v7b4-24-tutorial-boss-1366');
      if (i < 13) { await p.locator('[data-action=skip-step]').click(); await sleep(300); }
    }
    c.ok(`T ${size.name}: all 14 lessons show one panel between the HUD and the arena, above the fold, sharp, fully visible and clear of the controls; ${size.phone ? 'no horizontal overflow' : 'no scroll'}`, bad.length === 0, bad.join(' | '));
    await h.close();
  }

  // ------------------------------------------------------------ B
  for (const size of SIZES) {
    const h = await launch({ viewport: size.vp, touch: size.phone, mobile: size.phone });
    opened.push(h);
    const p = h.page;
    await startPractice(p, { rival: 'devil', wpm: 60, seed: 12 });
    const issues = []; let labels = 0; let release = false; let shotTaken = false;
    const sr0 = await scrollReport(p);
    await playBattle(p, {
      wpm: 80, err: 0, seed: 3, ult: false, maxMs: 25000, hintReadMs: 300,
      stopWhen: () => labels >= 12 && release,
      hook: async () => {
        const n = await p.locator('[data-cast-note]').count();
        if (n) {
          labels++;
          issues.push(...(await castLabelIssues(p)));
          const kinds = await p.evaluate(() => [...document.querySelectorAll('[data-cast-note]')].map(e => e.getAttribute('data-cast-kind')));
          if (kinds.includes('release')) release = true;
          if (!shotTaken && kinds.includes('release')) { shotTaken = true; await shot(p, `v7b4-25-cast-labels-${size.name}`); }
        }
        return false;
      },
    });
    const sr = await scrollReport(p);
    const small = size.phone ? (await smallTargets(p)).filter(x => !/data-typing/.test(x)) : [];
    c.ok(`B ${size.name}: cast labels sit in their reserved row, clear of both figures, two lines, figures stay visible`, labels > 0 && issues.length === 0, `${labels} samples; ${[...new Set(issues)].join(' | ')}`);
    c.ok(`B ${size.name}: ${size.phone ? 'no horizontal overflow' : 'no document or nested scroll'} in battle`, scrollOk(sr0, size.phone) && scrollOk(sr, size.phone), JSON.stringify(sr));
    if (size.phone) c.ok('B 390x844: every battle touch target is at least 44 px', small.length === 0, small.join(', '));
    await h.close();
  }

  // ------------------------------------------------------------ A
  {
    const h = await launch();
    opened.push(h);
    const p = h.page;
    const rep = [];
    for (const [ch, boss] of [['miso', 'clown'], ['rattle', 'undertaker'], ['moth', 'revenant'], ['devil', 'devil']]) {
      await startPractice(p, { rival: ch, wpm: 32, seed: 3 });
      const bg = await p.evaluate(() => getComputedStyle(document.querySelector('[data-region=stage]')).backgroundImage);
      rep.push(`${ch}:${new RegExp(`/v7/arenas/${boss}\\.webp`).test(bg) && !/-intro\.webp/.test(bg) ? 'ok' : bg.slice(0, 80)}`);
    }
    c.ok('A: all four live battles stand in their empty arenas', rep.every(x => x.endsWith(':ok')), rep.join(' | '));
    await h.close();
  }

  // ------------------------------------------------------------ S
  for (const size of SIZES) {
    const h = await launch({ viewport: size.vp, touch: size.phone, mobile: size.phone });
    opened.push(h);
    const p = h.page;
    const rep = [];
    const check = async name => { await sleep(400); const sr = await scrollReport(p); const small = size.phone ? await smallTargets(p) : []; rep.push(`${name}:${scrollOk(sr, size.phone) && small.length === 0 ? 'ok' : JSON.stringify({ sr, small })}`); };
    await seedProfile(p, oldProfile({ completed: ['miso'], trainingDone: true, seenScenes: ['story-intro', 'miso-intro', 'miso-release'] }));
    await check('title');
    if (!size.phone) {
      // Keyboard: Tab reaches the title actions, each with a visible focus indicator.
      const seen = [];
      for (let i = 0; i < 8; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => { const e = document.activeElement; if (e === document.body) return 'body(tab wrap):visible'; const cs = getComputedStyle(e); return `${e.getAttribute('data-action')}:${cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 || cs.boxShadow !== 'none' ? 'visible' : 'NONE'}`; })); }
      rep.push(`focus:${seen.every(x => x.endsWith(':visible')) ? 'ok' : seen.join(',')}`);
    }
    await p.locator('[data-action=begin]').click();
    await waitScreen(p, 'opening');
    await realWait(800);
    await check('opening');
    await realWait(450); await p.keyboard.press('Escape');
    await waitScreen(p, 'map');
    await check('map');
    await p.goto(BASE); await p.locator('[data-action=gallery]').click(); await waitScreen(p, 'gallery');
    const thumbs = await p.evaluate(() => [...document.querySelectorAll('[data-scene] img')].map(i => new URL(i.src).pathname));
    rep.push(`gallery-thumbs:${thumbs.length === 10 && thumbs.every(t => t.startsWith('/v7/story/ember-')) ? 'ok' : thumbs.join(',')}`);
    await check('gallery');
    await p.locator('[data-action=play-miso-intro]').click(); await waitScreen(p, 'cinematic');
    await realWait(800);
    await check('cinematic');
    await p.goto(BASE); await p.locator('[data-action=practice]').click(); await waitScreen(p, 'practice');
    await check('practice');
    await p.goto(BASE); await p.locator('[data-action=duel]').click(); await waitScreen(p, 'duel');
    await check('duel-menu');
    if (size.name === '390x844') await shot(p, 'v7b4-26-phone-duel-menu');
    c.ok(`S ${size.name}: title, opening, map, gallery (v7 thumbnails), cinematic, practice and duel menu: ${size.phone ? 'no horizontal overflow, 44 px targets' : 'no scroll, visible keyboard focus'}`, rep.every(x => x.endsWith(':ok')), rep.filter(x => !x.endsWith(':ok')).join(' | '));
    c.ok(`S ${size.name}: no page errors`, h.errors.length === 0, h.errors.join(' | '));
    await h.close();
  }
} catch (e) {
  c.ok('script ran without an exception', false, String(e?.stack ?? e).slice(0, 500));
} finally {
  for (const h of opened) await h.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
