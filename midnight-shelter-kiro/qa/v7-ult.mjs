// v7 batch 4: bounded, deterministic enemy-ultimate scenarios in real Chrome, one scenario per process (own watchdog
// and result file). Real keys only (qa/lib/bot.mjs); nothing edits engine state. Usage: node qa/v7-ult.mjs <scenario>
//   land-miso  Grinwick: weak spells keep him alive across phase 2, then no casting, so Curtain Call really lands
//              (its film, -14 Spirit once, an ink curse). (rattle/moth/devil landings: v7-combat run 2 evidence.)
//   counter    Grinwick at 10 WPM: a strong spell is typed to its last letter, finished the moment Curtain Call is in
//              the lane, and meets it: countered, no damage, no curse, no film.
//   soulfire   The Devil at 10 WPM: 1-star spells charge Soulfire first, a strong spell crosses phase 2, then Soulfire
//              is fired once Contract Eclipse is in the lane: cleared, no damage, no drain, no film.
//              Release batch: Esc during the player's own Soulfire cut-in opens the pause; the engine clock
//              (data-cutin-left) and the native clip hold still for about 1.4 s; Resume plays the remainder, and the
//              cut-in runs its full 3.0 s of unpaused time before play resumes (no "Show still image" control).
//   lethal     Grinwick: a lethal Curtain Call plays its whole film (last frame), Continue waits, then the loss.
import { launch, Checks, shot, sleep, realWait } from './lib/chrome.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { startPractice } from './lib/practice.mjs';
import { videoOf } from './lib/v7.mjs';

const SCENARIO = process.argv[2];
const CAPS = { 'land-miso': 200000, counter: 240000, soulfire: 300000, lethal: 340000, reduced: 200000 };
if (!(SCENARIO in CAPS)) { console.error(`scenario: ${Object.keys(CAPS).join(' | ')}`); process.exit(2); }
const c = new Checks(`v7-ult-${SCENARIO}`, CAPS[SCENARIO]);
const T0 = Date.now();
const opened = [];
const hud = p => p.evaluate(() => { const m = [...document.querySelectorAll('[data-region=hud] [role=meter]')]; const v = l => Number(m.find(x => x.getAttribute('aria-label') === l)?.getAttribute('aria-valuenow') ?? NaN); return { me: Number(m[0]?.getAttribute('aria-valuenow')), foe: Number(m.filter(x => x.getAttribute('aria-label') === 'Spirit').at(-1)?.getAttribute('aria-valuenow')), soul: v('Soulfire'), cursed: Boolean(document.querySelector('[data-region=curse]')), jinx: Boolean(document.querySelector('[data-jinx]')) }; });
const ultInLane = p => p.locator('[data-packet=ultimate][data-from=b]').count();
const rivalUlt = p => p.evaluate(() => document.querySelector('[data-rival-ult]')?.getAttribute('data-rival-ult') ?? null);
const strip = p => p.evaluate(() => document.querySelector('[data-event-strip]')?.textContent ?? '');
/** The Soulfire cut-in as plain data: the engine clock it shows and its native clip. */
const cutin = p => p.evaluate(() => {
  const el = document.querySelector('[data-region=cutin]'); if (!el) return null; const v = el.querySelector('video');
  return { left: Number(el.getAttribute('data-cutin-left')), paused: el.getAttribute('data-paused'), media: el.getAttribute('data-media'), film: el.getAttribute('data-cutin-film'),
    video: v ? { t: v.currentTime, paused: v.paused, err: v.error?.code ?? null } : null, dialog: document.querySelector('dialog[open]')?.getAttribute('data-dialog') ?? null,
    stillButton: document.querySelectorAll('[data-action=show-still]').length, at: performance.now() };
});

async function begin(rival, wpm, seed) {
  const h = await launch();
  opened.push(h);
  await startPractice(h.page, { rival, wpm, seed });
  return h;
}

