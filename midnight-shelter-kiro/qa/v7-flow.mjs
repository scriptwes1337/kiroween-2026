// v7 batch 4: the current Play game journey in real Chrome with real keys and clicks.
// A fresh first use (title -> 3-passage narrated opening -> story intro -> tutorial -> map -> enemy intro -> briefing -> battle),
// fixed identity (no customization anywhere) and the migration of an old stored identity, the Ember story films
// (including the corrected defeat), film end holds, phone cinematic layout, and the first Devil story loss.
import { launch, Checks, shot, sleep, realWait, BASE, scrollReport, until } from './lib/chrome.mjs';
import { waitScreen, readState } from './lib/bot.mjs';
import { enterThroughCinematic, screenOf } from './lib/journey.mjs';
import { HERO, customizationControls, netLog, oldProfile, root, seedProfile, stored, videoOf, videoUntil } from './lib/v7.mjs';

const c = new Checks('v7-flow', 300000);
const T0 = Date.now();
const opened = [];
const SCRIPT = [
  'Seven nights... no dawn. In Kiro Town, mercy became a bargain. A father, a performer, a keeper of names... each signed to save another. The Devil kept every promise... and every soul.',
  'Elias... the jester. Tomas... the bearer of the last bell. Mara... the keeper of forbidden names. They were our neighbours. Now their grief guards the First Contract.',
  'Wayfarer... you were called to break what steel cannot. Name the lost. Unmake their chains. Climb the tower... and deny the Devil his final signature. Bring dawn home.',
];
const SCENES = ['story-intro', 'miso-intro', 'miso-release', 'rattle-intro', 'rattle-release', 'moth-intro', 'moth-release', 'devil-intro', 'victory', 'defeat'];
const passage = p => p.evaluate(() => { const s = document.querySelector('[data-screen-name=opening]'); return s ? { id: s.getAttribute('data-passage'), paused: s.getAttribute('data-paused'), ended: s.getAttribute('data-film-ended'), narration: s.getAttribute('data-narration'), text: s.querySelector('[data-opening-text]')?.textContent ?? '', hint: Boolean(s.querySelector('[data-sound-hint]')), storyboard: Boolean(s.querySelector('[data-opening-media=storyboard], [data-shot], [data-rollcall]')) } : null; });
const headClear = p => p.evaluate(() => { const h = document.querySelector('[data-region=scene-head]')?.getBoundingClientRect(); const f = document.querySelector('[data-region=frame]')?.getBoundingClientRect(); return h && f ? { headBottom: Math.round(h.bottom), frameTop: Math.round(f.top), clear: h.bottom <= f.top + 0.5 } : null; });

