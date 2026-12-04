// v7 batch 4: the new combat in real Chrome, played with real keys (qa/lib/bot.mjs). Nothing edits engine state.
//  P  Practice against the Pallbearer, the Black Veil and the Devil (default; V7_ONLY=miso,... to choose): the real
//     phase-2 power-up (facts from the shipped BOSS_PLANS, frozen clocks, guarded Enter, focus back), the unique ultimate
//     landing (its own film, damage and effect once, Esc pauses the film), one layer at a time; poses, cast labels and
//     release anchors; the empty arena (read during the live battle).
// Bounded scenarios live in their own processes: qa/v7-ult.mjs (Grinwick landing, counter, Soulfire clear, lethal,
// reduced motion) and qa/v7-seal.mjs (story seal recitation and pause cancel).
import { launch, Checks, shot, sleep, realWait, BASE, audioSnapshot } from './lib/chrome.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { startPractice } from './lib/practice.mjs';
import { oldProfile, root, seedProfile, videoOf } from './lib/v7.mjs';
import { BOSS_PLANS, ULTIMATES } from '../src/shared/engine/balance.ts';
import { powerupFacts } from '../src/shared/engine/battle.ts';
import { RELEASE_ANCHORS } from '../src/ui/avatar/anchors.ts';

const c = new Checks('v7-combat', 600000);
const T0 = Date.now();
const opened = [];
const BOSS = { miso: 'clown', rattle: 'undertaker', moth: 'revenant', devil: 'devil' };
const NAME = { miso: 'Grinwick', rattle: 'The Pallbearer', moth: 'The Black Veil', devil: 'The Devil' };
const hud = p => p.evaluate(() => { const m = [...document.querySelectorAll('[data-region=hud] [role=meter]')]; const v = l => Number(m.find(x => x.getAttribute('aria-label') === l)?.getAttribute('aria-valuenow') ?? NaN); return { me: Number(m[0]?.getAttribute('aria-valuenow')), foe: Number(m.filter(x => x.getAttribute('aria-label') === 'Spirit').at(-1)?.getAttribute('aria-valuenow')), soul: v('Soulfire'), cursed: Boolean(document.querySelector('[data-region=curse]')), jinx: Boolean(document.querySelector('[data-jinx]')) }; });
const layers = p => p.evaluate(() => ({ holds: document.querySelectorAll('[data-hold]').length, dialogs: document.querySelectorAll('dialog[open]').length, cutin: document.querySelectorAll('[data-region=cutin]').length }));
const frozenSnap = p => p.evaluate(() => [...document.querySelectorAll('[data-packet]')].map(e => e.getAttribute('data-pos')).join(',') + '|' + [...document.querySelectorAll('[data-region=hud] [role=meter]')].map(m => m.getAttribute('aria-valuenow')).join(',') + '|' + (document.querySelector('[data-region=curse]')?.textContent ?? ''));
const poseFacts = p => p.evaluate(() => {
  const you = document.querySelector('[data-role=you]'); const foe = document.querySelector('[data-role=target]');
  const fy = you?.querySelector('[class*=figure]'); const ff = foe?.querySelector('[class*=figure]');
  return {
    you: you?.querySelector('[data-pose]')?.getAttribute('data-pose'), youArt: you?.querySelector('[data-pose]')?.getAttribute('data-pose-art'), youImg: you?.querySelector('img')?.getAttribute('src'),
    foe: foe?.querySelector('[data-pose]')?.getAttribute('data-pose'), foeArt: foe?.querySelector('[data-pose]')?.getAttribute('data-pose-art'), foeImg: foe?.querySelector('img')?.getAttribute('src'),
    staff: fy ? [getComputedStyle(fy).getPropertyValue('--staff-x').trim(), getComputedStyle(fy).getPropertyValue('--staff-y').trim()] : null,
    hand: ff ? [getComputedStyle(ff).getPropertyValue('--hand-x').trim(), getComputedStyle(ff).getPropertyValue('--hand-y').trim()] : null,
    // The label is two spans (verb, spell) since the batch 4 reserved-row layout; read its data attributes, not glued text.
    noteYou: (e => e ? `${e.getAttribute('data-cast-kind')}:${e.getAttribute('data-cast-spell')}` : null)(document.querySelector('[data-cast-note=a]')), noteFoe: (e => e ? `${e.getAttribute('data-cast-kind')}:${e.getAttribute('data-cast-spell')}` : null)(document.querySelector('[data-cast-note=b]')),
    streakYou: Boolean(you?.querySelector('[data-fx=streak]')), streakFoe: Boolean(foe?.querySelector('[data-fx=streak]')),
  };
});
const pct = n => `${(n * 100).toFixed(1)}%`;

