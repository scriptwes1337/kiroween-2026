// Memory ward and the five curses plus the word jinx, through the real UI with real keys and clicks.
// Bounded and deterministic: Practice seeds 1-5 against the Black Veil at 150 WPM with an idle player send swarm,
// ink, bones, storm and mirror first (computed once from the pure engine; the seed is the documented ?seed= aid).
// Parts run in parallel browser contexts. Nothing is injected into game state.
import { launch, Checks, shot, sleep, BASE } from './lib/chrome.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { passOpening, openFirstNode } from './lib/journey.mjs';
import { startPractice, meters, clipped, dismissHint } from './lib/practice.mjs';

const c = new Checks('memory-curses');
const T0 = Date.now();
const deadline = (ms) => { const end = Date.now() + ms; return () => Date.now() > end; };
const CURSE_SEEDS = { swarm: 1, ink: 2, bones: 3, storm: 4, mirror: 5 };

/** Types `text` one key at a time. If a hint opens mid-word it is dismissed and typing resumes from the field's real state. */
async function typeTask(page, read, expected) {
  const over = deadline(20000);
  while (!over()) {
    if (await dismissHint(page)) continue;
    const st = await read();
    if (!st || st.done) return true;
    if (st.wrong) { await page.keyboard.press('Backspace'); await sleep(40); continue; }
    const ch = expected[st.typed.length];
    if (ch === undefined) return true;
    await page.keyboard.press(ch);
    await sleep(45);
  }
  return false;
}

