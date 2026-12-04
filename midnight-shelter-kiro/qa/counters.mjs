// Mid-air counters and the final arrival, through real key presses in Practice (fixed public ?seed=, a documented test aid).
// The page runs on Playwright's virtual clock: every wait jumps page time forward (it also keeps flowing in real time), so
// battles run fast in wall time, while the only input is still real keys and clicks. Nothing reads or edits engine state; the lane is read
// from the visible packet labels ("▶ 6", "◀ 8 · 1.2s") and the HUD meters.
//
// A countered *final seal* that needs a recast cannot be produced by real play in Story or Practice: any two opposing
// packets in flight always meet (engine/lane.ts), and the rival stops launching once its ward breaks (battle.ts botPressure),
// so no rival packet can still be flying when the seal launches. Part C checks that this premise holds in the UI and records
// the recast as reachable only in a duel (qa/duel.mjs, duel owner) and in tests/engine-final.test.ts.
import { launch, Checks, shot, sleep, useVirtualClock } from './lib/chrome.mjs';
import { playBattle, readState } from './lib/bot.mjs';
import { startPractice, meters } from './lib/practice.mjs';

const c = new Checks('counters', 90000);
const notReached = [];
const h = await launch();
const p = h.page;
await useVirtualClock(p);

const lane = () => p.evaluate(() => [...document.querySelectorAll('[data-packet]')].map(e => ({ from: e.getAttribute('data-from'), kind: e.getAttribute('data-packet'), pos: Number(e.getAttribute('data-pos')), dmg: Number(/(\d+)/.exec(e.textContent.replace(/·.*$/, ''))?.[1] ?? NaN), label: e.textContent.trim() })));
const spirits = async () => { const m = await meters(p); return { me: m[0], foe: m[3] }; };
// Lane, Spirit and the clash marker read in ONE evaluate, so an arrival cannot fall between two reads.
const frame = () => p.evaluate(() => {
  const m = [...document.querySelectorAll('[data-region=hud] [role=meter]')].map(x => Number(x.getAttribute('aria-valuenow')));
  const lane = [...document.querySelectorAll('[data-packet]')].map(e => ({ from: e.getAttribute('data-from'), kind: e.getAttribute('data-packet'), pos: Number(e.getAttribute('data-pos')), dmg: Number(/(\d+)/.exec(e.textContent.replace(/·.*$/, ''))?.[1] ?? NaN), label: e.textContent.trim() }));
  return { lane, sp: { me: m[0], foe: m[3] }, clash: document.querySelector('[data-region=lane]')?.getAttribute('data-clash') ?? null };
});
const dismissHint = async () => { if ((await readState(p)).dialog === 'hint') { await sleep(450); await p.locator('[data-action=hint-ok]').click(); await sleep(50); return true; } return false; };
const typeAllBut = async (text, keep = 1) => { for (const ch of text.slice(0, text.length - keep)) { await p.keyboard.press(ch); await sleep(40); } };

/**
 * Picks a card by damage, types all but its last letter, waits for an incoming rival packet at `atPos`, then presses
 * the last letter. Returns a trace sampled every 50 ms of page time until both packets are gone.
 */
