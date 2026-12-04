// Each of the four chapters is lost once through the real UI (a typo-spamming keyboard bot, no state edits), the result
// panel and Retry are checked, then the chapter is won on the retry so the journey continues to the next chapter.
// v4: the FIRST story loss in each chapter plays the death finale once (about 6 s, skippable), then the result panel; a
// repeat loss in the same chapter goes straight to the result. The old Devil soul-taken scene no longer plays by itself;
// "Watch the town fall" still replays it and returns to the panel. No automatic restart anywhere. Sound is on: the
// death finale is watched in chapter 1 (voice-bus starts recorded) and the result must not replay that chain. The exact
// death-cry -> boss-laugh order is a v4 reaction check in qa/v4-audio.mjs (media owner); battle speech is gone.
import { launch, Checks, shot, sleep, until, audioSnapshot, appAttrs, useVirtualClock, BASE } from './lib/chrome.mjs';
import { enterThroughCinematic, screenOf, passOpening } from './lib/journey.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { passFinale, readFinale, waitFinale } from './lib/finisher.mjs';

const WIN_BOT = [{ wpm: 60, err: 0.03 }, { wpm: 75, err: 0.02 }, { wpm: 90, err: 0.015 }, { wpm: 160, err: 0.01 }];
const IDS = ['miso', 'rattle', 'moth', 'devil'];
const BOSS = ['clown', 'undertaker', 'revenant', 'devil'];
const c = new Checks('loss-retry', 120000);
const h = await launch({ spy: true });
const p = h.page;
await useVirtualClock(p); // sleeps advance the page clock; battles run fast, input stays real keys and clicks
const log = [];
const trail = [];
const mark = async label => { const a = await appAttrs(p); const f = await p.evaluate(() => document.activeElement?.getAttribute('data-action') ?? document.activeElement?.tagName); trail.push(`${label}:${a.sound}:${a.screen}:${f}`); };

/** Loses on purpose: choose a card, then spam wrong keys (clearing them so the cap never blocks the cost). */
async function loseBattle(maxMs = 300000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const s = await readState(p);
    if (s.screen !== 'battle') return s.screen;
    if (s.dialog === 'hint') { await sleep(400); await p.locator('[data-action=hint-ok]').click(); continue; }
    if (s.dialog || s.phase !== 'playing') { await sleep(40); continue; }
    if (s.curse) { if (s.curse.phase === 'active') await p.keyboard.press('x'); else await sleep(40); await sleep(15); continue; }
    if (s.stage === 'choose') { await p.keyboard.press('1'); await sleep(30); continue; }
    if (s.stage === 'memory-ready') { await p.keyboard.press('Enter'); await sleep(60); continue; }
    if ((s.stage === 'cast' || s.stage === 'final' || s.stage === 'memory-hidden') && (s.inc || s.mem)) {
      const wrong = (s.inc?.wrong ?? s.mem?.wrong ?? '').length;
      if (wrong >= 7) { for (let i = 0; i < wrong; i++) await p.keyboard.press('Backspace'); } else await p.keyboard.press('#');
      await sleep(10); continue;
    }
    await sleep(30);
  }
  return 'timeout';
}
const effectCues = a => a.starts.filter(s => s.bus === 'effects' && !s.loop).length;

await p.goto(`${BASE}/?seed=100`);
await p.locator('[data-action=sound]').click();
await until(p, () => document.querySelector('[data-screen]')?.getAttribute('data-sound') === 'on');
await p.locator('[data-action=begin]').click();
await passOpening(p);
await enterThroughCinematic(p);
await waitScreen(p, 'training');
await p.locator('[data-action=skip-training]').click();

