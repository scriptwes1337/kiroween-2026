// Sound is ON by default for the whole game, in real Chrome (launch({ sound: 'default' }); every other suite keeps the QA
// baseline of Sound off until it clicks the button). Checks, one fresh browser each:
//  A  no audio before a trusted gesture (no AudioContext, no audio request); the first mouse click (Play game) unlocks audio; further
//     gestures do not retry (one context, no extra resume).
//  B  keyboard: programmatic focus and a modifier key do not unlock; Enter on Play game does.
//  C  an older profile without the preference gets Sound on, and keeps muted, every level and its progress.
//  D  the first gesture being the Sound toggle opts out cleanly (no audio opened first), the opt-out survives a reload and later
//     gestures, Settings shows the same state, Mute is a separate control, and the controls turn Sound back on and off.
import { launch, Checks, sleep, until, audioSnapshot, appAttrs, BASE } from './lib/chrome.mjs';
import { oldProfile, seedProfile, stored } from './lib/v7.mjs';

const c = new Checks('sound-default', 120000);
const T0 = Date.now();
const opened = [];
const ui = p => p.evaluate(() => { const b = document.querySelector('[data-action=sound]'); return { label: b?.textContent ?? null, pressed: b?.getAttribute('aria-pressed') ?? null }; });
const snap = async p => { const a = await audioSnapshot(p); return { contexts: a?.contexts ?? 0, resumes: a?.resumes ?? 0 }; };
const soundIs = (p, v, ms = 4000) => until(p, x => document.querySelector('[data-screen]')?.getAttribute('data-sound') === x, v, ms);
const fresh = async (opts = {}) => { const h = await launch({ spy: true, sound: 'default', ...opts }); opened.push(h); await h.page.goto(`${BASE}/`); await h.page.waitForSelector('[data-screen]'); await sleep(500); return h; };

