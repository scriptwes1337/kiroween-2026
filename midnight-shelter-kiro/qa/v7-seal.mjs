// v7 batch 4: the story final seal in real Chrome with real keys (qa/lib/bot.mjs), bounded, one browser at a time.
//  S1 Grinwick story battle at low accuracy: the seal wins (no accuracy gate); its recitation file is preloaded once and
//     started once per real seal launch (a countered recast replaces the old line); it is still speaking when the
//     finisher opens; Skip stops it at once and nothing speaks late; impact never replays it.
//  S2 Practice: Esc (pause) after the seal launch cancels the recitation; resume never restarts it.
//  F  (release batch) Space inside a real finale: a Practice loss (no typing against Grinwick at 150 WPM), then the
//     Result's "Replay the death" plays the real finale with its native film (no Result replay of a finisher exists).
//     Space pauses the finale timeline (data-elapsed) and the native video for about 1.4 s; Space resumes and both
//     advance; Skip still leaves for the Result. Kept separate from the S recitation Skip and Pause checks above.
import { launch, Checks, shot, sleep, realWait, BASE, audioSnapshot } from './lib/chrome.mjs';
import { playBattle, waitScreen } from './lib/bot.mjs';
import { oldProfile, root, seedProfile } from './lib/v7.mjs';