try {
  // ------------------------------------------------------------ P: each rival in Practice
  const ONLY = process.env.V7_ONLY ? process.env.V7_ONLY.split(',') : ['rattle', 'moth', 'devil'];
  for (const [ch, wpm] of [['miso', 32], ['rattle', 32], ['moth', 60], ['devil', 120]].filter(([x]) => !ONLY || ONLY.includes(x))) {
    const h = await launch();
    opened.push(h);
    const p = h.page;
    await startPractice(p, { rival: ch, wpm, seed: 21 });
    const boss = BOSS[ch];
    const arenaAtStart = await p.evaluate(() => getComputedStyle(document.querySelector('[data-region=stage]')).backgroundImage);
    const u = ULTIMATES[ch];
    const plan = BOSS_PLANS[ch];
    const rec = { powerup: null, hits: [], countered: [], strip: [], poses: { prepare: 0, release: 0, panic: 0, foePrepare: 0, foeRelease: 0, notes: new Set(), anchorBad: [] }, layerBad: [], typo: false };
    let mode = 'land';      // first ultimate: stop casting so it really lands
    let lastHud = await hud(p);
    let windup = false;
    let soulfireArmed = false;
    const doneAfter = () => rec.hits.length >= 1 && (rec.countered.length >= 1 || rec.hits.length >= 2);
    const r = await playBattle(p, {
      wpm: 85, err: 0.01, seed: 5, ult: false, maxMs: 200000, hintReadMs: 450,
      stopWhen: s => rec.hits.length >= 1 || s.phase === 'lost',
      onTick: s => { if (s.strip && rec.strip.at(-1) !== s.strip) rec.strip.push(s.strip); },
      onHold: async (s, { page }) => {
        const lay = await layers(page);
        if (lay.holds !== 1 || lay.dialogs !== 0 || lay.cutin !== 0) rec.layerBad.push(JSON.stringify(lay));
        if (s.hold === 'powerup' && !rec.powerup) {
          await page.keyboard.press('Enter'); await sleep(60);
          const guarded = (await readState(page)).hold === 'powerup';
          const text = await page.locator('[data-powerup-facts]').innerText();
          const title = await page.locator('#powerup-title').innerText();
          const a = await frozenSnap(page); await realWait(1000); const b = await frozenSnap(page);
          const to = Number(/Phase (\d)/.exec(await page.evaluate(() => document.querySelector('[data-phase]')?.textContent ?? ''))?.[1] ?? 2) - 1;
          const want = powerupFacts(plan, 0, Math.max(1, to), wpm, NAME[ch], true);
          await shot(page, `v7b4-15-powerup-${boss}`);
          await realWait(200); await page.keyboard.press('Enter'); await sleep(300);
          const focusBack = await page.evaluate(() => document.activeElement?.hasAttribute('data-typing'));
          rec.powerup = { guarded, frozen: a === b, text, title, want, focusBack, closed: !(await readState(page)).hold };
          return true;
        }
        if (s.hold === 'ult-hit') {
          const before = lastHud;
          await realWait(1200);
          const film = await videoOf(page, '[data-hold=ult-hit] video');
          const result = await page.locator('[data-ult-result]').innerText();
          const paused = await (async () => { await page.keyboard.press('Escape'); await sleep(400); const v1 = await videoOf(page, '[data-hold=ult-hit] video'); await realWait(600); const v2 = await videoOf(page, '[data-hold=ult-hit] video'); const dlg = await page.locator('dialog[data-dialog=pause][open]').count(); await page.locator('[data-action=resume]').click(); await sleep(400); return { dlg, still: v1 && v2 && Math.abs(v2.t - v1.t) < 0.05, v1: v1?.t, v2: v2?.t }; })();
          if (rec.hits.length === 0) await shot(page, `v7b4-16-ult-hit-${boss}`);
          const skipLabel = await page.locator('[data-action=ult-hit-continue]').innerText();
          await realWait(450); await page.keyboard.press('Enter'); await sleep(500);
          const after = await hud(page);
          rec.hits.push({ film, result, before, after, paused, skipLabel });
          mode = ch === 'moth' || ch === 'devil' ? 'soulfire' : 'counter';
          windup = false;
          return true;
        }
        return false;
      },
      hook: async (s, { press }) => {
        lastHud = await hud(p);
        const pf = await poseFacts(p);
        if (pf.you === 'prepare') rec.poses.prepare++;
        if (pf.foe === 'prepare') rec.poses.foePrepare++;
        if (pf.you === 'panic') rec.poses.panic++;
        if (pf.noteYou) rec.poses.notes.add(pf.noteYou);
        if (pf.you === 'release' && pf.youArt === 'delivered') {
          rec.poses.release++;
          const want = [pct(1 - RELEASE_ANCHORS.ember.x), pct(RELEASE_ANCHORS.ember.y)];
          if (pf.staff?.join() !== want.join()) rec.poses.anchorBad.push(`you ${pf.staff} != ${want}`);
          if (rec.poses.release === 1) await shot(p, `v7b4-17-release-${boss}`);
        }
        if (pf.foe === 'release' && pf.foeArt === 'delivered') {
          rec.poses.foeRelease++;
          const want = [pct(RELEASE_ANCHORS[boss].x), pct(RELEASE_ANCHORS[boss].y)];
          if (pf.hand?.join() !== want.join()) rec.poses.anchorBad.push(`foe ${pf.hand} != ${want}`);
        }
        if (pf.you === 'prepare' && rec.poses.prepare === 3) await shot(p, `v7b4-18-prepare-${boss}`);
        // One deliberate typo per run (panic pose), early on.
        if (!rec.typo && s.stage === 'cast' && s.inc && s.inc.typed.length === 3) { rec.typo = true; await press('#'); await sleep(120); await press('Backspace'); return true; }
        const w = await p.evaluate(() => document.querySelector('[data-rival-ult]')?.getAttribute('data-rival-ult'));
        const inLane = await p.locator('[data-packet=ultimate][data-from=b]').count();
        if (w === 'windup' || inLane) windup = true;
        if (mode === 'land' && windup) { await sleep(80); return true; }
        if (mode === 'soulfire' && inLane && s.ultReady && !soulfireArmed) { soulfireArmed = true; await p.keyboard.press('Shift+Enter'); await sleep(200); return true; }
        return false;
      },
    });
    const strip = rec.strip.join(' | ');
    const cleared = strip.match(new RegExp(`(counters|Soulfire clears) ${u.name}`));
    if (cleared) rec.countered.push(cleared[0]);
    const pu = rec.powerup;
    c.ok(`P ${ch}: the phase-2 power-up appears once with the plan's real facts`, pu && pu.want.lines.every(l => pu.text.includes(l)) && pu.title === pu.want.title && (ch !== 'devil' || /Typing speed unchanged: 120 WPM/.test(pu.text)), JSON.stringify(pu));
    c.ok(`P ${ch}: while held nothing moves (lane, meters, curse timer); an Enter inside 400 ms does not close it; Continue returns focus to typing`, pu?.frozen && pu.guarded && pu.closed && pu.focusBack, JSON.stringify(pu && { frozen: pu.frozen, guarded: pu.guarded, closed: pu.closed, focusBack: pu.focusBack }));
    const h1 = rec.hits[0];
    const dmg = Number(/^-(\d+) Spirit/.exec(h1?.result ?? '')?.[1] ?? NaN);
    const effectOk = !h1 ? false : ch === 'miso' ? /ink curse|already defending/.test(h1.result) : ch === 'rattle' ? /heals \d+ Spirit|heals nothing/.test(h1.result) && h1.after.foe >= h1.before.foe : ch === 'moth' ? /word jinx/.test(h1.result) : /Soulfire loses \d+ charge/.test(h1.result) && h1.after.soul <= h1.before.soul;
    c.ok(`P ${ch}: ${u.name} lands for real: its own film plays, damage applies once (${u.damage}) and its effect is stated`, h1?.film?.src === `/v7/video/ultimate-${boss}.mp4` && h1.film.t > 0.5 && dmg === u.damage && effectOk && h1.before.me - h1.after.me <= u.damage + 12, JSON.stringify(h1));
    c.ok(`P ${ch}: Esc during the film pauses it (one pause dialog, film still), Resume continues; the button reads Skip until the end`, h1?.paused?.dlg === 1 && h1.paused.still && /Skip|Continue/.test(h1.skipLabel), JSON.stringify(h1?.paused));
    c.ok(`P ${ch}: never more than one blocking layer (no stacked power-up, film, cut-in or dialog)`, rec.layerBad.length === 0, rec.layerBad.join(' | '));
    c.ok(`P ${ch}: you and ${NAME[ch]} show prepare and release poses (delivered art), a typo shows panic, cast pop-ups name the spells`, rec.poses.prepare > 0 && rec.poses.release > 0 && rec.poses.foePrepare > 0 && rec.poses.panic > 0 && [...rec.poses.notes].some(n => /^prepare:\S/.test(n)) && [...rec.poses.notes].some(n => /^release:\S/.test(n)), JSON.stringify({ ...rec.poses, notes: [...rec.poses.notes] }));
    c.ok(`P ${ch}: release projectiles start at the measured prop tip of the release painting`, rec.poses.anchorBad.length === 0 && (rec.poses.release > 0), rec.poses.anchorBad.slice(0, 3).join(' | ') || `you ${rec.poses.release}, foe ${rec.poses.foeRelease} samples`);
    c.ok(`P ${ch}: the empty ${boss} arena is the backdrop`, new RegExp(`/v7/arenas/${boss}\\.webp`).test(arenaAtStart), arenaAtStart.slice(0, 120));
    if (!rec.hits.length) console.log(`DEBUG ${ch} strip tail: ${rec.strip.slice(-25).join(' || ')}`);
    c.ok(`P ${ch}: no page errors`, h.errors.length === 0, h.errors.join(' | '));
    await h.close();
  }

} catch (e) {
  c.ok('script ran without an exception', false, String(e?.stack ?? e).slice(0, 500));
} finally {
  for (const h of opened) await h.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
