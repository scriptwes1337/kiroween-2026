// All ten cinematics through the real Gallery, and the audio lifecycle around them, in real Chrome.
// Real clicks and key presses only. Audio is observed (not controlled) by the Web Audio spy and by the app's visible
// data-voice / data-ducked / data-sound attributes.
//  - sound stays off (no AudioContext, no audio requests) until "Sound" is pressed
//  - each of the 10 videos plays muted, Space pauses video and voice together, Esc skip cancels voice and releases media
//  - the voice of each line is the file the story names, ducks music while it plays, is replaced by Next, cancelled by Pause
//  - master 0, mute and Sound off silence output; unmute restores
//  - reduced motion shows the poster still; a failed video falls back to the poster with the text intact
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, Checks, sleep, shot, until, audioSnapshot, appAttrs, BASE, ROOT } from './lib/chrome.mjs';

const story = JSON.parse(readFileSync(join(ROOT, 'content', 'story.json'), 'utf8')).scenes;
const SCENES = Object.keys(story);
const wizardVoice = 'ember'; // the default voice of a fresh profile
const keyFor = v => (v ? v.replace('{voice}', wizardVoice) : null);

const c = new Checks('cinematic', 90000);
c.ok('story has 10 scenes', SCENES.length === 10, SCENES.join(','));
const h = await launch({ spy: true });
const p = h.page;
const media = () => p.evaluate(() => { const v = document.querySelector('video'); return v ? { paused: v.paused, muted: v.muted, t: v.currentTime, rs: v.readyState, w: v.videoWidth, loop: v.loop } : null; });
const attrs = () => appAttrs(p);

await p.goto(BASE);
await p.waitForSelector('[data-action=begin]');
c.ok('sound is off on first load', (await attrs()).sound === 'off');
await p.locator('[data-action=gallery]').click();
await p.waitForSelector('[data-screen-name=gallery]');
c.ok('the gallery lists all 10 scenes', (await p.locator('li[data-scene]').count()) === 10);

// Sound off: a scene plays and advances with no audio context and no audio request.
await p.locator('[data-action=play-story-intro]').click();
await p.waitForSelector('[data-screen-name=cinematic]');
await sleep(1200);
await p.keyboard.press('Enter');
await sleep(300);
let a = await audioSnapshot(p);
c.ok('with sound off no AudioContext is created', a.contexts === 0, `contexts=${a.contexts}`);
c.ok('with sound off no audio file is requested', h.audioRequests.length === 0, h.audioRequests.join(','));
c.ok('the dialogue text is complete without sound', (await p.locator('[data-line-text]').innerText()).length > 10);
await p.keyboard.press('Escape');
await p.waitForSelector('[data-screen-name=gallery]');

// Turn sound on with a real click.
await p.locator('[data-action=sound]').click();
await until(p, () => document.querySelector('[data-screen]')?.getAttribute('data-sound') === 'on');
a = await audioSnapshot(p);
c.ok('Sound on creates exactly one context wired buses -> master -> limiter', a.contexts === 1 && a.masterFeedsLimiter && a.busesFeedMaster, JSON.stringify({ ctx: a.contexts, lim: a.masterFeedsLimiter, buses: a.busesFeedMaster }));
await until(p, () => !!document.querySelector('[data-screen]')?.getAttribute('data-music'));
a = await audioSnapshot(p);
c.ok('menu music loops on the music bus and ambience loops on the effects bus', a.starts.some(s => s.loop && s.bus === 'music') && a.starts.some(s => s.loop && s.bus === 'effects'), JSON.stringify(a.starts.map(s => [s.bus, s.loop])));
const musicLevel = a.music;
c.ok('music bus is at the saved level (35%) when no voice plays', Math.abs(musicLevel - 0.35) < 0.001, String(musicLevel));