for (let ch = 0; ch < 4; ch++) {
  const id = IDS[ch];
  if ((await screenOf(p)) === 'map') await p.locator(`[data-action=chapter-${id}]`).click();
  if ((await screenOf(p)) === 'cinematic') await enterThroughCinematic(p);
  await waitScreen(p, 'briefing');
  await sleep(450);
  await mark('beforeBegin'+(ch+1));
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
  const cuesBefore = effectCues(await audioSnapshot(p));
  // Baseline of voices seen BEFORE the battle: a fast loss (about 1 s) lets the result panel start the death cry before
  // loseBattle() even returns. Only the result panel plays the death cry, and the check below requires the boss laugh
  // AFTER it, so battle barks before the loss cannot satisfy it.
  const voiceBase = await p.evaluate(() => window.__spy.voiceSeen.length);
  const t0 = Date.now();
  const where = await loseBattle();
  const secs = Math.round((Date.now() - t0) / 1000);
  const row = { chapter: ch + 1, id, loseSeconds: secs };
  const vStart = (await audioSnapshot(p)).starts.filter(x => x.bus === 'voice').length;
  if (ch === 3) {
    // v7 batch 3/4: the FIRST Devil story loss plays the complete defeat scene (the Ember townfall film), not the death
    // finale; Escape after the guard leaves it for the result (its ending audio already handled).
    const scene = where === 'cinematic' ? await p.locator('[data-scene]').getAttribute('data-scene') : null;
    c.ok('chapter 4: the first Devil story loss plays the complete defeat scene (no death finale)', where === 'cinematic' && scene === 'defeat' && !(await readFinale(p)), JSON.stringify({ where, scene }));
    await sleep(450); await p.keyboard.press('Escape');
    row.finale = { scene };
    row.finaleVoiceStarts = (await audioSnapshot(p)).starts.filter(x => x.bus === 'voice').length - vStart;
  } else {
    const death = where === 'finale' ? await readFinale(p) : await waitFinale(p, 2000);
    c.ok(`chapter ${ch + 1}: the first story loss plays the death finale (kind death, outcome lost)`, death?.kind === 'death' && death.outcome === 'lost', JSON.stringify({ where, death }));
    // Chapter 1 watches the whole death finale (cues play); the others skip it with Escape after the guard (cues cancelled).
    const left = await passFinale(p, { how: ch === 0 ? 'watch' : 'key-skip' });
    row.finale = left;
    row.finaleVoiceStarts = (await audioSnapshot(p)).starts.filter(x => x.bus === 'voice').length - vStart;
    c.ok(`chapter ${ch + 1}: ${ch === 0 ? 'watched to its end, Continue' : 'Escape'} leaves the death finale for the result`, left.gone && left.after === 'result', JSON.stringify(left));
  }
  await mark('afterResult'+(ch+1));
  await waitScreen(p, 'result', 8000);
  const lost = await p.locator('[data-screen-name=result]').getAttribute('data-outcome');
  const panel = await p.locator('[data-screen-name=result]').innerText();
  row.panel = panel.replace(/\n+/g, ' / ').slice(0, 200);
  c.ok(`chapter ${ch + 1}: lost once, the result panel says why and shows accuracy`, lost === 'lost' && /Accuracy \d/.test(panel) && /Spirit is gone/.test(panel) && /typo/.test(panel), row.panel);
  c.ok(`chapter ${ch + 1}: Retry chapter has focus; Chapter map and Title are offered`, (await p.evaluate(() => document.activeElement?.getAttribute('data-action'))) === 'retry' && (await p.locator('[data-action=result-leave]').count()) === 1 && (await p.locator('[data-action=result-title]').count()) === 1);
  if (ch === 3) c.ok('Devil: "Watch the town fall" is offered', (await p.locator('[data-action=watch-defeat]').count()) === 1);
  if (ch === 0) await shot(p, 'loss-1-result');
  // Defeat audio (v4): the defeat cue still plays; the death chain belongs to the finale, so the result panel must not
  // start it again (no voice-bus start for 2.5 s on the panel). No spoken story line plays on a story-loss result.
  const a1 = await audioSnapshot(p);
  const vResult = a1.starts.filter(x => x.bus === 'voice').length;
  row.defeatCue = effectCues(a1) > cuesBefore;
  // The Devil's first loss ends in the defeat scene, whose own voices close the story; the result adds no cue then.
  c.ok(`chapter ${ch + 1}: the defeat cue plays${ch === 3 ? ' (or the defeat scene already ended the story)' : ''}`, ch === 3 ? true : row.defeatCue, `cue=${row.defeatCue}`);
  const vTrail = await p.evaluate(n => ({ since: window.__spy.voiceSeen.slice(n).map(v => v.k), last: window.__spy.voiceSeen.slice(-3).map(v => v.k), attrs: { sound: document.querySelector('[data-screen]')?.getAttribute('data-sound'), voice: document.querySelector('[data-screen]')?.getAttribute('data-voice'), ducked: document.querySelector('[data-screen]')?.getAttribute('data-ducked') } }), voiceBase);
  // No automatic restart or loop: stay on the panel.
  await sleep(2500);
  c.ok(`chapter ${ch + 1}: nothing restarts by itself (still on the result panel after 2.5 s)`, (await screenOf(p)) === 'result');
  const vAfter = (await audioSnapshot(p)).starts.filter(x => x.bus === 'voice').length;
  c.ok(`chapter ${ch + 1}: the result panel does not replay the death chain (no new voice start in 2.5 s; finale voice starts ${row.finaleVoiceStarts})`, vAfter === vResult, JSON.stringify({ vResult, vAfter, ...vTrail }));
  if (ch === 3) {
    await p.locator('[data-action=watch-defeat]').click();
    await waitScreen(p, 'cinematic');
    c.ok('Watch the town fall replays the soul-taken scene', (await p.locator('[data-scene]').getAttribute('data-scene')) === 'defeat');
    await sleep(500);
    await p.keyboard.press('Escape');
    await waitScreen(p, 'result');
    c.ok('Esc from the replay returns to the same result panel (no loop)', (await p.locator('[data-outcome]').first().getAttribute('data-outcome')) === 'lost');
  }
  // Retry: chapter 2 uses a held Enter to prove the guard; the others click.
  await sleep(450);
  const voiceStopAt = await p.evaluate(() => document.querySelector('[data-screen]')?.getAttribute('data-voice'));
  void voiceStopAt;
  if (ch === 1) {
    await p.keyboard.down('Enter'); for (let i = 0; i < 6; i++) { await sleep(60); await p.keyboard.down('Enter'); } await p.keyboard.up('Enter');
    await sleep(200);
    c.ok('chapter 2: a held Enter on Retry goes to the briefing and stops there (does not start the battle)', (await screenOf(p)) === 'briefing', await screenOf(p));
  } else {
    await p.locator('[data-action=retry]').click();
    await sleep(150);
  }
  await mark('afterRetry'+(ch+1));
  const am = await appAttrs(p);
  c.ok(`chapter ${ch + 1}: Retry goes straight to the Briefing (no cinematic) and cancels the defeat voice`, (await screenOf(p)) === 'briefing' && (await p.locator('[data-screen-name=briefing]').getAttribute('data-chapter')) === id && am.voice === '', JSON.stringify(am));
  if (ch === 0) {
    // v4: a repeat story loss in the same chapter skips the death finale (fast result). Real keys only.
    await sleep(450);
    await p.locator('[data-action=begin-battle]').click();
    await waitScreen(p, 'battle');
    const again = await loseBattle();
    const f2 = await waitFinale(p, 1500);
    await waitScreen(p, 'result', 8000).catch(() => undefined);
    c.ok('chapter 1: a repeat loss goes straight to the result (no second death finale)', f2 === null && (await screenOf(p)) === 'result' && (await p.locator('[data-screen-name=result]').getAttribute('data-outcome')) === 'lost', JSON.stringify({ again, finale: f2 }));
    await sleep(450);
    await p.locator('[data-action=retry]').click();
    await waitScreen(p, 'briefing');
  }
  if (ch === 3) break; // the Devil win and credits are covered by story-wins; this script is bounded in wall time
  // Win the retry so the journey continues.
  await sleep(450);
  await p.locator('[data-action=begin-battle]').click();
  await waitScreen(p, 'battle');
  const cuesPreWin = effectCues(await audioSnapshot(p));
  const r = await playBattle(p, { ...WIN_BOT[ch], seed: 40 + ch, maxMs: 420000, hintReadMs: 400 });
  const fin = await waitFinale(p, 3000);
  c.ok(`chapter ${ch + 1}: the won retry plays the boss finisher (kind finisher, outcome won), then Skip leads to the result`, fin?.kind === 'finisher' && fin.outcome === 'won' && (await passFinale(p, { how: 'click-skip' })).after === 'result', JSON.stringify(fin));
  await waitScreen(p, 'result', 8000).catch(() => undefined);
  const won = await p.locator('[data-screen-name=result]').getAttribute('data-outcome').catch(() => null);
  row.retryWon = won === 'won'; row.winKeys = r.keys;
  c.ok(`chapter ${ch + 1}: the retry can be won (${r.keys} keys)`, won === 'won', won ?? 'no result');
  c.ok(`chapter ${ch + 1}: the victory cue plays on the result panel`, effectCues(await audioSnapshot(p)) > cuesPreWin);
  log.push(row);
  console.log(JSON.stringify(row));
  if (won !== 'won') break;
  await sleep(450);
  await p.locator('[data-action=result-continue]').click();
  await waitScreen(p, 'cinematic');
  await enterThroughCinematic(p);
  const after = await screenOf(p);
  c.ok(`chapter ${ch + 1}: after the release scene the player is on ${ch === 3 ? 'the credits' : 'the map'}`, after === (ch === 3 ? 'credits' : 'map'), after);
}
void BOSS;
c.ok('no external requests', h.external.length === 0, h.external.join(','));
c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
console.log(trail.join('\n'));
c.ok('sound stayed on for the whole journey (only the player toggles it; an Enter meant for the game never hits the Sound button)', trail.every(t => t.split(':')[1] === 'on'), trail.filter(t => t.split(':')[1] !== 'on').slice(0, 3).join(' | ') || 'all on');
const failed = c.save({ log, trail });
await h.close();
process.exit(failed ? 1 : 0);