try {
  // ------------------------------------------------------------ A: fresh first use
  {
    const h = await launch({ spy: true });
    opened.push(h);
    const p = h.page;
    const net = netLog(h.ctx);
    await p.goto(`${BASE}/?seed=100`);
    await p.waitForSelector('[data-action=begin]');
    const menu = await p.evaluate(() => [...document.querySelectorAll('[data-screen=title] button')].map(b => b.textContent?.trim() ?? ''));
    c.ok('A: the title menu offers Play game, Practice and Private duel', /Play game/i.test(menu.join('|')) && /Practice/.test(menu.join('|')) && /duel/i.test(menu.join('|')), menu.join(' | '));
    c.ok('A: no customization, voice, hurt-face or drawn-mode control on the title', (await customizationControls(p)).length === 0 && !/your wizard|customi[sz]e|choose (a|your) voice/i.test(await p.innerText('body')), (await customizationControls(p)).join(','));
    c.ok('A: Play game has focus', await p.evaluate(() => document.activeElement?.getAttribute('data-action') === 'begin'));
    await shot(p, 'v7b4-01-title');
    // Held Enter: begins once and stops on the first opening passage (repeats and the guard skip nothing).
    await p.keyboard.down('Enter');
    for (let i = 0; i < 6; i++) { await sleep(60); await p.keyboard.down('Enter'); }
    await p.keyboard.up('Enter');
    await sleep(200);
    let o = await passage(p);
    c.ok('A: held Enter reaches the opening and stops on passage 1', (await screenOf(p)) === 'opening' && o?.id === 'opening-1', JSON.stringify(o));
    c.ok('A: the old storyboard is gone (no shot cards, roll-call cards or storyboard label)', o && !o.storyboard);
    c.ok('A: passage 1 shows the full narration script as text, and says Sound is needed for narration', o?.text === SCRIPT[0] && o.hint, o?.text);
    const v1 = await videoUntil(p, v => v.t > 0.5, 6000);
    c.ok('A: the opening film plays (not looping), whole frame (contain)', v1?.src === '/v7/video/opening-1.mp4' && v1.t > 0.5 && !v1.loop && v1.fit === 'contain' && v1.err === null, JSON.stringify(v1));
    c.ok('A: with Sound off nothing is requested for narration', !net.some(x => x.startsWith('/v7/audio/')), net.filter(x => x.startsWith('/v7/audio')).join(','));
    await shot(p, 'v7b4-02-opening-passage1');
    // Enable Sound during the passage: its narration starts once.
    await p.locator('[data-action=sound]').click();
    const started = await until(p, () => document.querySelector('[data-screen]')?.getAttribute('data-voice') === 'v7:opening-1', null, 6000);
    c.ok('A: switching Sound on during passage 1 starts its Warden narration (v7:opening-1)', started, JSON.stringify(await root(p)));
    c.ok('A: the narration file is requested once', net.filter(x => x === '/v7/audio/opening-1.m4a').length === 1, net.filter(x => x.startsWith('/v7/audio')).join(','));
    // Space pauses film and narration.
    // The Sound button keeps focus after the click (Space would press it again, like any button); a click on the film
    // moves focus off it, as a player would, before the keyboard checks.
    await p.locator('[data-screen-name=opening] [data-region=frame]').click();
    await p.keyboard.press(' ');
    await sleep(300);
    o = await passage(p);
    const vp = await videoOf(p);
    c.ok('A: Space pauses the film and stops the narration (no late speech), the words stay', o?.paused === 'true' && vp?.paused === true && (await root(p)).voice === '' && o.text === SCRIPT[0], JSON.stringify({ o, vp, voice: (await root(p)).voice }));
    await realWait(1200);
    c.ok('A: nothing speaks while paused', (await root(p)).voice === '');
    await p.keyboard.press(' ');
    await sleep(300);
    // The film plays once and holds its last frame.
    const vEnd = await videoUntil(p, v => v.ended, 20000);
    await realWait(1500);
    const vHold = await videoOf(p);
    o = await passage(p);
    c.ok('A: the film reaches its end and holds the last frame (no restart, no auto-advance)', vEnd?.ended && vHold?.ended && vHold.t >= vHold.d - 0.1 && o?.id === 'opening-1' && o.ended === 'true', JSON.stringify({ vEnd, vHold, o }));
    // Next, Back, Next: one passage each; held Enter never skips an unread passage.
    await realWait(450); await p.keyboard.press('Enter'); await sleep(300);
    c.ok('A: Enter goes to passage 2 and its full text', (await passage(p))?.text === SCRIPT[1]);
    await p.keyboard.down('Enter'); for (let i = 0; i < 5; i++) { await sleep(50); await p.keyboard.down('Enter'); } await p.keyboard.up('Enter'); await sleep(200);
    c.ok('A: a held Enter inside the guard does not skip passage 2', (await passage(p))?.id === 'opening-2', (await passage(p))?.id);
    await p.locator('[data-action=opening-back]').click(); await sleep(300);
    c.ok('A: Back returns to passage 1', (await passage(p))?.id === 'opening-1');
    await p.locator('[data-action=opening-next]').click(); await sleep(250);
    await p.locator('[data-action=opening-next]').click(); await sleep(400);
    o = await passage(p);
    c.ok('A: passage 3 is the hero passage with its full script', o?.id === 'opening-3' && o.text === SCRIPT[2], o?.text);
    await videoUntil(p, v => v.t > 6, 9000);
    await shot(p, 'v7b4-03-opening-hero');
    await p.locator('[data-action=opening-next]').click();
    await waitScreen(p, 'cinematic');
    const sc = await p.locator('[data-scene]').getAttribute('data-scene');
    const sv = await videoUntil(p, v => v.t > 0.3, 6000);
    c.ok('A: Begin leads to the story intro, which plays the Ember story film', sc === 'story-intro' && sv?.src === '/v7/story/ember-story-intro.mp4' && sv.t > 0.3 && sv.err === null, JSON.stringify({ sc, sv }));
    c.ok('A: the scene title and note sit above the film (no overlap)', (await headClear(p))?.clear, JSON.stringify(await headClear(p)));
    await enterThroughCinematic(p);
    await waitScreen(p, 'training');
    const st = await readState(p);
    c.ok('A: the story intro leads to tutorial lesson 1 (cast), playable at once with the action-first instruction', st.lesson === 'cast' && (await p.locator('[data-lesson-phase=practice]').count()) === 1 && (await p.locator('[data-action=lesson-start]').count()) === 0 && /Click a spell card or press 1, 2, or 3\./.test(await p.locator('[data-lesson-action]').innerText()));
    await p.locator('[data-action=skip-training]').click();
    await waitScreen(p, 'map');
    const node = await p.evaluate(() => [...document.querySelectorAll('[data-chapter]')].map(n => `${n.getAttribute('data-chapter')}:${n.getAttribute('data-state')}`));
    c.ok('A: skipping the tutorial lands on the map with only the first level open', node[0] === 'miso:open' && node.slice(1).every(n => n.endsWith(':locked')), node.join(','));
    await sleep(600);
    await shot(p, 'v7b4-04-map-first-level');
    await p.locator('[data-action=chapter-miso]').click();
    await waitScreen(p, 'cinematic');
    const iv = await videoUntil(p, v => v.t > 0.3, 6000);
    c.ok('A: the map node plays the enemy intro (Ember film), then the briefing', (await p.locator('[data-scene]').getAttribute('data-scene')) === 'miso-intro' && iv?.src === '/v7/story/ember-miso-intro.mp4', JSON.stringify(iv));
    await enterThroughCinematic(p);
    await waitScreen(p, 'briefing');
    await sleep(450);
    await p.locator('[data-action=begin-battle]').click();
    await waitScreen(p, 'battle');
    await sleep(800);
    const arena = await p.evaluate(() => getComputedStyle(document.querySelector('[data-region=stage]')).backgroundImage);
    c.ok('A: the battle stands in the empty Grinwick arena (not the old intro still with an enemy baked in)', /\/v7\/arenas\/clown\.webp/.test(arena) && !/-intro\.webp/.test(arena), arena.slice(0, 160));
    const names = await p.evaluate(() => [...document.querySelectorAll('[data-region=hud] [class*=name]')].map(e => e.textContent ?? ''));
    c.ok('A: the HUD names the fixed hero', names.some(n => n.startsWith(HERO.name)), names.join(' | '));
    await shot(p, 'v7b4-05-battle-empty-arena');
    const prof = await stored(p);
    c.ok('A: the saved profile holds the fixed hero only and nothing typed', prof?.wizard?.name === HERO.name && prof.wizard.portrait === 'ember' && prof.wizard.avatarMode === 'painted' && prof.wizard.voice === 'ember' && prof.wizard.bio === '' && prof.wizard.pronouns === '', JSON.stringify(prof?.wizard));
    c.ok('A: no external requests and no page errors', h.external.length === 0 && h.errors.length === 0, [...h.external, ...h.errors].join(' | '));
    await h.close();
  }

  // ------------------------------------------------------------ B: migration of an old stored identity
  {
    const h = await launch();
    opened.push(h);
    const p = h.page;
    await seedProfile(p, oldProfile({ completed: ['miso'], trainingDone: true, seenScenes: ['opening', 'story-intro', 'miso-intro', 'miso-release'] }));
    await p.waitForSelector('[data-screen=title]');
    await sleep(300);
    const prof = await stored(p);
    const raw = await p.evaluate(k => localStorage.getItem(k), 'midnightShelterKiro.profile.v1');
    c.ok('B: an old custom identity is discarded on load (fixed hero saved), never shown', prof?.wizard?.name === HERO.name && prof.wizard.avatarMode === 'painted' && prof.wizard.portrait === 'ember' && prof.wizard.voice === 'ember' && !/Zed Custom|BIO-SECRET|zed\/zir/.test(raw ?? '') && !/Zed Custom/.test(await p.innerText('body')), JSON.stringify(prof?.wizard));
    c.ok('B: progress and settings are kept', JSON.stringify(prof?.progress?.completed) === '["miso"]' && prof.progress.trainingDone === true && prof.settings.master === 61 && prof.settings.reducedMotion === 'off' && prof.settings.typoAssist === true, JSON.stringify({ progress: prof?.progress, settings: prof?.settings }));
    // No customization control on any reachable screen.
    const seen = [];
    for (const [action, screen] of [['practice', 'practice'], ['duel', 'duel'], ['gallery', 'gallery'], ['credits', 'credits']]) {
      await p.goto(BASE); await p.waitForSelector('[data-action=begin]');
      await p.locator(`[data-action=${action}]`).click();
      await waitScreen(p, screen);
      await sleep(250);
      seen.push(`${screen}:${(await customizationControls(p)).join('+') || 'none'}`);
    }
    await p.goto(BASE); await p.waitForSelector('[data-action=begin]');
    await p.locator('[data-action=settings]').click();
    await sleep(250);
    seen.push(`settings:${(await customizationControls(p)).join('+') || 'none'}:${/voice option|hurt face|drawn|custom wizard/i.test(await p.locator('dialog[open]').innerText()) ? 'text' : 'clean'}`);
    c.ok('B: practice, duel, gallery, credits and settings have no customization, voice, hurt-face or drawn-mode control', seen.every(s => /:none(:clean)?$/.test(s)), seen.join(' | '));
    await h.close();
  }

  // ------------------------------------------------------------ C: every story film is the Ember film; holds; phone layout
  {
    const h = await launch();
    opened.push(h);
    const p = h.page;
    await seedProfile(p, oldProfile({ completed: ['miso', 'rattle', 'moth', 'devil'], trainingDone: true, seenScenes: ['opening', ...SCENES] }, { reducedMotion: 'off' }));
    const bad = [];
    for (const s of SCENES) {
      await p.goto(BASE); await p.waitForSelector('[data-action=gallery]');
      await p.locator('[data-action=gallery]').click();
      await waitScreen(p, 'gallery');
      await p.locator(`[data-action=play-${s}]`).click();
      await waitScreen(p, 'cinematic');
      const v = await videoUntil(p, x => x.t > 0.3, 6000);
      const film = await p.locator('[data-screen-name=cinematic]').getAttribute('data-film');
      if (!(v?.src === `/v7/story/ember-${s}.mp4` && film === 'ember' && v.t > 0.3 && v.err === null && v.fit === 'contain')) bad.push(`${s}:${JSON.stringify(v)}:${film}`);
      if (s === 'defeat') { await realWait(4000); await shot(p, 'v7b4-06-defeat-corrected'); }
      if (s === 'victory') {
        // Line 2 onwards: the Ember victory film keeps playing (the v5 staged painting no longer replaces it).
        await realWait(450); await p.keyboard.press('Enter'); await sleep(300);
        const staged = await p.locator('[data-media=staged]').count();
        if (staged) bad.push('victory: staged painting replaced the film');
      }
    }
    c.ok('C: all ten story scenes play the fixed hero\'s Ember film whole (contain), incl. the corrected defeat; victory is never replaced by the painting', bad.length === 0, bad.join(' || '));
    // A short film plays once and holds its last frame on the same line.
    await p.goto(BASE); await p.locator('[data-action=gallery]').click(); await waitScreen(p, 'gallery');
    await p.locator('[data-action=play-miso-release]').click(); await waitScreen(p, 'cinematic');
    const end = await videoUntil(p, v => v.ended, 9000);
    await realWait(1500);
    const hold = await videoOf(p);
    c.ok('C: a story film plays once and holds its last frame (no loop, no restart)', end?.ended && hold?.ended && hold.t >= hold.d - 0.1 && (await p.locator('[data-scene]').getAttribute('data-line')) === '0', JSON.stringify({ end, hold }));
    await h.close();
    for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
      const ph = await launch({ viewport: size, touch: size.width < 500, mobile: size.width < 500 });
      opened.push(ph);
      const q = ph.page;
      await seedProfile(q, oldProfile({ completed: ['miso', 'rattle', 'moth', 'devil'], trainingDone: true, seenScenes: ['opening', ...SCENES] }));
      const rep = [];
      for (const s of ['victory', 'defeat', 'story-intro']) {
        await q.goto(BASE); await q.locator('[data-action=gallery]').click(); await waitScreen(q, 'gallery');
        await q.locator(`[data-action=play-${s}]`).click(); await waitScreen(q, 'cinematic');
        await realWait(1200);
        const hc = await headClear(q);
        const sr = await scrollReport(q);
        const ok = hc?.clear && sr.docW <= sr.vw && (size.width < 500 || (sr.docH <= sr.vh && sr.nested.length === 0));
        rep.push(`${s}:${ok ? 'ok' : JSON.stringify({ hc, sr })}`);
        if (size.width < 500 && s === 'victory') { await realWait(1500); await shot(q, 'v7b4-07-phone-ending'); }
      }
      c.ok(`C: ${size.width}x${size.height}: the cinematic title and note never cover the film (faces), ${size.width < 500 ? 'no horizontal overflow' : 'no document or nested scroll'}`, rep.every(r => r.endsWith(':ok')), rep.join(' | '));
      await ph.close();
    }
  }

  // ------------------------------------------------------------ D: the first Devil story loss plays the complete defeat scene
  {
    const h = await launch({ spy: true });
    opened.push(h);
    const p = h.page;
    const net = netLog(h.ctx);
    await seedProfile(p, oldProfile({ completed: ['miso', 'rattle', 'moth'], trainingDone: true, seenScenes: ['opening', 'story-intro', 'miso-intro', 'miso-release', 'rattle-intro', 'rattle-release', 'moth-intro', 'moth-release'] }, { muted: false, music: 0, effects: 30, voice: 80 }), '?seed=7');
    await p.locator('[data-action=sound]').click();
    await p.locator('[data-action=begin]').click();
    await waitScreen(p, 'map');
    await p.locator('[data-action=chapter-devil]').click();
    await waitScreen(p, 'cinematic');
    c.ok('D: the Devil node plays its intro first', (await p.locator('[data-scene]').getAttribute('data-scene')) === 'devil-intro');
    await realWait(450); await p.keyboard.press('Escape');
    await waitScreen(p, 'briefing'); await realWait(450);
    await p.locator('[data-action=begin-battle]').click();
    await waitScreen(p, 'battle');
    // Do nothing: the Devil (120 WPM, real damage) wins. Record every screen on the way.
    const screens = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 150000) {
      const s = await screenOf(p);
      if (screens[screens.length - 1] !== s) screens.push(s);
      if (s !== 'battle') break;
      if (await p.locator('dialog[data-dialog=hint][open]').count()) { await realWait(450); await p.locator('[data-action=hint-ok]').click(); }
      await realWait(500);
    }
    const scene = await p.locator('[data-scene]').getAttribute('data-scene').catch(() => null);
    c.ok('D: the first Devil loss goes straight to the complete defeat scene (no generic death finale before it)', screens.join('>') === 'battle>cinematic' && scene === 'defeat', screens.join('>'));
    const dv = await videoUntil(p, v => v.t > 0.5, 6000);
    c.ok('D: the defeat scene plays the corrected Ember defeat film', dv?.src === '/v7/story/ember-defeat.mp4' && dv.t > 0.5 && !net.includes('/v7/story/ember-defeat-old.mp4'), JSON.stringify(dv));
    await shot(p, 'v7b4-08-devil-first-loss-defeat');
    await realWait(450); await p.keyboard.press('Escape');
    await waitScreen(p, 'result');
    const before = net.filter(x => x.includes('/reactions-v4/')).length;
    await realWait(2500);
    const after = net.filter(x => x.includes('/reactions-v4/')).length;
    c.ok('D: the result follows with Retry, and plays no second death cry or laugh', (await p.locator('[data-action=retry]').count()) === 1 && after === before && (await root(p)).voice === '', `${before}->${after} voice=${(await root(p)).voice}`);
    const prof = await stored(p);
    c.ok('D: the first loss is recorded (a repeat loss is fast)', prof.progress.seenScenes.includes('finale-death-devil') && prof.progress.seenScenes.includes('defeat'), prof.progress.seenScenes.join(','));
    c.ok('D: no page errors', h.errors.length === 0, h.errors.join(' | '));
    await h.close();
  }
  // ------------------------------------------------------------ E: a first non-Devil story loss: the neutral Wayfarer film
  {
    const h = await launch({ spy: true });
    opened.push(h);
    const p = h.page;
    const net = netLog(h.ctx);
    await seedProfile(p, oldProfile({ completed: ['miso', 'rattle'], trainingDone: true, seenScenes: ['opening', 'story-intro', 'miso-intro', 'miso-release', 'rattle-intro', 'rattle-release', 'moth-intro'] }, { muted: false, music: 0, effects: 30, voice: 80 }), '?seed=8');
    await p.locator('[data-action=sound]').click();
    await p.locator('[data-action=begin]').click();
    await waitScreen(p, 'map');
    await p.locator('[data-action=chapter-moth]').click();
    await waitScreen(p, 'briefing'); await realWait(450);
    await p.locator('[data-action=begin-battle]').click();
    await waitScreen(p, 'battle');
    const t0 = Date.now();
    while (Date.now() - t0 < 150000 && (await screenOf(p)) === 'battle') {
      if (await p.locator('dialog[data-dialog=hint][open]').count()) { await realWait(450); await p.locator('[data-action=hint-ok]').click(); }
      if (await p.locator('[data-hold]').count()) { await realWait(450); await p.keyboard.press('Enter'); }
      await realWait(400);
    }
    const f = await p.evaluate(() => { const s = document.querySelector('section[data-screen-name="finale"]'); return s ? { kind: s.getAttribute('data-finale-kind'), overlays: s.querySelectorAll('[data-layer=circle], [data-layer=beam], [data-layer=ashes], [data-layer=soul]').length } : null; });
    const v = await videoUntil(p, x => x.t > 1, 6000);
    const caption = await p.locator('[data-caption]').innerText().catch(() => '');
    await shot(p, 'v7b4-09-first-loss-neutral');
    c.ok('E: a first non-Devil story loss plays the neutral Wayfarer defeat film, nothing drawn over it, a caption of what it shows', f?.kind === 'death' && f.overlays === 0 && v?.src === '/v7/video/defeat-neutral.mp4' && !net.includes('/v4/video/death.mp4') && /Spirit gives out|soul flame|staff goes dark/.test(caption), JSON.stringify({ f, v, caption }));
    const deathReq = () => net.filter(x => /reactions-v4\/player-ember-death/.test(x)).length;
    const d1 = deathReq();
    await realWait(500);
    await p.locator('[data-action=finale-skip], [data-action=finale-continue]').first().click();
    await waitScreen(p, 'result');
    await realWait(2500);
    c.ok('E: the death cry is fetched for the finale only; the result after it requests no second death cry', d1 >= 1 && deathReq() === d1 && (await p.locator('[data-action=retry]').count()) === 1, `${d1} -> ${deathReq()}`);
    await h.close();
  }
} catch (e) {
  c.ok('script ran without an exception', false, String(e?.stack ?? e).slice(0, 400));
} finally {
  for (const h of opened) await h.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