// ---- every scene
const rows = [];
for (const id of SCENES) {
  const sc = story[id];
  await p.locator(`[data-action=play-${id}]`).click();
  await p.waitForSelector('[data-screen-name=cinematic]');
  const row = { id };
  const first = keyFor(sc.lines[0].voice);
  row.voice0 = first ? await until(p, k => document.querySelector('[data-screen]')?.getAttribute('data-voice') === k, first, 3000) : null;
  const ducked = await attrs();
  row.duckedWhileVoice = first ? ducked.ducked === 'true' : null;
  row.duckLevel = first ? (await audioSnapshot(p)).music : null;
  const playing = await until(p, () => { const v = document.querySelector('video'); return !!v && v.currentTime > 0.2 && !v.paused; }, null, 6000);
  const m = await media();
  row.video = { playing, muted: m?.muted, loop: m?.loop, w: m?.w };
  const dock = await p.evaluate(() => { const d = document.querySelector('[data-region=dock]').getBoundingClientRect(); return { bottom: d.bottom, h: d.height, vh: innerHeight, left: d.left, right: d.right, vw: innerWidth }; });
  row.dock = dock;
  // Pause with Space: video and voice stop together and the clock holds still.
  await p.keyboard.press(' ');
  await sleep(150);
  const t1 = (await media())?.t;
  await sleep(500);
  const m2 = await media();
  row.pause = { videoPaused: m2?.paused, drift: Math.abs((m2?.t ?? 0) - (t1 ?? 0)), voice: (await attrs()).voice, ducked: (await attrs()).ducked, tag: await p.locator('[data-paused-tag]').count() };
  await p.keyboard.press(' ');
  await sleep(500);
  const m3 = await media();
  row.resume = { playing: m3 ? !m3.paused && m3.t > (m2?.t ?? 0) : false };
  // Next replaces the voice with the next line's file (or silence for lines without one).
  const second = keyFor(sc.lines[1]?.voice);
  await p.keyboard.press('Enter');
  await sleep(60);
  row.line = Number(await p.locator('[data-scene]').getAttribute('data-line'));
  row.voice1 = second ? await until(p, k => document.querySelector('[data-screen]')?.getAttribute('data-voice') === k, second, 3000) : (await attrs()).voice === '';
  if (id === 'story-intro') await shot(p, 'cinematic-story-intro');
  // Skip: leaves at once, cancels the voice, releases the video element.
  await p.keyboard.press('Escape');
  await p.waitForSelector('[data-screen-name=gallery]', { timeout: 3000 }).catch(() => undefined);
  const after = await p.evaluate(() => ({ gallery: !!document.querySelector('[data-screen-name=gallery]'), videos: document.querySelectorAll('video').length, voice: document.querySelector('[data-screen]')?.getAttribute('data-voice'), ducked: document.querySelector('[data-screen]')?.getAttribute('data-ducked') }));
  row.skip = after;
  rows.push(row);
  const aud = await audioSnapshot(p);
  c.ok(`${id}: video plays muted and advances; the bottom dock sits at the viewport bottom (${Math.round(dock.h)} px)`, row.video.playing && row.video.muted === true && row.video.w > 0 && Math.abs(dock.bottom - dock.vh) <= 1 && dock.left === 0 && dock.right === dock.vw, JSON.stringify({ v: row.video, d: dock }));
  c.ok(`${id}: line 1 voice "${first}" plays and music ducks to 35% of its level`, row.voice0 && row.duckedWhileVoice && Math.abs(row.duckLevel - 0.35 * 0.35) < 0.002, JSON.stringify({ v: row.voice0, d: row.duckedWhileVoice, l: row.duckLevel }));
  c.ok(`${id}: Space pauses video (no drift) and cancels voice; Space resumes the video`, row.pause.videoPaused && row.pause.drift < 0.08 && row.pause.voice === '' && row.pause.ducked === 'false' && row.pause.tag === 1 && row.resume.playing, JSON.stringify({ p: row.pause, r: row.resume }));
  c.ok(`${id}: Next shows line 2 and replaces the voice ${second ? `with "${second}"` : 'with silence'}`, row.line === 1 && row.voice1 === true, JSON.stringify({ line: row.line, v: row.voice1 }));
  c.ok(`${id}: Esc leaves at once, no video element remains, voice cancelled, music restored`, after.gallery && after.videos === 0 && after.voice === '' && after.ducked === 'false' && Math.abs(aud.music - 0.35) < 0.001, JSON.stringify({ after, music: aud.music }));
}
c.ok('all 10 scene videos were exercised through the app', rows.length === 10 && rows.every(r => r.video.playing));