try {
  // ------------------------------------------------------------ A
  {
    const h = await fresh(); const p = h.page;
    const before = await snap(p); const st0 = await stored(p);
    c.ok('A: by default Sound reads on, but no audio exists before a trusted gesture (no context, no audio request, data-sound off)', before.contexts === 0 && h.audioRequests.length === 0 && (await appAttrs(p)).sound === 'off' && (await ui(p)).pressed === 'true' && (await ui(p)).label === 'Sound: on' && st0.settings.sound === true, JSON.stringify({ before, ui: await ui(p), n: h.audioRequests.length, sound: st0.settings.sound }));
    await p.locator('[data-action=begin]').click();
    const on = await soundIs(p, 'on');
    const a1 = await snap(p);
    c.ok('A: the first mouse click (Play game) unlocks audio without touching the Sound button', on && a1.contexts === 1, JSON.stringify(a1));
    await p.keyboard.press('x'); await p.mouse.click(5, 5); await p.keyboard.press('Enter'); await sleep(300);
    const a2 = await snap(p);
    c.ok('A: later gestures do not retry (still one context, no extra resume)', a2.contexts === 1 && a2.resumes === a1.resumes, JSON.stringify({ a1, a2 }));
  }
  // ------------------------------------------------------------ B
  {
    const h = await fresh(); const p = h.page;
    await p.locator('[data-action=begin]').focus();
    await p.keyboard.press('Shift'); await sleep(250);
    const idle = await snap(p);
    c.ok('B: programmatic focus and a modifier key are not gestures: still no context', idle.contexts === 0 && (await appAttrs(p)).sound === 'off', JSON.stringify(idle));
    await p.keyboard.press('Enter');
    c.ok('B: Enter on Play game (a real key press) unlocks audio', await soundIs(p, 'on') && (await snap(p)).contexts === 1);
  }
  // ------------------------------------------------------------ C
  {
    const h = await launch({ spy: true, sound: 'default' }); opened.push(h); const p = h.page;
    await seedProfile(p, oldProfile({ completed: ['miso'], trainingDone: true, seenScenes: ['opening', 'story-intro'] }, { sound: undefined, muted: true, master: 33, music: 10 }));
    await sleep(500);
    const s = (await stored(p)).settings; const pr = (await stored(p)).progress;
    c.ok('C: an older profile without the preference gets Sound on and keeps muted, every level and its progress', s.sound === true && s.muted === true && s.master === 33 && s.music === 10 && s.effects === 44 && s.voice === 77 && pr.completed.includes('miso') && pr.trainingDone === true && (await snap(p)).contexts === 0, JSON.stringify({ s, completed: pr.completed }));
    await p.locator('[data-action=begin]').click();
    const on = await soundIs(p, 'on');
    const after = (await stored(p)).settings;
    c.ok('C: its first gesture unlocks audio, and Mute stays a separate setting (still muted)', on && after.muted === true && after.sound === true, JSON.stringify(after));
  }
  // ------------------------------------------------------------ D
  {
    const h = await fresh(); const p = h.page;
    await p.locator('[data-action=sound]').click();
    await sleep(600);
    const s1 = (await stored(p)).settings; const a = await snap(p);
    c.ok('D: a first gesture that IS the Sound toggle turns the default off without opening audio first', a.contexts === 0 && h.audioRequests.length === 0 && (await appAttrs(p)).sound === 'off' && (await ui(p)).pressed === 'false' && (await ui(p)).label === 'Sound: off' && s1.sound === false && s1.muted === false, JSON.stringify({ a, ui: await ui(p), s1 }));
    await p.keyboard.press('x'); await p.mouse.click(5, 5); await sleep(300);
    c.ok('D: later gestures do not unlock audio once the player opted out', (await snap(p)).contexts === 0);
    await p.reload(); await p.waitForSelector('[data-screen]'); await sleep(400);
    await p.locator('[data-action=begin]').click(); await sleep(500);
    c.ok('D: the opt-out survives a reload (Sound: off, stored false, no context after a click on Play game)', (await ui(p)).label === 'Sound: off' && (await stored(p)).settings.sound === false && (await snap(p)).contexts === 0 && h.audioRequests.length === 0, JSON.stringify({ ui: await ui(p), n: h.audioRequests.length }));
    // Settings shows the same state and is the second Sound control, distinct from Mute everything.
    await p.locator('[data-action=settings]').click();
    const txt = await p.locator('[data-action=sound-toggle]').innerText();
    const pressed = await p.locator('[data-action=sound-toggle]').getAttribute('aria-pressed');
    const mute = await p.locator('dialog[open] input[type=checkbox]').first().isChecked();
    c.ok('D: Settings shows the opt-out too ("Turn sound on"), and Mute everything is a separate, unchecked control', /Turn sound on/.test(txt) && pressed === 'false' && mute === false, JSON.stringify({ txt, pressed, mute }));
    await p.locator('[data-action=sound-toggle]').click();
    const on = await soundIs(p, 'on');
    c.ok('D: the Settings toggle turns Sound back on: audio starts, stored true, both controls say on', on && (await snap(p)).contexts === 1 && (await stored(p)).settings.sound === true && /Sound is on/.test(await p.locator('[data-action=sound-toggle]').innerText()) && (await stored(p)).settings.muted === false);
    await p.locator('[data-action=sound-toggle]').click();
    const off = await soundIs(p, 'off');
    await p.locator('[data-action=close-settings]').click(); await sleep(200);
    c.ok('D: and off again: the context closes, stored false, the top-bar button says Sound: off', off && (await stored(p)).settings.sound === false && (await ui(p)).label === 'Sound: off' && (await audioSnapshot(p)).closed >= 1);
  }
  for (const h of opened) c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
} catch (e) {
  c.ok('script ran without an exception', false, String(e?.stack ?? e).slice(0, 500));
} finally {
  for (const h of opened) await h.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