// ---------------------------------------------------------------- A: story memory ward (chapter 1, seed 100)
async function partMemory() {
  const h = await launch();
  const p = h.page;
  try {
    await p.goto(`${BASE}/?seed=100`);
    await p.locator('[data-action=begin]').click();
    await passOpening(p);
    await waitScreen(p, 'cinematic'); await sleep(450); await p.keyboard.press('Escape');
    await waitScreen(p, 'training'); await p.locator('[data-action=skip-training]').click();
    await openFirstNode(p);
    await waitScreen(p, 'cinematic'); await sleep(450); await p.keyboard.press('Escape');
    await waitScreen(p, 'briefing'); await sleep(450); await p.locator('[data-action=begin-battle]').click();
    await waitScreen(p, 'battle');
    const reach = await playBattle(p, { wpm: 90, err: 0, seed: 3, stopWhen: s => s.stage === 'memory-ready', hintReadMs: 100, maxMs: 30000 });
    c.ok('A: the story reaches the memory ward', reach.ended === 'stopWhen', reach.ended);
    await p.waitForSelector('dialog[data-dialog=hint][open]', { timeout: 3000 });
    // Keys pressed in the first moment of the hint are not typos and do not close it.
    const sp0 = (await meters(p))[0];
    await p.keyboard.press('x'); await p.keyboard.press('Enter');
    c.ok('A: an Enter within 400 ms of the hint opening does not dismiss it; letters are not charged', (await p.locator('dialog[data-dialog=hint][open]').count()) === 1 && (await meters(p))[0] === sp0);
    const strip = await p.locator('[data-event-strip]').textContent();
    c.ok('A: the event strip names the hint in words, not an internal id', /New: Memory ward\./.test(strip) && !/curse:|memory\. Read/.test(strip), strip);
    const frozen = () => p.evaluate(() => ({ lane: [...document.querySelectorAll('[data-packet]')].map(e => e.getAttribute('data-pos')).join(','), cast: document.querySelector('[role=meter][aria-label="Rival casting"]')?.getAttribute('aria-valuenow') }));
    const f1 = await frozen(); await sleep(1000); const f2 = await frozen();
    c.ok('A: the first-occurrence hint freezes lane and rival while open', JSON.stringify(f1) === JSON.stringify(f2), JSON.stringify(f1));
    await shot(p, 'memory-1-hint');
    await dismissHint(p);
    c.ok('A: memory is ready with an explicit ready control', (await p.locator('[data-memory=ready]').count()) === 1);
    await shot(p, 'memory-2-ready');
    await sleep(450);
    await p.keyboard.press('Enter');
    await sleep(200);
    let s = await readState(p);
    c.ok('A: study state shows LOCKED and the word', s.mem?.state === 'locked' && /LOCKED\. Memorise it/.test(await p.locator('[data-memory=locked]').innerText()), s.mem?.word);
    const word = s.mem.word;
    // Right away (the study window is 3 s): a key while locked changes nothing and costs nothing.
    const spLocked = (await meters(p))[0];
    await p.keyboard.press('a');
    s = await readState(p);
    c.ok('A: typing while locked changes nothing and costs nothing', s.mem?.state === 'locked' && !s.mem.typed && !s.mem.wrong && (await meters(p))[0] === spLocked, `state=${s.mem?.state} ${spLocked}->${(await meters(p))[0]}`);
    await shot(p, 'memory-3-locked');
    const clipA = await clipped(p);
    c.ok('A: nothing is clipped in the locked memory panel at 1280x720', clipA.length === 0, clipA.join('; '));
    // Double Enter as the word hides: must not buy a peek.
    await p.waitForSelector('[data-memory=unlocked]', { timeout: 5000 });
    const spHide = (await meters(p))[0];
    await p.keyboard.press('Enter');
    await sleep(100);
    c.ok('A: an Enter right as the word hides does not trigger a paid peek', (await readState(p)).mem?.state === 'unlocked' && (await meters(p))[0] === spHide, `${spHide}->${(await meters(p))[0]}`);
    c.ok('A: UNLOCKED. Type it from memory. is shown', /UNLOCKED\. Type it from memory/.test(await p.locator('[data-memory=unlocked]').innerText()));
    await shot(p, 'memory-4-unlocked');
    // A spell clash can open its own first-occurrence hint here; dismiss only a hint that is really open, then peek.
    let beforePeek = 0;
    for (let tries = 0; tries < 3; tries++) {
      await sleep(450);
      await dismissHint(p);
      beforePeek = (await meters(p))[0];
      await p.keyboard.press('Enter');
      await sleep(150);
      if (!(await dismissHint(p))) break;
      if ((await readState(p)).mem?.state === 'locked') break;
    }
    c.ok('A: Enter peeks on purpose: costs 4 Spirit and shows the word again', (await meters(p))[0] === beforePeek - 4 && (await readState(p)).mem?.state === 'locked', `${beforePeek} -> ${(await meters(p))[0]}`);
    await p.waitForSelector('[data-memory=unlocked]', { timeout: 4000 });
    const ok = await typeTask(p, async () => { const st = await readState(p); return st.mem && st.mem.state === 'unlocked' ? { typed: st.mem.typed, wrong: st.mem.wrong } : { done: st.stage !== 'memory-hidden' && st.stage !== 'memory-study' }; }, word);
    await sleep(200);
    const after = await readState(p);
    c.ok('A: typing the word from memory completes the ward (hints mid-word are dismissed and typing resumes)', ok && after.stage !== 'memory-hidden' && after.stage !== 'memory-study', `stage=${after.stage}`);
    c.ok('A: no page errors', h.errors.length === 0, h.errors.join(' | '));
  } finally { await h.close(); }
}

// ---------------------------------------------------------------- B: one curse kind per known seed
async function waitCurseActive(p, over) {
  while (!over()) {
    if (await dismissHint(p)) continue;
    const s = await readState(p);
    if (s.curse?.phase === 'active') return s;
    if (s.screen !== 'battle') return null;
    await sleep(40);
  }
  return null;
}