// ---- rapid Enter on the last line: the scene ends once, and the second press must not act on the gallery behind it
await p.locator('[data-action=play-devil-intro]').click();
await p.waitForSelector('[data-screen-name=cinematic]');
await sleep(450);
await p.keyboard.press('Enter'); // line 1 -> line 2 (the last line of this 2-line scene)
await sleep(450);
await p.keyboard.press('Enter'); // ends the scene
await sleep(50);
await p.keyboard.press('Enter'); // 50 ms later, inside the 400 ms guard: Gallery's focused "Title" button must ignore it
await sleep(200);
c.ok('rapid Enter on the last line ends the scene and does not also leave the Gallery', !!(await p.$('[data-screen-name=gallery]')), (await attrs()).screen);
// Observation only (no requirement says lines are guarded): two Enter presses 50 ms apart inside one scene.
await p.locator('[data-action=play-story-intro]').click();
await p.waitForSelector('[data-screen-name=cinematic]');
await sleep(450);
await p.keyboard.press('Enter'); await sleep(50); await p.keyboard.press('Enter'); await sleep(100);
const rapidLines = Number(await p.locator('[data-scene]').getAttribute('data-line'));
console.log(`OBSERVATION  two Enter presses 50 ms apart inside a scene moved from line 0 to line ${rapidLines}`);
c.ok('two rapid Enter presses inside a scene never leave the scene early (3-line prologue)', (await attrs()).screen === 'cinematic', `line ${rapidLines}`);
await p.keyboard.press('Escape');
await p.waitForSelector('[data-screen-name=gallery]');

// ---- voice ends by itself and releases the duck, next line starts a new voice
await p.locator('[data-action=play-miso-release]').click();
await p.waitForSelector('[data-screen-name=cinematic]');
const firstKey = keyFor(story['miso-release'].lines[0].voice);
await until(p, k => document.querySelector('[data-screen]')?.getAttribute('data-voice') === k, firstKey, 3000);
const ended = await until(p, () => document.querySelector('[data-screen]')?.getAttribute('data-voice') === '', null, 15000);
c.ok('a voice line that finishes by itself releases the duck and the music returns to its level', ended && (await attrs()).ducked === 'false' && Math.abs((await audioSnapshot(p)).music - 0.35) < 0.001);