async function counterRound(pickFn, atPos) {
  let s = await readState(p);
  const card = pickFn(s.cards.filter(x => x.effect === 'damage'));
  await p.keyboard.press(String(card.slot));
  await sleep(60);
  await typeAllBut(card.text);
  // Wait (page time) for the rival's next damage packet to reach the chosen position.
  let incoming = null;
  for (let i = 0; i < 400 && !incoming; i++) { await sleep(25); await dismissHint(); incoming = (await lane()).find(x => x.from === 'b' && x.kind === 'damage' && x.pos <= atPos); }
  const before = await spirits();
  await p.keyboard.press(card.text.at(-1));
  const trace = [];
  let hint = false; let memoryStarted = false; let memoryWord = '';
  for (let i = 0; i < 240; i++) {
    await sleep(50);
    const st = await readState(p);
    // Finishing a card can move the script to the memory ward. In 'memory-ready' the engine freezes the lane and the rival until the
    // player presses Enter (REQ-BAT-09), so a player starts the study with Enter; the packets then fly on and the trace continues.
    if (!st.dialog && st.stage === 'memory-ready') { await p.keyboard.press('Enter'); memoryStarted = true; trace.push({ t: i * 50, memoryStarted: true }); continue; }
    if (st.dialog === 'hint') {
      // The first counter opens a one-time hint; the clocks must be frozen while it is open.
      const l1 = await lane(); await sleep(600); const l2 = await lane();
      trace.push({ t: i * 50, hintFrozen: JSON.stringify(l1) === JSON.stringify(l2) });
      hint = true; await dismissHint(); continue;
    }
    if (st.stage === 'memory-study' && st.mem?.word) memoryWord = st.mem.word; // the word as shown on screen during the study
    trace.push({ t: i * 50, ...(await frame()), strip: st.strip });
    if (i > 4 && trace.at(-1).lane.length === 0) break;
  }
  // If the memory ward was started, finish it with real keys (the word that was shown) so the battle continues normally.
  if (memoryStarted) {
    for (let i = 0; i < 100; i++) { const st = await readState(p); if (st.stage === 'memory-study' && st.mem?.word) memoryWord = st.mem.word; if (st.stage !== 'memory-study') break; await sleep(50); }
    for (let i = 0; i < 40; i++) {
      await dismissHint();
      const st = await readState(p);
      if (st.stage !== 'memory-hidden' || !st.mem || st.curse) break;
      if (st.mem.wrong) { await p.keyboard.press('Backspace'); await sleep(40); continue; }
      const ch = memoryWord[st.mem.typed.length]; if (!ch) break;
      await p.keyboard.press(ch); await sleep(40);
    }
  }
  return { card, incoming, before, trace, hint, memoryStarted, after: await spirits() };
}

// ---------------------------------------------------------------- A: a weak spell is countered, the rival spell carries on weakened
await startPractice(p, { rival: 'miso', wpm: 60, seed: 11 });
await dismissHint();
const A = await counterRound(ds => [...ds].sort((x, y) => x.dmg - y.dmg)[0], 0.75);
const aMine = A.card.dmg; const aTheirs = A.incoming?.dmg;
const aClash = A.trace.find(t => t.clash);
const aSurvivor = A.trace.filter(t => t.lane).map(t => t.lane.find(x => x.from === 'b' && x.kind === 'damage')).filter(Boolean);
c.ok('A: a rival damage packet was in flight when my spell launched', !!A.incoming, JSON.stringify(A.incoming));
// The first clash also opens the one-time 'Spells clash' hint, whose event replaces the strip text, so the lane's CLASH
// marker is the visible proof here; part B (hint already seen) checks the strip sentence.
c.ok(`A: my ${aMine}-damage spell and the rival's ${aTheirs} met in mid-air (CLASH marker shown in the lane)`, !!aClash, aClash ? `clash id ${aClash.clash}` : 'no clash');
c.ok('A: the first counter opened its one-time hint with every clock frozen', A.hint && A.trace.some(t => t.hintFrozen === true));
if (aTheirs > aMine) {
  c.ok(`A: the rival spell carries on weakened to ${aTheirs - aMine} (label changes in flight)`, aSurvivor.some(x => x.dmg === aTheirs - aMine), aSurvivor.map(x => x.label).slice(-3).join(' | '));
  c.ok(`A: on arrival I lose exactly ${aTheirs - aMine} Spirit, not ${aTheirs}; the rival loses none`, A.before.me - A.after.me === aTheirs - aMine && A.after.foe === A.before.foe, JSON.stringify({ before: A.before, after: A.after }));
} else notReached.push(`A: the cheapest card (${aMine}) was not weaker than the rival packet (${aTheirs}); weak-loses case not shown`);
const aNoEarly = A.trace.filter(t => t.sp && t.lane?.length).every(t => t.sp.me === A.before.me && t.sp.foe === A.before.foe);
c.ok('A: no Spirit changes while any packet is still in flight (impact only on arrival)', aNoEarly);
await shot(p, 'counters-A-after');