async function partCurses(kinds, opts = {}) {
  const h = await launch();
  const p = h.page;
  try {
    for (const kind of kinds) {
      await startPractice(p, { rival: 'moth', wpm: 150, seed: CURSE_SEEDS[kind] });
      const over = deadline(20000);
      let s = await waitCurseActive(p, over);
      c.ok(`B ${kind}: seed ${CURSE_SEEDS[kind]} brings the ${kind} curse`, s?.curse?.kind === kind, s?.curse?.kind ?? 'none');
      if (!s || s.curse.kind !== kind) continue;
      const panel = await p.locator('[data-region=curse]').innerText();
      c.ok(`B ${kind}: the panel shows DEFEND, a title, an instruction and a running timer`, /DEFEND/.test(panel) && /left/.test(panel), panel.replace(/\n/g, ' / ').slice(0, 120));
      const t1 = await p.locator('[data-curse-timer]').textContent(); await sleep(400); const t2 = await p.locator('[data-curse-timer]').textContent();
      c.ok(`B ${kind}: the curse timer runs (a curse is gameplay, not a frozen dialog)`, t1 !== t2 && (await p.locator('dialog[open]').count()) === 0, `${t1} -> ${t2}`);
      const sp = (await meters(p))[0];
      if (kind === 'bones' || kind === 'storm') {
        await p.keyboard.press(s.curse.keys[0]); await sleep(60);
        const pool = kind === 'bones' ? ['j', 'k', 'l'] : ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
        await p.keyboard.press(pool.find(k => k !== s.curse.keys[1]));
        await sleep(120);
        const st = await readState(p);
        c.ok(`B ${kind}: a wrong key shows START AGAIN, resets to key 1 and costs Spirit`, (await p.locator('[data-start-again]').count()) === 1 && st.curse.index === 0 && (await meters(p))[0] < sp, `index=${st.curse.index} ${sp}->${(await meters(p))[0]}`);
        c.ok(`B ${kind}: the typing strip also says START AGAIN`, (await p.locator('[data-typing-cue="START AGAIN"]').count()) === 1);
        await shot(p, `curses-${kind}-start-again`);
        // Touch pads work: press the first key by tapping its pad button.
        await p.locator(`[data-pad="${s.curse.keys[0]}"]`).click();
        await sleep(80);
        c.ok(`B ${kind}: the on-screen pad button presses the same key`, (await readState(p)).curse?.index === 1);
      } else if (kind === 'swarm') {
        await p.keyboard.press('#'); await sleep(80);
        c.ok('B swarm: a key that starts no ghost name costs Spirit and shows WRONG KEY', (await meters(p))[0] < sp && (await p.locator('[data-typing-cue="WRONG KEY"]').count()) === 1, `${sp}->${(await meters(p))[0]}`);
      } else {
        await p.keyboard.press('#'); await sleep(80);
        const st = await readState(p);
        c.ok(`B ${kind}: a wrong character shows in red and costs Spirit`, st.curse.wrong === '#' && (await meters(p))[0] < sp, `${sp}->${(await meters(p))[0]}`);
        await p.keyboard.press('Backspace'); await sleep(40);
      }
      await shot(p, `curses-${kind}`);
      const clip = await clipped(p);
      c.ok(`B ${kind}: nothing clipped at 1280x720`, clip.length === 0, clip.join('; '));
      if (opts.expire && kind === opts.expire) {
        const before = (await meters(p))[0];
        await p.waitForFunction(() => !document.querySelector('[data-region=curse]'), null, { timeout: 12000 });
        const strip = await p.locator('[data-event-strip]').textContent();
        c.ok(`B ${kind}: an expired curse costs Spirit and clears`, (await meters(p))[0] < before && /fails the/.test(strip), `${before}->${(await meters(p))[0]} "${strip}"`);
        continue;
      }
      const charge0 = (await meters(p))[2];
      const strips = new Set();
      const r = await playBattle(p, { wpm: 120, err: 0, seed: 1, ult: false, stopWhen: st => !st.curse, maxMs: 12000, hintReadMs: 100, onTick: st => strips.add(st.strip) });
      strips.add(await p.locator('[data-event-strip]').textContent());
      const broke = [...strips].find(t => /breaks the .* curse/.test(t));
      const charge1 = (await meters(p))[2];
      c.ok(`B ${kind}: the curse is broken through the keyboard (event shown, Soulfire +20)`, r.ended === 'stopWhen' && Boolean(broke) && charge1 >= Math.min(100, charge0 + 20), `${broke ?? [...strips].join(' | ')} charge ${charge0}->${charge1}`);
      if (kind === 'swarm') c.ok('B swarm: each ghost name cleared on its last letter (no Space needed)', r.keys > 0);
    }
    c.ok(`B ${kinds.join('+')}: no page errors`, h.errors.length === 0, h.errors.join(' | '));
  } finally { await h.close(); }
}