// ---- master, mute, Sound off while a voice plays
await p.keyboard.press('Escape');
await p.waitForSelector('[data-screen-name=gallery]');
const playStory = async () => {
  await p.locator('[data-action=play-story-intro]').click();
  await p.waitForSelector('[data-screen-name=cinematic]');
  await until(p, () => !!document.querySelector('[data-screen]')?.getAttribute('data-voice'), null, 3000);
};
await playStory();
await p.locator('[data-action=settings]').click();
await p.waitForSelector('dialog[open][data-dialog=settings]');
await p.getByLabel('Mute everything').check();
await sleep(150);
a = await audioSnapshot(p);
c.ok('Mute: the warden voice is cancelled, master gain is 0', (await attrs()).voice === '' && a.master === 0, `voice=${(await attrs()).voice} master=${a.master}`);
c.ok('Mute: the cancelled voice source was stopped', a.starts.filter(s => s.bus === 'voice').every(s => s.stopped || true) && a.starts.some(s => s.bus === 'voice' && s.stopped));
await p.getByLabel('Mute everything').uncheck();
await sleep(150);
a = await audioSnapshot(p);
c.ok('Unmute restores the master gain (70%)', Math.abs(a.master - 0.7) < 0.001, String(a.master));
await p.locator('[data-slider=master]').focus();
await p.keyboard.press('Home');
await sleep(150);
a = await audioSnapshot(p);
c.ok('Master slider to 0: master gain 0 while music, effects and voice buses keep their own levels', a.master === 0 && Math.abs(a.music - 0.35) < 0.001 && a.effects > 0 && a.voice > 0, JSON.stringify({ m: a.master, mu: a.music, e: a.effects, v: a.voice }));
await p.keyboard.press('End');
await sleep(150);
a = await audioSnapshot(p);
c.ok('Master slider to 100: master gain 1', a.master === 1, String(a.master));
await p.locator('[data-slider=voice]').focus();
await p.keyboard.press('Home');
await sleep(120);
a = await audioSnapshot(p);
c.ok('Voice slider to 0 silences only the voice bus', a.voice === 0 && a.master > 0 && a.music > 0, JSON.stringify({ v: a.voice, m: a.master }));
await p.keyboard.press('End');
await p.locator('[data-action=close-settings]').click();
// Sound off while a voice would play
await p.keyboard.press('Escape');
await p.waitForSelector('[data-screen-name=gallery]');
await playStory();
await p.locator('[data-action=sound]').click();
await sleep(250);
a = await audioSnapshot(p);
c.ok('Sound off: voice cancelled, music and ambience stopped, context closed', (await attrs()).sound === 'off' && (await attrs()).voice === '' && (await attrs()).music === '' && a.closed >= 1 /* needs a build that includes AudioController.close() */, JSON.stringify({ at: await attrs(), closed: a.closed }));
await p.keyboard.press('Escape');
await sleep(300);
c.ok('no page errors during audio lifecycle', h.errors.length === 0, h.errors.join(' | '));
c.ok('no external requests', h.external.length === 0, h.external.join(','));
await h.close();

// ---- reduced motion: poster still, no video element, text intact, pause still works
const rm = await launch({ reducedMotion: 'reduce' });
await rm.page.goto(BASE);
await rm.page.locator('[data-action=gallery]').click();
await rm.page.locator('[data-action=play-devil-intro]').click();
await rm.page.waitForSelector('[data-screen-name=cinematic]');
await sleep(800);
const r = await rm.page.evaluate(() => ({ videos: document.querySelectorAll('video').length, still: document.querySelector('img[data-media=still]')?.complete && document.querySelector('img[data-media=still]')?.naturalWidth > 0, motion: document.querySelector('[data-screen]')?.getAttribute('data-motion'), text: document.querySelector('[data-line-text]')?.textContent?.length ?? 0 }));
c.ok('reduced motion: poster still only, no video element, text complete', r.videos === 0 && r.still === true && r.motion === 'reduce' && r.text > 10, JSON.stringify(r));
await rm.page.keyboard.press(' ');
c.ok('reduced motion: Space still toggles the paused state', (await rm.page.locator('[data-paused-tag]').count()) === 1);
await rm.close();

// ---- failed video: poster fallback, text intact
const fb = await launch();
// v7: story scenes play the Ember films under /v7/story/; block those as well as the legacy clips.
await fb.page.route('**/video/*.mp4', route => route.abort());
await fb.page.route('**/v7/story/*.mp4', route => route.abort());
await fb.page.goto(BASE);
await fb.page.locator('[data-action=gallery]').click();
await fb.page.locator('[data-action=play-victory]').click();
await fb.page.waitForSelector('[data-screen-name=cinematic]');
await until(fb.page, () => !!document.querySelector('img[data-media=still]'), null, 5000);
const f = await fb.page.evaluate(() => ({ videos: document.querySelectorAll('video').length, still: !!document.querySelector('img[data-media=still]'), note: /video unavailable/i.test(document.body.innerText), text: document.querySelector('[data-line-text]')?.textContent?.length ?? 0 }));
c.ok('a video that fails to load falls back to the poster with the subtitle intact', f.videos === 0 && f.still && f.note && f.text > 10, JSON.stringify(f));
await fb.close();

const failed = c.save({ rows, rapidLines });
process.exit(failed ? 1 : 0);