// ---------------------------------------------------------------- B: a strong spell survives the clash and lands weakened
await sleep(300);
let s = await readState(p);
for (let i = 0; i < 40 && s.stage !== 'choose'; i++) { await sleep(100); await dismissHint(); s = await readState(p); }
const B = await counterRound(ds => [...ds].sort((x, y) => y.dmg - x.dmg)[0], 0.8);
const bMine = B.card.dmg; const bTheirs = B.incoming?.dmg;
const bClash = B.trace.find(t => t.clash);
if (B.incoming && bMine > bTheirs) {
  const mineAfter = B.trace.filter(t => t.lane).map(t => t.lane.find(x => x.from === 'a')).filter(Boolean);
  c.ok('B: the event strip names the mid-air collision', /collide in mid-air/i.test(B.trace.map(t => t.strip ?? '').join(' ')), B.trace.map(t => t.strip).filter(Boolean).find(x => /collide/i.test(x)) ?? B.trace.at(-1)?.strip);
  c.ok(`B: my ${bMine}-damage spell counters the rival's ${bTheirs} and carries on as ${bMine - bTheirs}`, !!bClash && mineAfter.some(x => x.dmg === bMine - bTheirs), mineAfter.map(x => x.label).slice(-3).join(' | '));
  c.ok(`B: the rival loses exactly ${bMine - bTheirs} Spirit on arrival and I lose none`, B.before.foe - B.after.foe === bMine - bTheirs && B.after.me === B.before.me, JSON.stringify({ before: B.before, after: B.after }));
  c.ok('B: the rival packet vanished at the clash and never arrived', !B.trace.slice(B.trace.indexOf(bClash) + 1).some(t => t.lane?.some(x => x.from === 'b' && x.kind === 'damage' && x.dmg === bTheirs)));
} else notReached.push(`B: strong-wins case not set up (mine ${bMine}, theirs ${bTheirs ?? 'none'})`);
const bNoEarly = B.trace.filter(t => t.sp && t.lane?.length).every(t => t.sp.me === B.before.me && t.sp.foe === B.before.foe);
c.ok('B: no Spirit changes while packets are in flight', bNoEarly);

// ---------------------------------------------------------------- C: ward break, final seal, impact only on arrival
const r = await playBattle(p, { wpm: 120, err: 0, seed: 21, maxMs: 40000, hintReadMs: 450, ult: false, stopWhen: st => st.stage === 'final' });
c.ok('C: the bot brings the rival to zero Spirit and the final seal opens', r.ended === 'stopWhen', `ended=${r.ended}`);
await dismissHint();
const hudWard = await p.locator('[data-region=hud]').innerText();
c.ok('C: the HUD says the ward is broken and the seal must be cast', /Ward broken: cast the seal/.test(hudWard));
const laneAtBreak = await lane();
c.ok('C (premise of the solo limit): no rival packet is in flight once the ward is broken', !laneAtBreak.some(x => x.from === 'b'), JSON.stringify(laneAtBreak));
s = await readState(p);
const sealText = s.inc?.text ?? '';
await typeAllBut(sealText, 0);
const flight = [];
let rivalLaunched = false;
for (let i = 0; i < 100; i++) {
  await sleep(50);
  const l = await lane();
  const scr = (await readState(p)).screen;
  if (l.some(x => x.from === 'b')) rivalLaunched = true;
  flight.push({ seal: l.find(x => x.from === 'a' && /SEAL/.test(x.label))?.pos ?? null, screen: scr });
  if (scr !== 'battle') break;
}
const inAir = flight.filter(x => x.seal !== null);
c.ok('C: the seal visibly travels the lane', inAir.length >= 10 && inAir.at(-1).seal > inAir[0].seal + 0.5, `${inAir.length} samples, ${inAir[0]?.seal} -> ${inAir.at(-1)?.seal}`);
c.ok('C: the battle is still on while the seal is in flight (no win before arrival)', inAir.every(x => x.screen === 'battle'));
c.ok('C: the rival launches nothing after its ward breaks', !rivalLaunched);
await p.waitForSelector('[data-outcome]', { timeout: 5000 }).catch(() => undefined);
c.ok('C: the seal arrives and the practice is won', (await p.locator('[data-outcome]').first().getAttribute('data-outcome').catch(() => null)) === 'won');
await shot(p, 'counters-C-won');
notReached.push('Final seal countered then recast: not reachable by real input in Story/Practice (see header). Covered only by tests/engine-final.test.ts and, for real play, by a duel.');

c.ok('no external requests', h.external.length === 0, h.external.join(','));
c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
for (const n of notReached) console.log(`NOT REACHED  ${n}`);
const failed = c.save({ notReached, A: { card: A.card, incoming: A.incoming, before: A.before, after: A.after }, B: { card: B.card, incoming: B.incoming, before: B.before, after: B.after } });
await h.close();
process.exit(failed ? 1 : 0);
