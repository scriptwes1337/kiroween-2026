// v7 batch 4: every interactive tutorial lesson in real Chrome, played with real keys (qa/lib/bot.mjs reads the screen).
// Per lesson: lessons 1-9 and 11-14 are playable on arrival (action-first instruction, no Start); the five timed curse drills open
// frozen behind "Start curse challenge". Then the real action, the computed focus (needed regions sharp, the rest blurred, dashed
// outline on the target, arrows inside and not clipped), the success pausing on Esc, and the automatic advance with NO Enter.
// The memory lesson checks the early hide and a later peek (no duplicate action); the ultimate lesson has no still
// button; the boss lesson (14) is a demonstration: after Watch demonstration the Wayfarer plays the real power-up and types a real
// counterspell that meets Curtain Call in the lane, with no player cast.
import { readFileSync } from 'node:fs';
import { launch, Checks, shot, sleep, realWait, BASE, scrollReport } from './lib/chrome.mjs';
import { playBattle, readState, waitScreen } from './lib/bot.mjs';
import { focusFacts, instructionIssues, lessonPanelIssues, oldProfile, seedProfile, videoOf } from './lib/v7.mjs';

const c = new Checks('v7-tutorial', 520000);
const T0 = Date.now();
const ORDER = ['cast', 'typo', 'heal', 'long', 'counter', 'curse', 'curse-bones', 'curse-swarm', 'curse-mirror', 'curse-storm', 'memory', 'final', 'ultimate', 'boss'];
let h = null;
// What each lesson's panel must say on arrival (the first exact player action) and the example line it must show.
const ARRIVE = {
  cast: /Click a spell card or press 1, 2, or 3\./, typo: /Then watch the example/, heal: /WARD card or press \d/, long: /3 or more stars or press \d|most stars/,
  counter: /Click a (spell )?card or press 1, 2,? or 3/, memory: /Enter to reveal/, final: /Click a spell card or press 1, 2, or 3\./, ultimate: /Shift\+Enter/, boss: /Click a spell card or press 1, 2, or 3\./,
};
// Worked example beats (2-3 ordered chips: inputs, then their effect). The text is the chips' text in order.
const EXAMPLE = {
  cast: /Press 2.*Type its words.*launches/, heal: /WARD card.*Type its words.*Spirit goes up/, long: /3-star card.*longer phrase.*bigger hit/i, counter: /spell flies.*meets a rival spell.*weaker one breaks/i,
  curse: /ember.*e, m, b, e, r.*Curse broken/, 'curse-bones': /J K L.*J, then K, then L.*Curse broken/, 'curse-swarm': /moth, lamp.*moth, then lamp.*Swarm cleared/,
  'curse-mirror': /ember.*r, e, b, m, e.*Curse broken/, 'curse-storm': /Left, Up, Right.*Curse broken/, memory: /word shows.*it hides.*from memory/, final: /ward breaks.*seal exactly.*lands and wins/,
  ultimate: /Soulfire full.*Incoming spells clear.*wave is sent/, boss: /Curtain Call winds up.*3-star spell.*meet in the lane/,
};
const beatsOf = p => p.evaluate(() => [...document.querySelectorAll('[data-lesson-example] li')].map(li => ({ t: li.textContent, vis: li.getBoundingClientRect().width > 0 && getComputedStyle(li).visibility !== 'hidden' })));
// The live prompt each timed drill shows once it starts (the exact next action, from the live curse state).
const CURSE_LIVE = { curse: /Next letter/, 'curse-bones': /^Press [JKL] next/, 'curse-swarm': /ghost name/, 'curse-mirror': /backwards\. Next letter/, 'curse-storm': /arrow next/ };
const exampleOf = p => p.evaluate(() => document.querySelector('[data-lesson-example]')?.textContent ?? '');
// Narration is the shipped MiniMax recording played through the game's voice bus (data-voice = 'v7:tutorial-<key>', also
// recorded by the AudioSpy). content/tutorial-narration.json lists the delivered clips; with none, nothing may play and no
// replay control may show. Only a real run with delivered clips exercises the audible checks below.
const CLIPS = JSON.parse(readFileSync(new URL('../content/tutorial-narration.json', import.meta.url), 'utf8')).clips ?? {};
const HAS = Object.keys(CLIPS).length > 0;
const voiceNow = p => p.evaluate(() => document.querySelector('[data-voice]')?.getAttribute('data-voice') ?? '');
const voiceSeen = p => p.evaluate(() => (window.__spy?.voiceSeen ?? []).map(x => x.k));
const voiceIs = async (p, k, ms = 4000) => { try { await p.waitForFunction(v => document.querySelector('[data-voice]')?.getAttribute('data-voice') === v, `v7:tutorial-${k}`, { timeout: ms }); return true; } catch { return false; } };
const replayBox = p => p.evaluate(() => { const b = document.querySelector('[data-action=replay-narration]'); if (!b) return null; const r = b.getBoundingClientRect(); const f = document.querySelector('[data-lesson-panel]').getBoundingClientRect(); return { w: r.width, h: r.height, label: b.getAttribute('aria-label'), inside: r.left >= f.left && r.right <= f.right && r.top >= f.top - 0.5 && r.bottom <= f.bottom + 0.5 }; });
const phaseOf = p => p.evaluate(() => document.querySelector('[data-lesson]')?.getAttribute('data-lesson-phase'));
const lessonKey = p => p.evaluate(() => document.querySelector('[data-lesson]')?.getAttribute('data-lesson'));
const actionText = p => p.evaluate(() => document.querySelector('[data-lesson-action]')?.textContent ?? '');
const textOf = p => p.evaluate(() => document.querySelector('[data-lesson]')?.textContent ?? '');

