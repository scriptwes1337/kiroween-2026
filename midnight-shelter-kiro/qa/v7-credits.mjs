// v7 batch 4: the in-game Credits screen after the v7 credits update, and the battle stage with the 14 px cast labels.
//  C  Credits at 1280x720, 1366x768 (no document or nested scroll, every section fully inside the visible columns) and
//     390x844 (no horizontal overflow); the text credits the v7 media correctly and promises no customization.
//  F  Battle stage at 1280x720 and 1366x768: cast labels are at least 14 px, in their reserved row, clear of the figures.
// MS_BASE=http://127.0.0.1:4182 node qa/v7-credits.mjs
import { launch, Checks, shot, BASE, scrollReport, smallTargets, sleep } from './lib/chrome.mjs';
import { playBattle, waitScreen } from './lib/bot.mjs';
import { startPractice } from './lib/practice.mjs';
import { castLabelIssues, oldProfile, seedProfile } from './lib/v7.mjs';

const c = new Checks('v7-credits', 150000);
const opened = [];
const SIZES = [{ name: '1280x720', vp: { width: 1280, height: 720 } }, { name: '1366x768', vp: { width: 1366, height: 768 } }, { name: '390x844', vp: { width: 390, height: 844 }, phone: true }];
const scrollOk = (sr, phone) => (phone ? sr.docW <= sr.vw : sr.docH <= sr.vh && sr.docW <= sr.vw && sr.nested.length === 0);
const watchdog = setTimeout(() => { c.ok('finished within 120 s', false, 'timeout'); c.save(); Promise.all(opened.map(h => h.close())).finally(() => process.exit(124)); }, 120000);

try {
  // ------------------------------------------------------------ C
  for (const size of SIZES) {
    const h = await launch({ viewport: size.vp, touch: size.phone, mobile: size.phone });
    opened.push(h);
    const p = h.page;
    await seedProfile(p, oldProfile({ trainingDone: true, seenScenes: ['opening'] }));
    await p.locator('[data-action=credits]').click();
    await waitScreen(p, 'credits');
    await sleep(300);
    const sr = await scrollReport(p);
    // The columns box hides overflow on laptops, so a clipped section would not scroll: check every section is inside it.
    const clip = await p.evaluate(() => {
      const box = document.querySelector('[data-credit]')?.parentElement; if (!box) return ['no sections'];
      const b = box.getBoundingClientRect();
      return [...document.querySelectorAll('[data-credit]')].flatMap(e => { const r = e.getBoundingClientRect(); return r.bottom > b.bottom + 0.5 || r.right > b.right + 0.5 || r.bottom > innerHeight + 0.5 ? [`${e.getAttribute('data-credit')} ${Math.round(r.right)}x${Math.round(r.bottom)} outside ${Math.round(b.right)}x${Math.round(b.bottom)}`] : []; });
    });
    const small = size.phone ? await smallTargets(p) : [];
    c.ok(`C ${size.name}: ${size.phone ? 'no horizontal overflow, 44 px targets' : 'no document or nested scroll; all 7 sections fully visible'}`, scrollOk(sr, size.phone) && (size.phone ? small.length === 0 : clip.length === 0), JSON.stringify({ sr, clip, small }));
    if (size.name === '1280x720') {
      const t = await p.locator('[data-screen-name=credits]').innerText();
      const fonts = await p.evaluate(() => [...document.querySelectorAll('[data-credit] p')].map(e => parseFloat(getComputedStyle(e).fontSize)));
      c.ok('C: credits name the v7 media (poses and arenas by image generation; films, ultimates and neutral defeat by MiniMax) and Kiro/Codex roles', /10 casting poses/.test(t) && /4 empty battle arenas/.test(t) && /neutral defeat film/.test(t) && /ultimates/.test(t) && /Kiro CLI/.test(t) && /Codex agent did orchestration/.test(t), t.length + ' chars');
      c.ok('C: no customization promise; honest limits kept', !/custom wizard mode|customi[sz]e your|choose your wizard/i.test(t) && /no character customization/.test(t) && /human listening/.test(t) && /legal clearance/.test(t));
      c.ok('C: credit text is at least 14 px', fonts.length === 7 && fonts.every(f => f >= 14), fonts.join(','));
    }
    await shot(p, `v7b4-34-credits-${size.name}`);
    await h.close();
  }

  // ------------------------------------------------------------ F
  for (const size of SIZES.filter(s => !s.phone)) {
    const h = await launch({ viewport: size.vp });
    opened.push(h);
    const p = h.page;
    await startPractice(p, { rival: 'devil', wpm: 60, seed: 12 });
    const issues = []; const fonts = []; let samples = 0; let shotTaken = false;
    await playBattle(p, {
      wpm: 80, err: 0, seed: 3, ult: false, maxMs: 20000, hintReadMs: 300,
      stopWhen: () => samples >= 6 && shotTaken,
      hook: async () => {
        if (await p.locator('[data-cast-note]').count()) {
          samples++;
          issues.push(...(await castLabelIssues(p)));
          fonts.push(...(await p.evaluate(() => [...document.querySelectorAll('[data-cast-note]')].map(e => parseFloat(getComputedStyle(e).fontSize)))));
          if (!shotTaken) { shotTaken = true; await shot(p, `v7b4-35-stage-font14-${size.name}`); }
        }
        return false;
      },
    });
    const sr = await scrollReport(p);
    c.ok(`F ${size.name}: cast labels are at least 14 px, in their row and clear of the figures; no scroll`, samples > 0 && fonts.every(f => f >= 14) && issues.length === 0 && scrollOk(sr, false), `${samples} samples; fonts ${[...new Set(fonts)].join(',')}; ${[...new Set(issues)].join(' | ')} ${JSON.stringify(sr)}`);
    c.ok(`F ${size.name}: no external requests and no page errors`, h.external.length === 0 && h.errors.length === 0, [...h.external, ...h.errors].join(' | '));
    await h.close();
  }
} catch (e) {
  c.ok('the credits run completed without an exception', false, String(e?.stack ?? e).slice(0, 500));
}
clearTimeout(watchdog);
await Promise.all(opened.map(h => h.close().catch(() => undefined)));
const failed = c.save({ base: BASE });
process.exit(failed ? 1 : 0);