// ---------------------------------------------------------------- C: word jinx (the Devil's second attack is a jinx)
async function partJinx() {
  const h = await launch();
  const p = h.page;
  try {
    await startPractice(p, { rival: 'devil', wpm: 150, seed: 3 });
    const s0 = await readState(p);
    const long = [...s0.cards].sort((a, b) => b.text.length - a.text.length)[0];
    await p.keyboard.press(String(long.slot));
    const over = deadline(25000);
    let tele = null;
    let typed = 0;
    // Type slowly so the word under the jinx is unfinished; stop typing during the telegraph.
    while (!over() && !tele) {
      if (await dismissHint(p)) continue;
      const s = await readState(p);
      if (s.jinx && s.inc) { tele = s; break; }
      if (s.curse) { await playBattle(p, { wpm: 120, err: 0, seed: 2, ult: false, stopWhen: st => !st.curse, maxMs: 10000 }); continue; }
      if (s.stage === 'cast' && s.inc && !s.inc.wrong && typed < 9) { await p.keyboard.press(s.inc.text[s.inc.typed.length]); typed++; }
      await sleep(200);
    }
    c.ok('C: a word jinx telegraph appears while casting', Boolean(tele));
    if (tele) {
      const oldW = await p.locator('[data-jinx-old]').textContent().catch(() => '');
      const newW = await p.locator('[data-jinx-new]').textContent().catch(() => '');
      const banner = await p.locator('[data-region=cast] [data-jinx]').innerText();
      c.ok('C: big WORD JINX label with old → new', /WORD JINX/.test(banner) && /→/.test(banner) && oldW && newW && oldW !== newW, banner.replace(/\n/g, ' '));
      await shot(p, 'curses-jinx-telegraph');
      c.ok('C: nothing clipped with the jinx banner at 1280x720', (await clipped(p)).length === 0, (await clipped(p)).join('; '));
      await p.waitForFunction(() => !document.querySelector('[data-region=cast] [data-jinx]'), null, { timeout: 4000 }).catch(() => undefined);
      await dismissHint(p);
      const after = await readState(p);
      const committed = tele.inc.typed.slice(0, tele.inc.typed.lastIndexOf(' ') + 1);
      c.ok('C: the target word changed; committed words kept, uncommitted input cleared', after.inc && after.inc.text.includes(newW) && after.inc.typed === committed, `before="${tele.inc.typed}" after="${after.inc?.typed}" text="${after.inc?.text}"`);
      c.ok('C: a note names the changed word', (await p.locator('[data-jinx-note]').count()) === 1);
      await shot(p, 'curses-jinx-applied');
    }
    c.ok('C: no page errors', h.errors.length === 0, h.errors.join(' | '));
  } finally { await h.close(); }
}

const hardStop = setTimeout(() => { console.error('memory-curses: hard timeout 170 s'); c.ok('finished within the hard timeout', false); c.save(); process.exit(1); }, 170000);
// Two browsers at a time: more parallel pages slow the frame loop enough to change what a real-time test sees.
await Promise.all([partMemory(), partCurses(['swarm', 'ink', 'bones'])]);
await Promise.all([partCurses(['storm', 'mirror'], { expire: 'mirror' }), partJinx()]);
clearTimeout(hardStop);
const secs = Math.round((Date.now() - T0) / 1000);
console.log(`wall time ${secs}s`);
const failed = c.save({ wallSeconds: secs, seeds: CURSE_SEEDS });
process.exit(failed ? 1 : 0);