/** Checks one focus sample: every wanted region sharp, every other top-level region blurred, a target outlined, arrows sound. */
function judge(f) {
  if (!f || !f.want) return 'no focus attributes';
  const want = f.want.split(' ');
  const errs = [];
  if (f.lesson !== 'none') errs.push(`the tutorial panel must stay sharp (${f.lesson})`);
  for (const [r, filter] of Object.entries(f.regions)) {
    if (r === 'footer') { if (filter !== 'none') errs.push('footer blurred'); continue; }
    const sharp = filter === 'none';
    if (want.includes(r) && !sharp) errs.push(`${r} should be sharp (${filter})`);
    if (!want.includes(r) && sharp) errs.push(`${r} should be blurred`);
  }
  if (!f.outlined.length) errs.push('nothing outlined');
  for (const a of f.arrows) if (!a.inside || a.clipped || !a.visible) errs.push(`arrow ${JSON.stringify(a)}`);
  return errs.join('; ');
}

try {
  h = await launch({ spy: true });
  const p = h.page;
  // A returning player who saw the opening and intro, tutorial not done (Play game resumes into the tutorial).
  await seedProfile(p, oldProfile({ seenScenes: ['opening', 'story-intro'] }, { muted: false, music: 0, effects: 20, voice: 60, typoAssist: false }), '?seed=7000');
  await p.locator('[data-action=sound]').click();
  await p.locator('[data-action=begin]').click();
  await waitScreen(p, 'training');
  const count = await p.evaluate(() => /Lesson 1 of (\d+)/.exec(document.querySelector('[data-lesson]')?.textContent ?? '')?.[1]);
  c.ok('the tutorial has the 14 interactive lessons (count read from the screen)', Number(count) === ORDER.length, count);

  for (let i = 0; i < ORDER.length; i++) {
    const key = ORDER[i];
    await p.waitForFunction(k => document.querySelector('[data-lesson]')?.getAttribute('data-lesson') === k, key, { timeout: 8000 });
    const timed = key.startsWith('curse');
    const frozenKey = timed || key === 'boss';   // opens frozen behind a labelled button
    const brief = await phaseOf(p);
    const stage0 = (await readState(p)).stage;
    const contain = { brief: await instructionIssues(p) };
    const startBtns = await p.locator('[data-action=lesson-start]').count();
    const startNote = {};
    if (!frozenKey) {
      // Playable at once: no Start button, an action-first instruction, focus already in the typing field.
      // A key held across the lesson change (auto-repeat) must not choose a card.
      await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', repeat: true, bubbles: true })));
      await sleep(120);
      const s0 = await readState(p);
      startNote.repeatIgnored = s0.stage === stage0;
      startNote.focus = await p.evaluate(() => document.activeElement?.hasAttribute('data-typing'));
      startNote.action = await actionText(p);
      startNote.example = await exampleOf(p);
      c.ok(`${i + 1} ${key}: set up and prompted on arrival (exact first action${EXAMPLE[key] ? ' and a labelled example' : ', live example follows'})`, ARRIVE[key].test(startNote.action) && (!EXAMPLE[key] || (/^Example:/.test(startNote.example) && EXAMPLE[key].test(startNote.example) && (await beatsOf(p)).length >= 2 && (await beatsOf(p)).length <= 3 && (await beatsOf(p)).every(x => x.vis))), JSON.stringify({ action: startNote.action, example: startNote.example }));
      c.ok(`${i + 1} ${key}: playable on arrival (no Start), action-first instruction, typing focused, a held key chooses nothing`, brief === 'practice' && startBtns === 0 && startNote.repeatIgnored && startNote.focus && /^(Click|Press|Your Soulfire)/.test(startNote.action) && (key !== 'cast' || /Click a spell card or press 1, 2, or 3\./.test(startNote.action)), JSON.stringify({ brief, startBtns, ...startNote }));
      if (key === 'cast') {
        const rb = await replayBox(p);
        if (!HAS || !CLIPS.cast) c.ok('1 cast: no recording delivered, so nothing plays and no replay control shows (no synthesized fallback)', !rb && !(await voiceSeen(p)).some(k => k.startsWith('v7:tutorial-')), JSON.stringify({ rb }));
        else {
          const heard = await voiceIs(p, 'cast');
          await p.keyboard.press('Escape'); await sleep(250);
          const cut = (await voiceNow(p)) === '';
          await p.locator('[data-action=resume]').click(); await sleep(250);
          const stageBefore = (await readState(p)).stage;
          await p.locator('[data-action=replay-narration]').click();
          const again = await voiceIs(p, 'cast');
          const after = await readState(p);
          const rb2 = await replayBox(p);
          c.ok('1 cast: the entry cue plays on arrival, Esc (pause) cuts it, and Replay instruction (44 px, named, inside the panel) plays it again without starting anything or needing Enter', heard && cut && again && rb2 && rb2.w >= 44 && rb2.h >= 44 && rb2.label === 'Replay instruction' && rb2.inside && after.stage === stageBefore && !after.lessonDone, JSON.stringify({ heard, cut, again, rb2, stageBefore, stage: after.stage }));
        }
      }
      // The first genuine card choice: lesson 1 by keyboard (1), lesson 2 by pointer. Selects once, focuses typing, names the words to type.
      if (key === 'cast' || key === 'typo') {
        if (key === 'cast') await p.keyboard.press('1'); else await p.locator('[data-card]').first().click();
        await sleep(250);
        const s2 = await readState(p);
        const foc = await p.evaluate(() => document.activeElement?.hasAttribute('data-typing'));
        const act2 = await actionText(p);
        c.ok(`${i + 1} ${key}: the first genuine ${key === 'cast' ? 'key 1' : 'card click'} selects the card once, focuses typing and shows a concrete typing instruction`, s2.stage === 'cast' && foc && s2.inc?.typed === '' && (key === 'cast' ? /Now type/.test(act2) : /Watch the example/.test(act2)), JSON.stringify({ stage: s2.stage, foc, typed: s2.inc?.typed, act2 }));
      }
    } else {
      // Timed drill: frozen brief with a prominently labelled button; the clock does not run while reading; keys do nothing.
      const snap = () => p.evaluate(() => (document.querySelector('[data-curse-timer]')?.textContent ?? '') + '|' + [...document.querySelectorAll('[data-packet]')].map(e => e.getAttribute('data-pos')).join(',') + '|' + (document.querySelector('[role=meter][aria-label="Rival casting"]')?.getAttribute('aria-valuenow') ?? ''));
      const onStart = () => p.evaluate(() => document.activeElement?.getAttribute('data-action') === 'lesson-start');
      const focusArrive = await onStart();
      const a = await snap(); await p.keyboard.press('a'); await realWait(900); const b2 = await snap();
      const focusAfterStray = await onStart();   // no forced focus: the Start button itself must still hold it before Enter
      const s0 = await readState(p);
      const label = await p.locator('[data-action=lesson-start]').innerText();
      const exTxt = await exampleOf(p);
      const exBeats = await beatsOf(p);
      c.ok(`${i + 1} ${key}: the frozen brief shows its labelled worked example (2-3 visible beats) before Start`, /^Example:/.test(exTxt) && EXAMPLE[key].test(exTxt) && exBeats.length >= 2 && exBeats.length <= 3 && exBeats.every(x => x.vis), JSON.stringify(exBeats));
      const wantLabel = key === 'boss' ? /Watch demonstration/ : /Start curse challenge/;
      if (key === 'boss') c.ok('14 boss: one clear task, the watch instruction', (await actionText(p)) === 'Watch the Wayfarer cast a spell to stop Curtain Call before it reaches you.', await actionText(p));
      c.ok(`${i + 1} ${key}: brief frozen before "${key === 'boss' ? 'Watch demonstration' : 'Start curse challenge'}" (${key === 'boss' ? 'rival meter and lane' : 'timer'} unchanged, stray key inert, the button keeps focus)`, brief === 'brief' && startBtns === 1 && wantLabel.test(label) && a === b2 && focusArrive && focusAfterStray && !s0.curse?.typed && !s0.lessonDone, JSON.stringify({ brief, label, a, b2, focusArrive, focusAfterStray, typed: s0.curse?.typed }));
    }
    if (timed && key === 'curse') {
      const rb = await replayBox(p);
      if (HAS && CLIPS.curse) {
        const heard = await voiceIs(p, 'curse');
        await p.locator('[data-action=replay-narration]').click();
        const again = await voiceIs(p, 'curse');
        const frozen = (await phaseOf(p)) === 'brief' && !(await p.evaluate(() => document.activeElement?.hasAttribute('data-typing')));
        // Focus returns to the preselected Start button (not left on Replay), so the next Enter is Start's native activation.
        const focusOnStart = await p.evaluate(() => document.activeElement?.getAttribute('data-action') === 'lesson-start');
        c.ok('6 curse: the frozen brief plays its recorded cue (audio live while the engine is frozen); Replay instruction does not start the drill and returns focus to Start curse challenge', heard && again && frozen && focusOnStart && rb && rb.w >= 44 && rb.h >= 44, JSON.stringify({ heard, again, frozen, focusOnStart, rb }));
      } else c.ok('6 curse: no recording, so no replay control in the frozen brief', !rb);
    }
    // Lesson 14: Watch demonstration (native Enter, guarded), then OBSERVE the Wayfarer play: nothing is pressed for the player.
    const demo = { steps: [], typedInWindup: 0, maxTyped: 0, facts: '', frozen: null, ignoredKey: null, ignoredClick: null, hitHold: false, meet: null, pair: null, notice: false, film: false };
    if (key === 'boss') {
      await realWait(450);
      await p.keyboard.press('Enter');
      await sleep(300);
      c.ok('14 boss: Watch demonstration (Enter on the focused button) starts the demonstration; no player cast is needed', (await phaseOf(p)) === 'practice' && (await p.locator('[data-lesson-demo-step]').count()) === 1, await phaseOf(p));
      if (HAS && CLIPS['boss-demo']) c.ok('14 boss: pressing Watch demonstration cancels the brief recording', !(await voiceNow(p)).startsWith('v7:tutorial-'), await voiceNow(p));
      const t0 = Date.now();
      while (Date.now() - t0 < 90000) {
        const o = await p.evaluate(() => {
          const d = document.querySelector('[data-lesson-demo-step]')?.getAttribute('data-lesson-demo-step') ?? null;
          const inc = document.querySelector('[data-region=cast] [data-typed], [data-typed][data-text]');
          const ult = document.querySelector('[data-rival-ult]')?.getAttribute('data-rival-ult') ?? null;
          const pk = [...document.querySelectorAll('[data-packet]')].map(e => ({ kind: e.getAttribute('data-packet'), from: e.getAttribute('data-from'), pos: Number(e.getAttribute('data-pos')) }));
          return { d, typed: inc?.getAttribute('data-typed') ?? '', ult, pk, hold: document.querySelector('[data-hold]')?.getAttribute('data-hold') ?? null, phase: document.querySelector('[data-lesson]')?.getAttribute('data-lesson-phase'), dialog: Boolean(document.querySelector('dialog[open]')) };
        });
        if (o.d && demo.steps[demo.steps.length - 1] !== o.d) demo.steps.push(o.d);
        if (o.ult === 'windup' && o.typed.length > demo.maxTyped) { demo.typedInWindup += o.typed.length - demo.maxTyped; }
        demo.maxTyped = o.ult === 'windup' ? Math.max(demo.maxTyped, o.typed.length) : 0;
        if (o.hold === 'ult-hit') demo.hitHold = true;
        if (o.hold === 'powerup' && !demo.notice) {
          demo.notice = true;
          demo.facts = await p.locator('[data-powerup-facts]').innerText().catch(() => '');
          const sn = () => p.evaluate(() => [...document.querySelectorAll('[data-packet]')].map(e => e.getAttribute('data-pos')).join(',') + '|' + document.querySelector('[role=meter][aria-label="Rival casting"]')?.getAttribute('aria-valuenow'));
          const a = await sn(); await realWait(900); const b = await sn();
          demo.frozen = a === b;
          await shot(p, 'v7b4-12-powerup-tutorial');
        }
        // While the Wayfarer waits for the windup (cards shown, nothing typed), a player key and a card click do nothing.
        if (o.d === 'wait' && demo.ignoredKey === null) {
          const before = (await readState(p)).stage;
          await p.keyboard.press('1'); await sleep(120);
          await p.locator('[data-card]').first().click({ force: true }).catch(() => undefined); await sleep(120);
          const after = await readState(p);
          demo.ignoredKey = before === 'choose' && after.stage === 'choose';
          demo.ignoredClick = demo.ignoredKey;
        }
        const ultP = o.pk.find(x => x.kind === 'ultimate' && x.from === 'b'); const mine = o.pk.find(x => x.from === 'a');
        if (ultP && mine) demo.pair = { ult: ultP.pos, mine: mine.pos };
        if (o.phase === 'done' || o.phase === 'failed') break;
        await sleep(40);
      }
      demo.meet = demo.pair ? (demo.pair.ult + demo.pair.mine) / 2 : null;
    }
    if (timed) {
      const startTimed = async () => {
        await realWait(450);
        await p.keyboard.press('Enter');   // native activation of the focused button
        await sleep(300);
      };
      await startTimed();
      if (HAS && CLIPS[key]) c.ok(`${i + 1} ${key}: pressing Start cancels the brief's recording`, !(await voiceNow(p)).startsWith('v7:tutorial-'), await voiceNow(p));
      const s1 = await readState(p);
      const focusAfterStart = await p.evaluate(() => document.activeElement?.hasAttribute('data-typing'));
      c.ok(`${i + 1} ${key}: Start curse challenge (Enter on the focused button) begins the drill, completes nothing, focus goes to typing`, (await phaseOf(p)) === 'practice' && !s1.lessonDone && focusAfterStart, JSON.stringify({ phase: await phaseOf(p), done: s1.lessonDone, focusAfterStart }));
      await p.waitForFunction(src => new RegExp(src).test(document.querySelector('[data-lesson-action]')?.textContent ?? ''), CURSE_LIVE[key].source, { timeout: 8000 }).catch(() => undefined);
      const liveTxt = await actionText(p);
      c.ok(`${i + 1} ${key}: once started, the live prompt names the next exact action for this curse`, CURSE_LIVE[key].test(liveTxt) && (await p.locator('[data-lesson-example]').count()) === 0, liveTxt);
      if (key === 'curse') {
        // Failure: let the timer run out. It stops with a specific hint and Try again; nothing retries by itself.
        await p.waitForFunction(() => document.querySelector('[data-lesson]')?.getAttribute('data-lesson-phase') === 'failed', null, { timeout: 45000 });
        const hint = await actionText(p);
        const tries = await p.locator('[data-action=lesson-retry]').count();
        await realWait(1800);
        const stillFailed = (await phaseOf(p)) === 'failed';
        c.ok('6 curse: a failed drill stops with a specific hint and Try again, and does not retry by itself', tries === 1 && stillFailed && /timer ran out/i.test(hint) && /Try again/.test(await p.locator('[data-action=lesson-retry]').innerText()), JSON.stringify({ tries, stillFailed, hint }));
        await p.locator('[data-action=lesson-retry]').click();
        await sleep(250);
        c.ok('6 curse: Try again reopens the drill on its frozen brief without replaying the incoming acknowledgement', (await phaseOf(p)) === 'brief' && (await lessonKey(p)) === 'curse' && (await p.locator('[data-lesson-ack]').count()) === 0, await phaseOf(p));
        await startTimed();
      }
    }

    contain.practice = [...(await instructionIssues(p)), ...(await lessonPanelIssues(p))];
    const samples = [];
    const sample = async tag => { const f = await focusFacts(p); const j = judge(f); samples.push({ tag, j, f }); };
    await sample('start');
    const opts = { wpm: 70, err: 0, seed: 40 + i, maxMs: 120000, stopWhen: s => s.lessonDone, hintReadMs: 450, ult: key === 'ultimate' };
    let shotted = false;
    const onTickBase = s => {
      if ((s.stage === 'cast' || s.stage === 'final') && s.inc && s.inc.typed.length === 2 && samples.length < 3) sample(`typing:${s.stage}`).catch(() => undefined);
      if (!shotted && ['cast', 'typo', 'counter', 'memory', 'boss'].includes(key) && ((key === 'memory' && s.stage === 'memory-study') || (key !== 'memory' && s.inc && s.inc.typed.length === 4))) { shotted = true; shot(p, `v7b4-10-tutorial-${key}`).catch(() => undefined); }
    };
    if (key === 'heal') opts.choose = s => s.cards.find(x => x.effect === 'ward') ?? s.cards[0];
    if (key === 'long') opts.choose = s => [...s.cards].sort((a, b) => b.dmg - a.dmg)[0];
    opts.onTick = onTickBase;
    // Typo: the GAME types a short correct prefix and then one wrong key (real engine intents). The player presses no key
    // until the wrong letter is visible and the prompt asks for Backspace; then the bot (as the player) repairs and finishes.
    const typo = { watchLabel: false, prefixes: [], wrong: '', demoAttr: [], promptAtWrong: '', done: false };
    if (key === 'typo') {
      opts.hook = async s => {
        if (typo.done || s.stage !== 'cast' || !s.inc) return false;
        const act = await actionText(p);
        const attr = await p.evaluate(() => document.querySelector('[data-lesson]')?.getAttribute('data-lesson-demo'));
        if (!typo.demoAttr.includes(attr)) typo.demoAttr.push(attr);
        if (/Watch the example/.test(act)) typo.watchLabel = true;
        if (!s.inc.wrong) { if (s.inc.typed && !typo.prefixes.includes(s.inc.typed)) typo.prefixes.push(s.inc.typed); await sleep(40); return true; }
        typo.wrong = s.inc.wrong;
        await p.waitForFunction(() => /Backspace/.test(document.querySelector('[data-lesson-action]')?.textContent ?? ''), null, { timeout: 2000 }).catch(() => undefined);
        typo.promptAtWrong = await actionText(p);
        await shot(p, 'v7b5-typo-example-wrong-letter').catch(() => undefined);
        await realWait(500);   // the player reads it; only now does the (player) bot press Backspace
        typo.done = true;
        return false;
      };
    }
    // Memory: Enter to reveal, Enter to hide early, Enter to peek, then type from memory. One action per Enter.
    const mem = { word: '', hid: false, peeked: false, hideCheck: null, notes: [], prompts: {} };
    if (key === 'memory') {
      opts.hook = async (s, { press }) => {
        const tag = s.stage === 'memory-study' ? (mem.peeked ? 'study2' : 'study1') : s.stage === 'memory-hidden' ? (mem.peeked ? 'hidden2' : 'hidden1') : s.stage;
        if (!mem.prompts[tag]) mem.prompts[tag] = await actionText(p);
        if (s.stage === 'memory-ready') { await realWait(450); await press('Enter'); await sleep(150); return true; }
        if (s.stage === 'memory-study') {
          if (s.mem?.word) mem.word = s.mem.word;
          if (!mem.hid) { await realWait(450); await press('Enter'); await sleep(300); mem.hid = true; mem.hideCheck = (await readState(p)).stage; return true; }
          await sleep(60); return true;
        }
        if (s.stage === 'memory-hidden' && !mem.peeked) { await realWait(450); await press('Enter'); await sleep(250); mem.peeked = true; mem.notes.push((await readState(p)).stage); return true; }
        if (s.stage === 'memory-hidden' && s.mem) {
          if (s.mem.wrong) await press('Backspace');
          else if (mem.word[s.mem.typed.length]) await press(mem.word[s.mem.typed.length]);
          await sleep(90); return true;
        }
        return false;
      };
    }
    const r = key === 'boss' ? { ended: (await readState(p)).lessonDone ? 'stopWhen' : 'not-countered' } : await playBattle(p, opts);
    // Success starts the automatic advance: Escape at once holds it (a pause cancels it) while the lesson is inspected.
    const done = await phaseOf(p);
    await sleep(60);
    const focusOnNext = await p.evaluate(() => document.activeElement?.getAttribute('data-action') === 'training-next');
    await p.keyboard.press('Escape');
    await sleep(200);
    const dlg = await p.evaluate(() => document.querySelector('dialog[open]')?.getAttribute('data-dialog') ?? null);
    await sample('end');
    c.ok(`${i + 1} ${key}: completed by the real action`, r.ended === 'stopWhen', r.ended);
    const typingSamples = samples.filter(x => x.tag.startsWith('typing'));
    const focusErr = samples.filter(x => x.tag !== 'end' && x.j).map(x => `${x.tag}: ${x.j}`);
    c.ok(`${i + 1} ${key}: computed focus keeps every needed region sharp, blurs the rest, outlines a target, arrows inside and unclipped`, focusErr.length === 0 && samples.length >= 1, focusErr.join(' || ') || samples.map(x => `${x.tag}:${x.f?.want}:${x.f?.target}`).join(' | '));
    // Sharpness is required in every lesson; the outline names the cast words and echo only where casting IS the action
    // (in a curse lesson the outline stays on the incoming curse in the lane).
    if (typingSamples.length) c.ok(`${i + 1} ${key}: while typing, the words and the typing feedback are sharp`, typingSamples.every(x => x.f?.regions.primary === 'none' && x.f?.regions.typing === 'none' && (key.startsWith('curse') || x.f.outlined.some(o => o === 'echo' || o === 'cast'))), typingSamples.map(x => JSON.stringify(x.f?.regions)).join(' | '));
    if (key === 'typo') c.ok('2 typo: the game visibly typed a correct prefix, then one real wrong letter (labelled "Watch the example") before any player key; the prompt then asked for Backspace', typo.watchLabel && typo.prefixes.length >= 1 && typo.wrong.length === 1 && typo.demoAttr.includes('watch') && /Backspace/.test(typo.promptAtWrong), JSON.stringify(typo));
    if (key === 'memory') c.ok('11 memory: the harness still takes the optional path: Enter hides the word early (one step, no instant peek), a later Enter peeks once', mem.hideCheck === 'memory-hidden' && mem.notes[0] === 'memory-study', JSON.stringify(mem));
    if (key === 'memory') {
      const pr = mem.prompts;
      c.ok('11 memory: the prompt follows the state (Enter reveals; Enter hides it now; once hidden recall leads and Peek is optional; a peek says to type once it closes), and nothing says Peek is required', /Enter to reveal/i.test(pr['memory-ready'] ?? '') && /Enter hides it now/i.test(pr.study1 ?? '') && /^Now type the word from memory\. Peek \(Enter\) is optional/i.test(pr.hidden1 ?? '') && /once it closes/i.test(pr.study2 ?? '') && /^Now type the word from memory\./i.test(pr.hidden2 ?? '') && !/practice|must|required/i.test(JSON.stringify(pr)), JSON.stringify(pr));
    }
    if (key === 'ultimate') {
      c.ok('13 ultimate: the Soulfire cut-in has no "Show still image" button', (await p.locator('[data-action=show-still], button:has-text("still image")').count()) === 0);
    }
    if (key === 'boss') {
      c.ok('14 boss: the demonstration showed the real power-up notice (facts, Curtain Call unlocked), frozen while read, then closed it itself', demo.notice && /Unlocks Curtain Call/.test(demo.facts) && demo.frozen === true, JSON.stringify({ facts: demo.facts, frozen: demo.frozen }));
      c.ok('14 boss: the panel names each demonstration step in order (weaken, notice, counter, release, clash)', ['weaken', 'notice', 'counter', 'release', 'clash'].every(k => demo.steps.includes(k)) && demo.steps.indexOf('notice') < demo.steps.indexOf('counter') && demo.steps.indexOf('counter') < demo.steps.indexOf('clash'), demo.steps.join(' > '));
      c.ok('14 boss: the engine typed the counterspell letter by letter during the real Curtain Call windup', demo.typedInWindup >= 8, String(demo.typedInWindup));
      c.ok('14 boss: player casting input is ignored during the demonstration (key 1 and a card click while it waits)', demo.ignoredKey === true && demo.ignoredClick === true, JSON.stringify({ k: demo.ignoredKey, c: demo.ignoredClick }));
      c.ok('14 boss: a true counter: the two spells met near the lane centre, Curtain Call never hit, and the plain outcome is shown', demo.meet !== null && Math.abs(demo.meet - 0.5) < 0.15 && !demo.hitHold && (await actionText(p)) === '\u2713 The demo spell stopped Curtain Call before it hit.' && /counters Curtain Call/.test((await readState(p)).strip + (await p.evaluate(() => document.body.innerText))), JSON.stringify({ meet: demo.meet, pair: demo.pair, hit: demo.hitHold, text: await actionText(p) }));
    }
    contain.done = await instructionIssues(p);
    const bad = Object.entries(contain).filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.join(', ')}`);
    c.ok(`${i + 1} ${key}: the instruction (brief, task, done) is fully visible in its own column, clear of the controls`, bad.length === 0, bad.join(' | '));
    // The hold comes from the text (3 s floor, longer for the last lesson). Paused, the lesson stays beyond that hold (checked for
    // the first and last lesson; others for 2 s). Then each lesson leaves a different way, exactly once: a plain Enter with focus
    // on the page (not a control), Enter on the focused Next button, a click on it, or (the fallback) the automatic advance.
    const holdMs = Number(await p.evaluate(() => document.querySelector('[data-lesson]')?.getAttribute('data-hold-ms') ?? 0));
    const big = await p.evaluate(() => { const b = document.querySelector('[data-action=training-next]'); if (!b) return null; const r = b.getBoundingClientRect(); const pr = document.querySelector('[data-lesson-panel]').getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), fs: parseFloat(getComputedStyle(b).fontSize), text: (b.textContent ?? '').replace(/\s+/g, ' ').trim(), inside: r.top >= pr.top - 0.5 && r.bottom <= pr.bottom + 0.5 && r.left >= 0 && r.right <= innerWidth + 0.5 }; });
    await realWait(i === 0 || i === ORDER.length - 1 ? holdMs + 500 : 2000);
    const heldKey = await lessonKey(p);
    if (i === ORDER.length - 1) { await shot(p, 'v7b4-14-tutorial-boss-done'); }
    await p.locator('[data-action=resume]').click();
    await sleep(250);
    const focusAfterResume = await p.evaluate(() => document.activeElement?.getAttribute('data-action') === 'training-next');
    const mode = ['enter-body', 'enter-native', 'click', 'auto'][i % 4];
    let afterRepeat = key;
    if (mode === 'enter-body') {
      await p.evaluate(() => document.activeElement?.blur());   // focus on the page, not on a control
      await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true })));   // a held key never navigates
      await sleep(100);
      afterRepeat = await lessonKey(p);
      await p.keyboard.press('Enter');
      if (i === 0) { await sleep(40); await p.keyboard.press('Enter'); }   // a second quick press must not skip a lesson
    } else if (mode === 'enter-native') await p.keyboard.press('Enter');
    else if (mode === 'click') await p.locator('[data-action=training-next]').click();
    const afterWait = i === ORDER.length - 1 ? 'map' : ORDER[i + 1];
    if (i === ORDER.length - 1) await waitScreen(p, 'map', holdMs + 6000); else await p.waitForFunction(k => document.querySelector('[data-lesson]')?.getAttribute('data-lesson') === k, afterWait, { timeout: holdMs + 6000 });
    await sleep(350);
    const next = i === ORDER.length - 1 ? await p.evaluate(() => document.querySelector('[data-screen]')?.getAttribute('data-screen')) : await lessonKey(p);
    let ack = '';
    if (i < ORDER.length - 1) {
      ack = await p.evaluate(() => document.querySelector('[data-lesson-ack]')?.textContent ?? '');
      if (i === 0) {
        // The acknowledgement stays readable beside the next action: still there after 5.5 s with no action taken, gone by ~7.5 s.
        await sleep(5500);
        if (!(await p.evaluate(() => Boolean(document.querySelector('[data-lesson-ack]'))))) ack += ' (gone before 6 s)';
        await sleep(2200);
        if (await p.evaluate(() => Boolean(document.querySelector('[data-lesson-ack]')))) ack += ' (still shown after 7.7 s)';
      }
    }
    const last = i === ORDER.length - 1;
    c.ok(`${i + 1} ${key}: success shows one large gold native "Enter ${last ? 'Return to map' : 'Next lesson'}" button in the panel, focused on success and after Resume, and holds >= 3 s (word-count based)`, big && big.h >= 52 && big.fs >= 20 && big.inside && big.text.includes('Enter') && big.text.includes(last ? 'Return to map' : 'Next lesson') && focusOnNext && focusAfterResume && holdMs >= (last ? 6000 : 3000), JSON.stringify({ holdMs, big, focusOnNext, focusAfterResume }));
    c.ok(`${i + 1} ${key}: success pauses the auto-advance (Esc); then it leaves exactly once by ${mode} to ${last ? 'the map' : ORDER[i + 1]}${i < ORDER.length - 1 ? ' and carries a short acknowledgement' : ''}`, done === 'done' && dlg === 'pause' && heldKey === key && afterRepeat === key && next === afterWait && (last || (ack.length > 3 && !/still shown|gone before/.test(ack))), JSON.stringify({ done, dlg, heldKey, afterRepeat, mode, next, ack }));
  }
  const sr = await scrollReport(p);
  c.ok('the tutorial ends on the map, no scroll at 1280x720', (await p.evaluate(() => document.querySelector('[data-screen]')?.getAttribute('data-screen'))) === 'map' && sr.docH <= sr.vh && sr.nested.length === 0, JSON.stringify(sr));
  const seen = (await voiceSeen(p)).filter(k => k.startsWith('v7:tutorial-'));
  const wanted = Object.keys(CLIPS);
  if (!HAS) c.ok('narration: no clips delivered, so no tutorial recording played', seen.length === 0, seen.join(','));
  else {
    c.ok('narration: every delivered lesson-entry clip played (timed curses and the lesson 14 demonstration in their frozen brief; the old boss cue never plays)', ORDER.map(k => (k === 'boss' ? 'boss-demo' : k)).filter(k => CLIPS[k]).every(k => seen.includes(`v7:tutorial-${k}`)) && !seen.includes('v7:tutorial-boss'), JSON.stringify({ seen, missing: ORDER.map(k => (k === 'boss' ? 'boss-demo' : k)).filter(k => CLIPS[k] && !seen.includes(`v7:tutorial-${k}`)) }));
    c.ok('narration: handoff clips play at their moments (typo Backspace after the typo entry; memory hide then the recall cue once hidden (Peek is optional and has no cue); the final seal) and only delivered keys ever play', (() => {
      const at = k => seen.indexOf(`v7:tutorial-${k}`);
      const ok = (k, after) => !CLIPS[k] || (at(k) >= 0 && (!after || at(k) > at(after)));
      return ok('typo-backspace', 'typo') && ok('memory-hide', 'memory') && ok('memory-type', 'memory-hide') && ok('final-seal', 'final') && seen.every(k => wanted.includes(k.replace('v7:tutorial-', '')));
    })(), JSON.stringify(seen));
    c.ok('narration: no per-key curse narration (each curse recording plays once, plus the retry of the first)', ['curse', 'curse-bones', 'curse-swarm', 'curse-mirror', 'curse-storm'].every(k => seen.filter(x => x === `v7:tutorial-${k}`).length <= (k === 'curse' ? 2 : 1)), JSON.stringify(seen));
  }
  c.ok('narration: the tutorial screen has no browser speech synthesis (MiniMax recordings only)', !/speechSynthesis|SpeechSynthesisUtterance/.test(readFileSync(new URL('../src/screens/TrainingScreen.tsx', import.meta.url), 'utf8')));
  c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
} catch (e) {
  c.ok('script ran without an exception', false, String(e?.stack ?? e).slice(0, 500));
} finally {
  await h?.close().catch(() => undefined);
}
const failed = c.save({ wallSeconds: Math.round((Date.now() - T0) / 1000) });
process.exit(failed ? 1 : 0);
