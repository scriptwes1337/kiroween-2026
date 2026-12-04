// V4 cinematics QA: finisher only after a real winning seal, death only after a real loss, skip/pause/reduced motion,
// the Soulfire cut-in held for its full 3.0 s (and held longer while paused), and the live (dynamic) avatar in the
// finale. Real Chrome, real keys and clicks, the documented ?seed= aid only; no state injection.
// Not yet run (written in the v4 implementation turns; the root operator runs QA serially). PvP endings need two
// browser contexts and a duel server: they are NOT covered here (see qa/duel.mjs, root-owned).
import { launch, Checks, shot, sleep, BASE } from './lib/chrome.mjs';
import { enterThroughCinematic, screenOf, passOpening, openFirstNode } from './lib/journey.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { BALANCE } from '../src/shared/engine/balance.ts';

const LIMIT_MS = Number(process.env.QA_MAX_MS ?? process.env.MS_QA_TIMEOUT_MS ?? 240000);
const c = new Checks('v4-cinematics', LIMIT_MS + 15000);
const T0 = Date.now();
const finaleAttr = (p, a) => p.evaluate(n => document.querySelector('[data-screen-name=finale]')?.getAttribute(n) ?? null, a);
// Native <video> state inside a scope (read only). Playback is proven only by the element itself: no error, readyState >= 2,
// not paused, and currentTime advancing over real wall time. A poster or "delivered" in the manifest is not playback.
const vstate = (p, scope) => p.evaluate(sel => {
  const v = document.querySelector(`${sel} video`);
  return v ? { src: new URL(v.currentSrc || v.src, location.href).pathname, paused: v.paused, readyState: v.readyState, t: v.currentTime, dur: v.duration, w: v.videoWidth, h: v.videoHeight, error: v.error ? v.error.code : null } : null;
}, scope);
async function provesPlayback(p, scope, url) {
  const a = await vstate(p, scope);
  await new Promise(r => setTimeout(r, 500)); // real wall time (this script never installs the page clock)
  const b = await vstate(p, scope);
  const ok = Boolean(a && b) && a.src === url && b.error === null && b.readyState >= 2 && !b.paused && b.t - a.t >= 0.3;
  return { ok, a, b };
}
let h = null;
let timedOut = false;
const hard = setTimeout(() => { timedOut = true; h?.close().catch(() => undefined); }, LIMIT_MS);

async function toChapterOne(p, { custom = false } = {}) {
  await p.goto(`${BASE}/?seed=100`);
  await p.locator('[data-action=begin]').click();
  await waitScreen(p, 'wizard');
  if (custom) await p.locator('[data-mode=custom]').click();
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
}