const c = new Checks('v7-seal', 330000);
const T0 = Date.now();
const opened = [];
try {
  // ------------------------------------------------------------ S: the story seal recitation (Grinwick, low accuracy)
  {
    const h = await launch({ spy: true });
    opened.push(h);
    const p = h.page;
    const net = [];
    h.ctx.on('request', q => { const u = new URL(q.url()); if (u.pathname.startsWith('/v7/audio/seal')) net.push(u.pathname); });
    await seedProfile(p, oldProfile({ trainingDone: true, seenScenes: ['opening', 'story-intro', 'miso-intro'] }, { muted: false, music: 0, effects: 20, voice: 80 }), '?seed=55');
    await p.locator('[data-action=sound]').click();
    await p.locator('[data-action=begin]').click();
    await waitScreen(p, 'map');
    await p.locator('[data-action=chapter-miso]').click();
    await waitScreen(p, 'briefing'); await realWait(450);
    await p.locator('[data-action=begin-battle]').click();
    await waitScreen(p, 'battle');
    const seal = { launches: 0, seen: [], atFinale: null, afterSkip: null, starts: [], countered: false };
    const r = await playBattle(p, {
      wpm: 80, err: 0.12, seed: 77, ult: false, maxMs: 170000, hintReadMs: 450,
      onTick: s => { if (/final seal was countered/.test(s.strip)) seal.countered = true; },
      stopWhen: s => s.screen === 'finale',
    });
    const a0 = await root(p);
    seal.atFinale = a0.seal;
    const snap = await audioSnapshot(p);
    seal.starts = (snap?.starts ?? []).filter(x => x.bus === 'voice' && x.dur > 4.5 && x.dur < 5.5);
    await shot(p, 'v7b4-20-finisher-with-recitation');
    await p.locator('[data-action=finale-skip], [data-action=finale-continue]').first().click();
    await sleep(300);
    seal.afterSkip = (await root(p)).seal;
    await realWait(2000);
    const snap2 = await audioSnapshot(p);
    const late = (snap2?.starts ?? []).filter(x => x.bus === 'voice' && x.dur > 4.5 && x.dur < 5.5).length;
    const acc = await p.evaluate(() => document.body.innerText.match(/Accuracy[^0-9]*(\d+)/)?.[1]);
    c.ok('S: the story seal wins at low accuracy (no gate)', r.ended === 'stopWhen' && Number(acc) < 100, `ended=${r.ended} accuracy=${acc}`);
    c.ok('S: the recitation file is requested once (preloaded at the seal start), decoded and started once per real launch', net.filter(x => x === '/v7/audio/seal-miso.m4a').length === 1 && seal.starts.length >= 1 && (seal.countered ? seal.starts.length >= 2 && seal.starts.slice(0, -1).every(x => x.stopped) : seal.starts.length === 1), JSON.stringify({ net, starts: seal.starts, countered: seal.countered }));
    c.ok('S: the recitation carries into the finisher; Skip stops it at once and nothing speaks late; impact did not replay it', seal.atFinale === 'seal-miso' && seal.afterSkip === '' && late === seal.starts.length, JSON.stringify({ ...seal, late }));
    c.ok('S: no page errors', h.errors.length === 0, h.errors.join(' | '));
    await h.close();
  }
  {
    // Pause after a launch cancels the recitation (decoded or pending) with no late speech.
    const h = await launch({ spy: true });
    opened.push(h);
    const p = h.page;
    await seedProfile(p, oldProfile({ trainingDone: true, seenScenes: ['opening', 'story-intro'] }, { muted: false, music: 0, effects: 0, voice: 80 }), '?seed=56');
    await p.locator('[data-action=sound]').click();
    await p.locator('[data-action=practice]').click();
    await waitScreen(p, 'practice');
    await p.locator('[data-rival=miso]').click(); await p.locator('[data-preset="32"]').click();
    await p.locator('[data-action=start-practice]').click();
    await waitScreen(p, 'battle');
    let seen = null;
    await playBattle(p, { wpm: 90, err: 0, seed: 4, ult: false, maxMs: 130000, stopWhen: s => s.screen !== 'battle', hook: async () => {
      const v = (await root(p)).seal;
      if (v && !seen) {
        seen = v;
        await p.keyboard.press('Escape'); await sleep(250);
        const during = (await root(p)).seal;
        await realWait(1500);
        await p.locator('[data-action=resume]').click(); await sleep(300);
        await realWait(1500);
        seen = { at: v, during, afterResume: (await root(p)).seal };
        return true;
      }
      return false;
    } });
    c.ok('S: Esc (pause) after the seal launch cancels the recitation; resume never restarts it (no late speech)', seen && seen.at === 'seal-miso' && seen.during === '' && seen.afterResume === '', JSON.stringify(seen));
    await h.close();
  }
  {
    const h = await launch();
    opened.push(h);
    const p = h.page;
    await seedProfile(p, oldProfile({ trainingDone: true, seenScenes: ['opening', 'story-intro'] }), '?seed=57');
    await p.locator('[data-action=practice]').click();
    await waitScreen(p, 'practice');
    await p.locator('[data-rival=miso]').click(); await p.locator('[data-preset="150"]').click();
    await p.locator('[data-action=start-practice]').click();
    await waitScreen(p, 'battle');
    // No typing at all: the rival's real spells take the Spirit. Hints are read and closed by the bot as usual.
    const lose = await playBattle(p, { wpm: 60, err: 0, seed: 8, ult: false, maxMs: 120000, hintReadMs: 450, stopWhen: s => s.screen !== 'battle', hook: async () => { await sleep(100); return true; } });
    await waitScreen(p, 'result', 10000);
    const outcome = await p.locator('[data-screen-name=result]').getAttribute('data-outcome');
    c.ok('F: a Practice battle with no typing is really lost and goes straight to the Result (no finale)', outcome === 'lost', `ended=${lose.ended} outcome=${outcome}`);
    await p.locator('[data-action=replay-death]').click();
    await p.waitForSelector('section[data-screen-name="finale"]');
    const fin = () => p.evaluate(() => { const f = document.querySelector('section[data-screen-name="finale"]'); if (!f) return null; const v = f.querySelector('video');
      return { kind: f.getAttribute('data-finale-kind'), paused: f.getAttribute('data-paused'), elapsed: Number(f.getAttribute('data-elapsed')), ended: f.getAttribute('data-ended'), focus: document.activeElement?.getAttribute('data-action') ?? document.activeElement?.tagName,
        video: v ? { src: new URL(v.currentSrc || v.src, location.href).pathname, t: v.currentTime, paused: v.paused, err: v.error?.code ?? null } : null }; });
    let f0 = null;
    for (let i = 0; i < 80; i++) { f0 = await fin(); if (f0?.video && f0.video.t > 0.6 && !f0.video.paused) break; await realWait(50); }
    await p.keyboard.press(' ');
    await realWait(250);
    const f1 = await fin();
    await realWait(1400);
    const f2 = await fin();
    await shot(p, 'v7rel-finale-paused');
    c.ok('F: Space pauses the real finale: timeline (data-elapsed) and native video hold still for 1.4 s', f0?.video?.src === '/v7/video/defeat-neutral.mp4' && f0.video.err === null && f1?.paused === 'true' && f2?.paused === 'true' && f2.elapsed === f1.elapsed && f1.video.paused && f2.video.paused && Math.abs(f2.video.t - f1.video.t) < 0.05 && f2.ended === 'false', JSON.stringify({ f0, f1, f2 }));
    await p.keyboard.press(' ');
    await realWait(800);
    const f3 = await fin();
    c.ok('F: Space again resumes: timeline and native video both advance from where they stopped', f3?.paused === 'false' && f3.elapsed > f2.elapsed && !f3.video.paused && f3.video.t > f2.video.t + 0.3 && f3.ended === 'false', JSON.stringify({ f2, f3 }));
    await p.locator('[data-action=finale-skip], [data-action=finale-continue]').first().click();
    await waitScreen(p, 'result', 5000).catch(() => undefined);
    const after = await p.evaluate(() => ({ screen: document.querySelector('[data-screen]')?.getAttribute('data-screen'), finale: Boolean(document.querySelector('section[data-screen-name="finale"]')) }));
    c.ok('F: Skip still works after the pause: the finale closes and the Result is back', after.screen === 'result' && !after.finale, JSON.stringify(after));
    c.ok('F: no page errors', h.errors.length === 0, h.errors.join(' | '));
    await h.close();
  }
} catch (e) {
  c.ok('script ran without an exception', false, String(e?.stack ?? e).slice(0, 500));
} finally {
  for (const h of opened) await h.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