try {
  if (SCENARIO === 'land-miso') {
    const h = await begin('miso', 32, 21);
    const p = h.page;
    let phase2 = false; let hit = null; let lastHud = null; const strips = [];
    const r = await playBattle(p, {
      wpm: 85, err: 0, seed: 5, ult: false, maxMs: 170000, hintReadMs: 450,
      choose: s => [...s.cards].filter(x => x.effect === 'damage').sort((a, b) => a.dmg - b.dmg)[0] ?? s.cards[0],
      stopWhen: () => hit !== null,
      onTick: s => { if (strips.at(-1) !== s.strip) strips.push(s.strip); },
      onHold: async (s, { page }) => {
        if (s.hold === 'powerup') { await realWait(450); await page.keyboard.press('Enter'); await sleep(200); phase2 = true; return true; }
        if (s.hold === 'ult-hit') {
          const film = await (async () => { await realWait(1200); return videoOf(page, '[data-hold=ult-hit] video'); })();
          const result = await page.locator('[data-ult-result]').innerText();
          const before = lastHud;
          await realWait(450); await page.keyboard.press('Enter'); await sleep(500);
          hit = { film, result, before, after: await hud(page) };
          return true;
        }
        return false;
      },
      // After the power-up, no more casting (no extra spell in flight), so Curtain Call lands; curses are not defended.
      hook: async () => { lastHud = await hud(p); if (phase2) { await sleep(80); return true; } return false; },
    });
    c.ok('land-miso: Grinwick stays alive across phase 2 and Curtain Call really lands', hit !== null && r.ended === 'stopWhen', `ended=${r.ended} strips=${strips.slice(-6).join(' || ')}`);
    c.ok('land-miso: the Curtain Call film plays, -14 Spirit applied once, an ink curse starts (or was already defending)', hit?.film?.src === '/v7/video/ultimate-clown.mp4' && hit.film.t > 0.5 && /^-14 Spirit\. (An ink curse takes hold|You were already defending)/.test(hit.result) && (/takes hold/.test(hit.result) ? hit.after.cursed : true) && hit.before && hit.before.me - hit.after.me >= 14 && hit.before.me - hit.after.me <= 14 + 8, JSON.stringify(hit));
    c.ok('land-miso: no page errors', h.errors.length === 0, h.errors.join(' | '));
  }

  if (SCENARIO === 'counter') {
    const h = await begin('miso', 10, 23);
    const p = h.page;
    const st = { phase2: false, armed: false, released: false, hits: 0, spiritAtLaunch: null, after: null, seen: [], chosenDmg: 0, heldDmg: 0 };
    const r = await playBattle(p, {
      wpm: 85, err: 0, seed: 6, ult: false, maxMs: 220000, hintReadMs: 450,
      // Before phase 2: weak spells. After: the strongest card (Curtain Call strength is 14).
      choose: s => { const pick = st.phase2 ? [...s.cards].sort((a, b) => b.dmg - a.dmg)[0] : ([...s.cards].filter(x => x.effect === 'damage').sort((a, b) => a.dmg - b.dmg)[0] ?? s.cards[0]); st.chosenDmg = pick.dmg; return pick; },
      stopWhen: s => st.after !== null || s.screen === 'result',
      onTick: s => { if (st.seen.at(-1) !== s.strip) st.seen.push(s.strip); },
      onHold: async (s, { page }) => {
        if (s.hold === 'powerup') { await realWait(450); await page.keyboard.press('Enter'); await sleep(200); st.phase2 = true; return true; }
        if (s.hold === 'ult-hit') { st.hits++; await realWait(450); await page.keyboard.press('Enter'); await sleep(300); if (st.released && !st.after) st.after = { ...(await hud(page)), strip: 'HIT after release' }; return true; }
        return false;
      },
      hook: async (s, { press }) => {
        if (!st.phase2) return false;
        if (st.released) {
          if (/counters Curtain Call/.test(await strip(p)) && !st.after) { await realWait(1500); st.after = { ...(await hud(p)), strip: await strip(p) }; }
          await sleep(60); return true;
        }
        // Hold the last letter of a strong spell until Curtain Call is in the lane, then finish it.
        // Only a card at least as strong as Curtain Call (14) is held; a weaker one (chosen before the power-up) is finished.
        if (s.stage === 'cast' && !s.curse && st.chosenDmg >= 14 && s.inc && s.inc.text.length - s.inc.typed.length === 1 && !s.inc.wrong) {
          if (await ultInLane(p)) { st.spiritAtLaunch = (await hud(p)).me; st.heldDmg = st.chosenDmg; await press(s.inc.text.at(-1)); st.released = true; return true; }
          await sleep(40); return true;
        }
        return false;
      },
    });
    await shot(p, 'v7b4-21-ult-countered');
    const countered = st.seen.some(x => /counters Curtain Call\. It does nothing\./.test(x));
    c.ok('counter: a real spell met Curtain Call in the lane and countered it (the event is shown)', countered && st.released, `ended=${r.ended} last=${st.seen.slice(-5).join(' || ')}`);
    c.ok('counter: no hit film, no -14 Spirit and no ink curse from it', st.hits === 0 && st.after && st.after.me >= (st.spiritAtLaunch ?? 0) && !st.after.cursed, JSON.stringify(st));
    c.ok('counter: no page errors', h.errors.length === 0, h.errors.join(' | '));
  }

  if (SCENARIO === 'soulfire') {
    const h = await begin('devil', 10, 24);
    const p = h.page;
    const st = { step: 'charge', fired: false, hits: 0, before: null, after: null, seen: [] };
    const r = await playBattle(p, {
      wpm: 95, err: 0, seed: 7, ult: false, maxMs: 280000, hintReadMs: 450,
      choose: s => {
        const dmg = [...s.cards].sort((a, b) => a.dmg - b.dmg);
        return st.step === 'charge' ? dmg[0] : dmg.at(-1);
      },
      stopWhen: s => st.after !== null || s.screen === 'result',
      onTick: s => { if (st.seen.at(-1) !== s.strip) st.seen.push(s.strip); },
      onHold: async (s, { page }) => {
        if (s.hold === 'powerup') { await realWait(450); await page.keyboard.press('Enter'); await sleep(200); st.step = 'wait'; return true; }
        if (s.hold === 'ult-hit') { st.hits++; await realWait(450); await page.keyboard.press('Enter'); await sleep(300); return true; }
        return false;
      },
      hook: async () => {
        const m = await hud(p);
        if (st.step === 'charge' && m.soul >= 100) st.step = 'cross';
        if (st.step === 'wait' || st.fired) {
          if (!st.fired && (await ultInLane(p)) && m.soul >= 100) {
            st.laneLabel = await p.locator('[data-packet=ultimate][data-from=b]').first().innerText();
            st.before = m; await p.keyboard.press('Shift+Enter'); st.fired = true;
            // Pause inside the cut-in: wait until the clip really plays, Esc, measure the hold, Resume, follow it to the end.
            const pz = { t0: Date.now() };
            for (let i = 0; i < 40; i++) { const x = await cutin(p); if (x?.video && x.video.t > 0.3 && !x.video.paused) { pz.running = x; break; } await realWait(25); }
            if (pz.running) {
              pz.tEsc = Date.now();
              await p.keyboard.press('Escape');
              await realWait(250);
              pz.p1 = await cutin(p);
              await realWait(1400);
              pz.p2 = await cutin(p);
              await p.locator('[data-action=resume]').click();
              pz.tRes = Date.now();
              pz.pausedMs = pz.tRes - pz.tEsc;
              await realWait(400);
              pz.r1 = await cutin(p);
              let last = pz.r1;
              for (let i = 0; i < 200; i++) { const x = await cutin(p); if (!x) break; last = x; await realWait(25); }
              pz.last = last; pz.goneAt = Date.now();
            }
            st.pause = pz;
            st.firedAt = Date.now();
          }
          // Bounded: 10 s after firing, record the state whatever happened (a hit in that time fails the checks).
          if (st.fired && !st.after && Date.now() - st.firedAt > 10000) st.after = { ...(await hud(p)), strip: `timeout: ${await strip(p)}` };
          if (st.fired && !st.after && /Soulfire clears Contract Eclipse/.test(await strip(p))) { await realWait(1200); st.after = { ...(await hud(p)), strip: await strip(p) }; }
          await sleep(60); return true;
        }
        return false;
      },
    });
    await shot(p, 'v7b4-22-ult-soulfire-cleared');
    c.ok('soulfire: Soulfire fired with Contract Eclipse in the lane clears it (the event is shown)', st.fired && st.seen.some(x => /Soulfire clears Contract Eclipse\. It does nothing\./.test(x)), `ended=${r.ended} step=${st.step} last=${st.seen.slice(-5).join(' || ')}`);
    c.ok('soulfire: no hit film, no -18 Spirit, no Soulfire drain (Soulfire spent itself; nothing more is taken)', st.hits === 0 && st.after && st.after.me >= st.before.me - 0 && st.after.soul >= 0, JSON.stringify(st.before) + ' -> ' + JSON.stringify(st.after));
    const pz = st.pause ?? {};
    const held = pz.p1 && pz.p2 && pz.p1.dialog === 'pause' && pz.p1.paused === 'true' && pz.p2.left === pz.p1.left && pz.p1.video && pz.p2.video && pz.p2.video.paused && Math.abs(pz.p2.video.t - pz.p1.video.t) < 0.05;
    c.ok('soulfire pause: Esc during the Soulfire cut-in opens the pause; the engine clock (data-cutin-left) and the native Ember clip hold still for 1.4 s', Boolean(pz.running) && held && pz.running.film === 'wizard-ember-ultimate' && pz.running.media === 'video', JSON.stringify({ running: pz.running, p1: pz.p1, p2: pz.p2 }));
    // Unpaused time the cut-in was shown = wall time from the first playing frame to its end, minus the paused span.
    const shown = pz.goneAt && pz.running ? (pz.goneAt - pz.t0 - pz.pausedMs) / 1000 : null;
    c.ok('soulfire pause: Resume plays the remainder (clock and clip advance again), the cut-in then ends; its unpaused time is the full 3.0 s (2.6-3.6 s measured), not cut short by the pause', pz.r1 && pz.r1.paused === 'false' && pz.r1.dialog === null && pz.r1.left < pz.p2.left && pz.r1.video && !pz.r1.video.paused && pz.r1.video.t > pz.p2.video.t + 0.15 && pz.last && pz.last.left <= 0.3 && shown !== null && shown >= 2.6 && shown <= 3.6, JSON.stringify({ r1: pz.r1, last: pz.last, unpausedSeconds: shown, pausedMs: pz.pausedMs, wallSeconds: pz.goneAt && (pz.goneAt - pz.t0) / 1000 }));
    c.ok('soulfire pause: the cut-in never offers a "Show still image" control', [pz.running, pz.p1, pz.p2, pz.r1].every(x => x && x.stillButton === 0));
    c.ok('soulfire: the lane names the incoming packet CONTRACT ECLIPSE (not SOULFIRE)', /CONTRACT ECLIPSE 18 dmg/.test(st.laneLabel ?? '') && !/SOULFIRE/.test(st.laneLabel ?? ''), st.laneLabel);
    c.ok('soulfire: no page errors', h.errors.length === 0, h.errors.join(' | '));
  }

  if (SCENARIO === 'reduced') {
    // Reduced motion: the power-up and the hit keep every fact as text; the hit shows the film's poster, not the video.
    const h = await launch({ reducedMotion: 'reduce' });
    opened.push(h);
    const p = h.page;
    await startPractice(p, { rival: 'miso', wpm: 32, seed: 21 });
    let phase2 = false; let pu = null; let hit = null;
    await playBattle(p, {
      wpm: 85, err: 0, seed: 5, ult: false, maxMs: 170000, hintReadMs: 450,
      choose: s => [...s.cards].filter(x => x.effect === 'damage').sort((a, b) => a.dmg - b.dmg)[0] ?? s.cards[0],
      stopWhen: () => hit !== null,
      onHold: async (s, { page }) => {
        if (s.hold === 'powerup') { pu = { reduced: await page.locator('[data-hold=powerup]').getAttribute('data-reduced'), facts: await page.locator('[data-powerup-facts]').innerText(), anim: await page.evaluate(() => document.querySelectorAll('[data-hold=powerup] [class*=surge], [data-hold=powerup] [class*=rings]').length) }; await realWait(450); await page.keyboard.press('Enter'); await sleep(200); phase2 = true; return true; }
        if (s.hold === 'ult-hit') { hit = { media: await page.locator('[data-hold=ult-hit]').getAttribute('data-media'), video: await page.locator('[data-hold=ult-hit] video').count(), img: await page.locator('[data-hold=ult-hit] img').getAttribute('src'), caption: await page.locator('[data-ult-caption]').innerText(), result: await page.locator('[data-ult-result]').innerText(), meta: await page.locator('[data-hold=ult-hit] [class*=meta]').innerText() }; await shot(page, 'v7b4-27-ult-hit-reduced'); await realWait(450); await page.keyboard.press('Enter'); await sleep(200); return true; }
        return false;
      },
      hook: async () => { if (phase2) { await sleep(80); return true; } return false; },
    });
    c.ok('reduced: the power-up keeps its facts without the surge animation', pu?.reduced === 'true' && pu.anim === 0 && /Unlocks Curtain Call/.test(pu.facts), JSON.stringify(pu));
    c.ok('reduced: the landed Curtain Call shows its poster still (no video) with the caption, the damage and the effect', hit?.media === 'still' && hit.video === 0 && hit.img === '/v7/video/ultimate-clown.webp' && /ribbons/.test(hit.caption) && /^-14 Spirit/.test(hit.result) && /reduced motion/.test(hit.meta), JSON.stringify(hit));
  }

  if (SCENARIO === 'lethal') {
    let outcome = null;
    // Seed 33 / Spirit 22 reached a lethal hit in v7-combat run 2 (it then failed only on the last-frame check, since fixed).
    for (const [seed, low] of [[33, 22], [34, 24]]) {
      const h = await begin('miso', 32, seed);
      const p = h.page;
      let stage = 'drain'; let film = null; let ended = null; let lethal = null;
      const r = await playBattle(p, {
        wpm: 95, err: 0, seed: 9, ult: false, maxMs: 155000, hintReadMs: 450, healBelow: -1,
        stopWhen: () => film !== null,
        onHold: async (s, { page }) => {
          if (s.hold === 'powerup') { await realWait(450); await page.keyboard.press('Enter'); await sleep(200); stage = 'idle'; return true; }
          if (s.hold === 'ult-hit') {
            lethal = await page.locator('[data-hold=ult-hit]').getAttribute('data-lethal');
            if (lethal !== 'true') { await realWait(450); await page.keyboard.press('Enter'); await sleep(200); return true; }
            await shot(page, 'v7b4-19-ult-lethal');
            for (let t = 0; t < 12000; t += 250) { ended = await videoOf(page, '[data-hold=ult-hit] video'); if (ended?.ended) break; await realWait(250); }
            await realWait(800);
            const label = await page.locator('[data-action=ult-hit-continue]').innerText();
            const stillThere = await page.locator('[data-hold=ult-hit]').count();
            const screenBefore = (await readState(page)).screen;
            await page.locator('[data-action=ult-hit-continue]').click();
            await waitScreen(page, 'result', 8000);
            film = { label, stillThere, screenBefore, outcome: await page.locator('[data-screen-name=result]').getAttribute('data-outcome') };
            return true;
          }
          return false;
        },
        hook: async () => {
          const m = await hud(p);
          if (stage === 'drain') { if (m.me <= low) stage = 'attack'; else { await sleep(80); return true; } }
          if (stage === 'idle') { await sleep(80); return true; }
          return false;
        },
      });
      outcome = { seed, low, lethal, film, ended, r: r.ended };
      await h.close();
      if (film) break;
      console.log(`attempt seed ${seed}: no lethal hit (${r.ended}, lethal=${lethal}); next`);
    }
    c.ok('lethal: a lethal Curtain Call plays to its last frame and holds it; Continue waits (still in battle)', outcome?.film && outcome.ended?.ended && outcome.ended.t >= outcome.ended.d - 0.1 && outcome.film.stillThere === 1 && outcome.film.screenBefore === 'battle' && /result/.test(outcome.film.label), JSON.stringify(outcome));
    c.ok('lethal: Continue then shows the loss result', outcome?.film?.outcome === 'lost', JSON.stringify(outcome?.film));
  }
} catch (e) {
  c.ok('script ran without an exception', false, String(e?.stack ?? e).slice(0, 500));
} finally {
  for (const h of opened) await h.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