try {
  h = await launch();
  const p = h.page;

  // ---------------------------------------------------------------- A: real win -> seal hold -> finisher -> result
  await toChapterOne(p, { custom: true });
  let lastStrip = '';
  let countered = 0;
  let failedOutsideBattle = 0;
  // v5: there is no accuracy gate any more. A LOW-accuracy seal, reached with real keys: when the final seal first opens,
  // the bot presses real wrong keys (each costs typo damage) until the visible accuracy is below 85 %, clears them with
  // Backspace, then types the seal exactly. That seal must win on its first arrival ("Cast it again" never appears) and
  // the finisher opens only after the arrival line (never on a forecast).
  let sabotage = 'pending';
  let accAtSeal = null;
  const accNow = () => p.evaluate(() => Number(/Accuracy ([\d.]+)%/.exec(document.querySelector('[data-stats]')?.textContent ?? '')?.[1] ?? NaN));
  const r = await playBattle(p, {
    wpm: 110, err: 0.02, seed: 40, maxMs: 150000, hintReadMs: 300,
    hook: async (s, { press }) => {
      if (sabotage === 'done' || s.stage !== 'final' || !s.inc || s.curse) return false;
      if (sabotage === 'pending') {
        if ((s.inc.wrong ?? '').length >= 7) { for (let i = 0; i < 7; i++) await press('Backspace'); return true; }
        const a = await accNow();
        if (!(a < 85)) { await press('#'); await sleep(40); return true; }
        sabotage = 'clearing';
      }
      if ((s.inc.wrong ?? '').length > 0) { await press('Backspace'); await sleep(30); return true; }
      sabotage = 'done';
      accAtSeal = await accNow();
      return false;
    },
    onTick: s => {
      if (/final seal was countered|Cast it again/.test(s.strip)) { countered++; if (s.screen !== 'battle' || s.finale) failedOutsideBattle++; }
      if (s.screen === 'battle') lastStrip = s.strip;
    },
    stopWhen: s => s.screen !== 'battle',
  });
  const strikeSeen = await p.locator('[data-seal-strike]').count().catch(() => 0);
  await waitScreen(p, 'finale', 5000).catch(() => undefined);
  c.ok('A: after the real winning seal the finisher opens (story)', (await screenOf(p)) === 'finale' && (await finaleAttr(p, 'data-finale-kind')) === 'finisher', `${await screenOf(p)} after ${r.keys} keys`);
  c.ok('A: the finale says the outcome is a win', (await finaleAttr(p, 'data-outcome')) === 'won');
  // The battle's last visible event before the finisher must be the engine's real win (the seal arrived and held).
  c.ok('A: the finisher followed the real winning seal arrival, not a forecast', /final seal arrives|contract breaks/i.test(lastStrip), `last battle line: "${lastStrip}"`);
  c.ok('A: a low-accuracy seal (below 85 %, reached by real wrong keys, then typed exactly) wins on its first arrival: no "Cast it again", finisher after the arrival', sabotage === 'done' && accAtSeal !== null && accAtSeal < 85 && countered === 0 && failedOutsideBattle === 0 && (await finaleAttr(p, 'data-finale-kind')) === 'finisher', `accuracy when the seal was typed: ${accAtSeal}; seal failures seen: ${countered}; sabotage ${sabotage}`);
  void strikeSeen;
  const status = await finaleAttr(p, 'data-media-status');
  // Actual playback of the clown finisher in the real flow (a fallback poster is a different case and does not count).
  const playA = await provesPlayback(p, '[data-screen-name=finale]', '/v4/video/clown.mp4');
  c.ok('A: in the real flow the clown finisher video actually plays (no error, readyState >= 2, not paused, currentTime +0.3 s over 0.5 s wall)', status === 'delivered' && (await finaleAttr(p, 'data-media')) === 'video' && playA.ok, JSON.stringify({ status, ...playA }));
  c.ok('A: a custom (drawn) wizard gets no baked film: no seal-break prefix, the identity-neutral clip, and its avatar only in the separate framed dock portrait (nothing composited into the film)',
    (await finaleAttr(p, 'data-segment')) === 'main' && (await finaleAttr(p, 'data-avatar-mode')) === 'custom' && (await p.locator('[data-layer=wizard-frame] [data-avatar=custom]').count()) === 1 && (await p.locator('[data-region=frame] [data-avatar]').count()) === 0);
  await shot(p, 'v4-finisher-1-start');
  await sleep(2600);
  c.ok('A: during the beam the wizard casts', (await finaleAttr(p, 'data-beat')) !== 'beam' || (await p.locator('[data-layer=wizard-frame] [data-pose=cast]').count()) === 1, String(await finaleAttr(p, 'data-beat')));
  await shot(p, 'v4-finisher-2-beam');
  // Space pauses the timeline (and the clip, when there is one).
  await p.keyboard.press(' ');
  const e1 = await finaleAttr(p, 'data-elapsed'); await sleep(1000); const e2 = await finaleAttr(p, 'data-elapsed');
  c.ok('A: Space pauses the finale timeline', (await finaleAttr(p, 'data-paused')) === 'true' && e1 === e2, `${e1} -> ${e2}`);
  await p.keyboard.press(' ');
  // Held Enter: one skip only; the result must not be skipped too.
  await p.keyboard.down('Enter'); for (let i = 0; i < 6; i++) { await sleep(60); await p.keyboard.down('Enter'); } await p.keyboard.up('Enter');
  await sleep(200);
  c.ok('A: Enter skips to the won result, and a held Enter does not go further', (await screenOf(p)) === 'result' && (await p.locator('[data-outcome=won]').count()) === 1, await screenOf(p));
  await shot(p, 'v4-finisher-3-result');

  // ---------------------------------------------------------------- B: real loss -> death finale -> result -> Retry -> briefing
  await sleep(450);
  await p.locator('[data-action=result-continue]').click();
  await enterThroughCinematic(p).catch(() => undefined);
  await waitScreen(p, 'map');
  await p.locator('[data-action=chapter-rattle]').click();
  await enterThroughCinematic(p).catch(() => undefined);
  await waitScreen(p, 'briefing');
  await sleep(450);
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
  for (let i = 0; i < 400 && (await screenOf(p)) === 'battle'; i++) {
    const s = await readState(p);
    if (s.dialog === 'hint') { await sleep(420); await p.locator('[data-action=hint-ok]').click(); continue; }
    if (s.stage === 'choose') await p.keyboard.press('1');
    else if (s.inc?.wrong?.length >= 7) for (let k = 0; k < 7; k++) await p.keyboard.press('Backspace');
    else await p.keyboard.press('#');
    await sleep(15);
  }
  await waitScreen(p, 'finale', 5000).catch(() => undefined);
  c.ok('B: the first real story loss of the chapter opens the death finale', (await finaleAttr(p, 'data-finale-kind')) === 'death' && (await finaleAttr(p, 'data-outcome')) === 'lost');
  c.ok('B: the defeated wizard is shown in the death finale in its own frame (not composited into the film)', (await p.locator('[data-layer=wizard-frame] [data-avatar]').count()) === 1 && (await p.locator('[data-region=frame] [data-avatar]').count()) === 0);
  const playB = await provesPlayback(p, '[data-screen-name=finale]', '/v4/video/death.mp4');
  c.ok('B: in the real flow the death video actually plays (no error, readyState >= 2, not paused, currentTime advancing)', (await finaleAttr(p, 'data-media')) === 'video' && playB.ok, JSON.stringify(playB));
  await shot(p, 'v4-death-1');
  await sleep(450);
  await p.locator('[data-action=finale-skip], [data-action=finale-continue]').first().click();
  await waitScreen(p, 'result');
  c.ok('B: skip goes to the lost result, with Retry focused', (await p.locator('[data-outcome=lost]').count()) === 1 && await p.evaluate(() => document.activeElement?.getAttribute('data-action') === 'retry'));
  await p.locator('[data-action=retry]').click();
  await waitScreen(p, 'briefing');
  c.ok('B: Retry goes straight to the briefing (no cinematic, no second death finale)', (await screenOf(p)) === 'briefing');
  // Second loss of the same chapter: fast result with an optional "Replay the death".
  await sleep(450);
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
  for (let i = 0; i < 400 && (await screenOf(p)) === 'battle'; i++) {
    const s = await readState(p);
    if (s.dialog === 'hint') { await sleep(420); await p.locator('[data-action=hint-ok]').click(); continue; }
    if (s.stage === 'choose') await p.keyboard.press('1');
    else if (s.inc?.wrong?.length >= 7) for (let k = 0; k < 7; k++) await p.keyboard.press('Backspace');
    else await p.keyboard.press('#');
    await sleep(15);
  }
  await waitScreen(p, 'result', 5000).catch(() => undefined);
  c.ok('B: a repeated loss goes straight to the result (no automatic death)', (await screenOf(p)) === 'result' && (await p.locator('[data-outcome=lost]').count()) === 1, await screenOf(p));
  await p.locator('[data-action=replay-death]').click();
  await waitScreen(p, 'finale');
  c.ok('B: Replay the death opens it on request', (await finaleAttr(p, 'data-finale-kind')) === 'death');
  await sleep(450);
  await p.keyboard.press('Escape');
  await waitScreen(p, 'result');
  c.ok('B: Esc returns to the same lost result', (await p.locator('[data-outcome=lost]').count()) === 1);
  c.ok('A+B: no page errors, no external requests', h.errors.length === 0 && h.external.length === 0, [...h.errors, ...h.external].join(' | '));
  await h.close();

  // ---------------------------------------------------------------- C: Soulfire cut-in lasts 3.0 s and pauses with the engine
  h = await launch();
  const q = h.page;
  await q.goto(`${BASE}/?seed=100`);
  await q.locator('[data-action=begin]').click();
  await passOpening(q);
  await enterThroughCinematic(q);
  await waitScreen(q, 'training');
  for (let i = 0; i < 5; i++) { await q.locator('[data-action=skip-step]').click(); await sleep(150); }
  c.ok('C: the Training Hall Soulfire lesson is reached', (await readState(q)).lesson === 'ultimate');
  await sleep(300);
  await q.keyboard.press('Shift+Enter');
  await q.waitForSelector('[data-region=cutin]', { timeout: 3000 });
  const t0 = Date.now();
  c.ok('C: the delivered 3.0 s ultimate clip is used (or an honest still if Chrome refuses it)', ['video', 'still'].includes(await q.locator('[data-region=cutin]').getAttribute('data-media')) && ['delivered', 'failed'].includes(await q.locator('[data-region=cutin]').getAttribute('data-media-status')));
  // Default profile = painted Ember: the cut-in plays Ember's own 3 s ultimate film, with no drawn figure added.
  const playC = await provesPlayback(q, '[data-region=cutin]', '/v5/video/ember-ultimate.mp4');
  c.ok('C: the painted Ember wizard\'s own ultimate film actually plays in the cut-in (no error, readyState >= 2, not paused, currentTime advancing)', playC.ok && (await q.locator('[data-region=cutin]').getAttribute('data-cutin-film')) === 'wizard-ember-ultimate', JSON.stringify(playC));
  c.ok('C: with the baked preset film there is no extra drawn figure in the cut-in', (await q.locator('[data-region=cutin] [data-cutin-frame]').count()) === 0);
  await sleep(300);
  await q.keyboard.press('Escape');
  await q.waitForSelector('dialog[data-dialog=pause][open]', { timeout: 2000 });
  await sleep(150);
  const l1 = await q.locator('[data-region=cutin]').getAttribute('data-cutin-left'); const v1 = await vstate(q, '[data-region=cutin]');
  await sleep(1500);
  const l2 = await q.locator('[data-region=cutin]').getAttribute('data-cutin-left'); const v2 = await vstate(q, '[data-region=cutin]');
  c.ok('C: pausing during the cut-in holds its clock (engine and clip together)', l1 === l2 && (await q.locator('[data-region=cutin]').getAttribute('data-paused')) === 'true', `${l1} -> ${l2}`);
  c.ok('C: while paused the native video is paused and its currentTime does not move', Boolean(v1 && v2) && v2.paused && Math.abs(v2.t - v1.t) < 0.05, JSON.stringify({ v1, v2 }));
  const want = BALANCE.ultimate.cutinSeconds - Number(l2);
  c.ok('C: the clip time matches the engine cut-in elapsed time (3.0 - data-cutin-left, within 0.25 s)', Boolean(v2) && Math.abs(v2.t - want) <= 0.25, `video ${v2?.t?.toFixed(2)} s, engine elapsed ${want.toFixed(2)} s`);
  await shot(q, 'v4-ultimate-paused');
  await q.locator('[data-action=resume]').click();
  await q.waitForSelector('[data-region=cutin]', { state: 'detached', timeout: 6000 });
  const wall = (Date.now() - t0) / 1000;
  c.ok('C: the cut-in lasted at least 3.0 s of play plus the pause', wall >= 3.0 + 1.4, `${wall.toFixed(2)} s wall`);
  c.ok('C: no page errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();

  // ---------------------------------------------------------------- D: reduced motion: still image and the same captions stepped by hand
  h = await launch({ reducedMotion: 'reduce' });
  const m = h.page;
  await toChapterOne(m);
  await playBattle(m, { wpm: 110, err: 0.01, seed: 41, maxMs: 120000, hintReadMs: 300, stopWhen: s => s.screen !== 'battle' });
  await waitScreen(m, 'finale', 5000).catch(() => undefined);
  c.ok('D: reduced motion shows a still and no video', (await finaleAttr(m, 'data-media')) === 'still' && (await m.locator('[data-screen-name=finale] video').count()) === 0);
  const firstStill = await m.evaluate(() => { const i = document.querySelector('[data-screen-name=finale] img[data-media=still]'); return i ? new URL(i.currentSrc || i.src).pathname : null; });
  c.ok('D: the painted Ember wizard\'s finisher opens on its own seal-break poster (segment seal-film) with the seal caption', (await finaleAttr(m, 'data-segment')) === 'seal-film' && firstStill === '/v5/video/ember-seal.webp' && /final seal/i.test((await m.locator('[data-caption]').textContent()) ?? ''), String(firstStill));
  const captions = [];
  for (let i = 0; i < 10; i++) {
    captions.push(await m.locator('[data-caption]').textContent());
    if ((await finaleAttr(m, 'data-ended')) === 'true') break;
    await sleep(450);
    await m.keyboard.press('Enter');
    await sleep(80);
  }
  c.ok('D: every caption can be stepped with Enter and the title appears', new Set(captions).size >= 5 && (await m.locator('[data-finale-title]').count()) === 1, captions.join(' | '));
  await shot(m, 'v4-finisher-reduced');
  c.ok('D: no page errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();

  // ---------------------------------------------------------------- G: painted preset: seal-break film after the REAL winning arrival, then the boss finisher
  h = await launch();
  const g = h.page;
  await toChapterOne(g); // the default profile: painted Ember
  let gStrip = '';
  await playBattle(g, { wpm: 110, err: 0.01, seed: 42, maxMs: 120000, hintReadMs: 300, onTick: s => { if (s.screen === 'battle') gStrip = s.strip; }, stopWhen: s => s.screen !== 'battle' });
  await waitScreen(g, 'finale', 5000).catch(() => undefined);
  const gSeg = await finaleAttr(g, 'data-segment');
  const playSeal = await provesPlayback(g, '[data-screen-name=finale]', '/v5/video/ember-seal.mp4');
  c.ok('G: after the real winning seal arrival the finisher opens with Ember\'s own seal-break film, actually playing', /final seal arrives|contract breaks/i.test(gStrip) && gSeg === 'seal-film' && playSeal.ok, JSON.stringify({ last: gStrip, gSeg, ...playSeal }));
  c.ok('G: no drawn wizard is composited into the film; the framed dock portrait shows the painted wizard', (await g.locator('[data-region=frame] [data-avatar]').count()) === 0 && (await g.locator('[data-layer=wizard-frame] [data-avatar=painted][data-portrait=ember]').count()) === 1);
  await shot(g, 'v5-seal-film-ember');
  // Space pauses the seal film itself (native video paused, time held), then resume.
  await g.keyboard.press(' ');
  await new Promise(r => setTimeout(r, 200));
  const sp1 = await vstate(g, '[data-screen-name=finale]'); await new Promise(r => setTimeout(r, 700)); const sp2 = await vstate(g, '[data-screen-name=finale]');
  c.ok('G: Space pauses the seal-break film (native video paused, currentTime held)', Boolean(sp1 && sp2) && sp2.paused && Math.abs(sp2.t - sp1.t) < 0.05 && (await finaleAttr(g, 'data-paused')) === 'true', JSON.stringify({ sp1, sp2 }));
  await g.keyboard.press(' ');
  // After the 3 s film the boss finisher (clown.mp4) takes over and plays.
  let seg = gSeg;
  for (let i = 0; i < 60 && seg !== 'main'; i++) { await new Promise(r => setTimeout(r, 100)); seg = await finaleAttr(g, 'data-segment'); }
  const playMain = await provesPlayback(g, '[data-screen-name=finale]', '/v4/video/clown.mp4');
  c.ok('G: after the 3 s seal film the boss finisher clip takes over and actually plays', seg === 'main' && playMain.ok, JSON.stringify({ seg, ...playMain }));
  await shot(g, 'v5-seal-then-finisher');
  await g.locator('[data-action=finale-skip], [data-action=finale-continue]').first().click();
  await waitScreen(g, 'result', 4000).catch(() => undefined);
  c.ok('G: Skip leads to the won result', (await screenOf(g)) === 'result' && (await g.locator('[data-outcome=won]').count()) === 1, await screenOf(g));
  c.ok('G: no page errors, no external requests', h.errors.length === 0 && h.external.length === 0, [...h.errors, ...h.external].join(' | '));
  await h.close();

  // ---------------------------------------------------------------- H: custom (drawn) wizard: identity-neutral ultimate + separate frame
  h = await launch();
  const k = h.page;
  await k.goto(`${BASE}/?seed=100`);
  await k.locator('[data-action=begin]').click();
  await waitScreen(k, 'wizard');
  await k.locator('[data-mode=custom]').click();
  await passOpening(k);
  await enterThroughCinematic(k);
  await waitScreen(k, 'training');
  for (let i = 0; i < 5; i++) { await k.locator('[data-action=skip-step]').click(); await sleep(150); }
  await sleep(300);
  await k.keyboard.press('Shift+Enter');
  await k.waitForSelector('[data-region=cutin]', { timeout: 3000 });
  const playH = await provesPlayback(k, '[data-region=cutin]', '/v4/video/ultimate.mp4');
  c.ok('H: a custom wizard\'s Soulfire uses the identity-neutral v4 clip (actually playing) and shows the drawn avatar in its own framed medallion', playH.ok && (await k.locator('[data-region=cutin]').getAttribute('data-cutin-film')) === 'ultimate' && (await k.locator('[data-region=cutin] [data-cutin-frame] [data-avatar=custom]').count()) === 1, JSON.stringify(playH));
  await shot(k, 'v5-ultimate-custom-framed');
  c.ok('H: no page errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();

  // ---------------------------------------------------------------- E: native capability probe of all 14 delivered clips (6 v4 + 8 v5)
  // Asset capability only (not game wiring): one isolated same-origin tab (the plain /healthz page, no app), one muted
  // <video> at a time, normal Chrome autoplay policy (no bypass flag; muted autoplay is allowed by default).
  h = await launch();
  const e = h.page;
  await e.goto(`${BASE}/healthz`);
  // v4 clips (1344x768) and the eight v5 player-wizard films (final encode 1280x720, 72 frames, 3.0 s).
  const CLIPS = [['v4/video/clown', 8, 1344, 768], ['v4/video/undertaker', 8, 1344, 768], ['v4/video/revenant', 8, 1344, 768], ['v4/video/devil', 8, 1344, 768], ['v4/video/death', 6, 1344, 768], ['v4/video/ultimate', 3, 1344, 768],
    ...['ember', 'rowan', 'ash', 'morrow'].flatMap(w => [[`v5/video/${w}-ultimate`, 3, 1280, 720], [`v5/video/${w}-seal`, 3, 1280, 720]])];
  for (const [name, dur, W, H] of CLIPS) {
    const r = await e.evaluate(async src => {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = src;
      document.body.append(v);
      let frames = 0;
      const count = () => { frames++; if (frames < 30) v.requestVideoFrameCallback(count); };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(count);
      let played = null;
      try { await v.play(); played = 'resolved'; } catch (err) { played = `rejected ${err?.name}`; }
      const t0 = v.currentTime; const w0 = performance.now();
      await new Promise(res => setTimeout(res, 500));
      const out = { played, error: v.error ? v.error.code : null, readyState: v.readyState, w: v.videoWidth, h: v.videoHeight, dur: v.duration, paused: v.paused, advanced: v.currentTime - t0, wallMs: Math.round(performance.now() - w0), frames };
      v.pause(); v.remove();
      return out;
    }, `/${name}.mp4`);
    c.ok(`E: /${name}.mp4 decodes and plays natively: play() resolved, no error, readyState >= 2, ${W}x${H}, ${dur} s +-0.05, not paused, currentTime +0.3 s in 0.5 s wall, frames presented`,
      r.played === 'resolved' && r.error === null && r.readyState >= 2 && r.w === W && r.h === H && Math.abs(r.dur - dur) <= 0.05 && !r.paused && r.advanced >= 0.3 && r.frames > 0, JSON.stringify(r));
  }
  c.ok('E: no page errors, no external requests', h.errors.length === 0 && h.external.length === 0, [...h.errors, ...h.external].join(' | '));
  await h.close();

  // ---------------------------------------------------------------- F: real fallback when the clip cannot load
  // A legitimate network failure (the request for death.mp4 is aborted by the browser route), then a real story loss.
  // The finale must fall back to the delivered poster with an honest label, keep its caption and stay skippable.
  // This is the fallback case only; it never counts as played video.
  h = await launch();
  const f = h.page;
  await f.route('**/v4/video/death.mp4', route => route.abort('failed'));
  await toChapterOne(f);
  for (let i = 0; i < 600 && (await screenOf(f)) === 'battle'; i++) {
    const s = await readState(f);
    if (s.dialog === 'hint') { await sleep(420); await f.locator('[data-action=hint-ok]').click(); continue; }
    if (s.stage === 'choose') await f.keyboard.press('1');
    else if (s.inc?.wrong?.length >= 7) for (let k = 0; k < 7; k++) await f.keyboard.press('Backspace');
    else await f.keyboard.press('#');
    await sleep(15);
  }
  await waitScreen(f, 'finale', 5000).catch(() => undefined);
  await sleep(600);
  const fb = await f.evaluate(() => {
    const sec = document.querySelector('[data-screen-name=finale]');
    const img = sec?.querySelector('img[data-media=still]');
    return { kind: sec?.getAttribute('data-finale-kind'), media: sec?.getAttribute('data-media'), status: sec?.getAttribute('data-media-status'), video: Boolean(sec?.querySelector('video')),
      poster: img ? new URL(img.currentSrc || img.src).pathname : null, posterLoaded: Boolean(img && img.complete && img.naturalWidth > 0), label: sec?.querySelector('[data-still-label]')?.textContent?.trim() ?? null,
      caption: sec?.querySelector('[data-caption]')?.textContent?.trim() ?? null };
  });
  // Finale.tsx: a failed clip shows the clip's authored fallbackStill (manifest DEATH_CLIP: the original
  // /video/soul-taken.webp, one of the 101 originals), else the delivered poster; either is a real, loaded still image.
  const FALLBACK_STILLS = ['/video/soul-taken.webp', '/v4/video/death.webp'];
  c.ok('F: with death.mp4 aborted, the death finale shows a loaded still (no video), status failed, an honest still label and its caption', fb.kind === 'death' && fb.media === 'still' && fb.status === 'failed' && !fb.video && FALLBACK_STILLS.includes(fb.poster) && fb.posterLoaded && Boolean(fb.label) && Boolean(fb.caption), JSON.stringify(fb));
  await shot(f, 'v4-death-fallback-poster');
  await f.locator('[data-action=finale-skip], [data-action=finale-continue]').first().click();
  await waitScreen(f, 'result', 4000).catch(() => undefined);
  c.ok('F: Skip still works in the fallback and leads to the lost result', (await screenOf(f)) === 'result' && (await f.locator('[data-outcome=lost]').count()) === 1, await screenOf(f));
} catch (e) {
  c.ok(timedOut ? `finished within ${LIMIT_MS / 1000} s` : 'script ran without an exception', false, String(e).slice(0, 300));
} finally {
  clearTimeout(hard);
  await h?.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
