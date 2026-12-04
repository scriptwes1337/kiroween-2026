// A keyboard bot for QA. It reads only what a player can read on the screen (visible text and the data-* attributes
// that mirror it) and presses real keys through Chrome. It never edits game state. Typing speed and mistake rate are
// parameters, so a run is a software run, not a human result.
import { sleep } from './chrome.mjs';

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const READ = () => {
  const q = s => document.querySelector(s);
  const app = q('[data-screen]');
  const screen = app?.getAttribute('data-screen') ?? '';
  const dlg = q('dialog[open]');
  const spirit = Number(q('[data-region=hud] [role=meter]')?.getAttribute('aria-valuenow') ?? 0);
  const battle = q('[data-battle]');
  const inc = q('p[data-text]');
  const curse = q('[data-region=curse]');
  const mem = q('[data-region=memory]');
  const ult = q('button[data-action=ultimate]');
  return {
    screen, dialog: dlg?.getAttribute('data-dialog') ?? null,
    phase: battle?.getAttribute('data-phase') ?? null, stage: battle?.getAttribute('data-stage') ?? null, spirit,
    cards: [...document.querySelectorAll('[data-card]')].map(b => ({ slot: Number(b.getAttribute('data-slot')), effect: b.getAttribute('data-effect'), text: b.getAttribute('data-text'), dmg: Number(b.getAttribute('data-damage') ?? /(\d+) damage/.exec(b.getAttribute('aria-label') ?? '')?.[1] ?? 0) })),
    inc: inc ? { text: inc.getAttribute('data-text'), typed: inc.getAttribute('data-typed'), wrong: inc.getAttribute('data-wrong') } : null,
    curse: curse ? {
      kind: curse.getAttribute('data-curse'), phase: curse.getAttribute('data-phase'), typed: curse.getAttribute('data-typed'), wrong: curse.getAttribute('data-wrong'),
      word: q('[data-curse-word]')?.getAttribute('data-curse-word') ?? null, keys: q('[data-curse-keys]')?.getAttribute('data-curse-keys')?.split(',') ?? null,
      index: Number(curse.getAttribute('data-index') ?? 0), ghosts: [...document.querySelectorAll('[data-ghost]')].map(g => ({ n: g.getAttribute('data-ghost'), done: (g.textContent ?? '').includes('✔') })),
    } : null,
    mem: mem ? { state: mem.getAttribute('data-memory'), word: q('[data-memory-word]')?.getAttribute('data-memory-word') ?? null, typed: mem.getAttribute('data-typed'), wrong: mem.getAttribute('data-wrong') } : null,
    lesson: q('[data-lesson]')?.getAttribute('data-lesson') ?? null, lessonDone: q('[data-lesson]')?.getAttribute('data-done') === 'true',
    ultReady: Boolean(ult && !ult.disabled), jinx: Boolean(q('[data-jinx]')),
    // v7: a rival power-up or a landed enemy ultimate holds the battle until Continue (Enter after 400 ms, or a click).
    hold: q('[data-hold]')?.getAttribute('data-hold') ?? null,
    strip: q('[data-event-strip]')?.textContent ?? '',
    // v4: a story battle ends in the finale (finisher = won, death = lost) before the result; read it, never act on it here.
    // See qa/lib/finisher.mjs for the contract. outcome comes from the finale (data-outcome, else its kind) or the result.
    finale: (() => { const f = q('section[data-screen-name="finale"]'); return f ? { kind: f.getAttribute('data-finale-kind'), outcome: f.getAttribute('data-outcome') ?? ({ finisher: 'won', 'duel-won': 'won', death: 'lost', 'duel-lost': 'lost' })[f.getAttribute('data-finale-kind')] ?? null, ended: f.getAttribute('data-ended') === 'true' } : null; })(),
    outcome: q('section[data-screen-name="finale"]')
      ? (q('section[data-screen-name="finale"]').getAttribute('data-outcome') ?? ({ finisher: 'won', 'duel-won': 'won', death: 'lost', 'duel-lost': 'lost' })[q('section[data-screen-name="finale"]').getAttribute('data-finale-kind')] ?? null)
      : q('[data-screen-name=result]')?.getAttribute('data-outcome') ?? null,
  };
};
export const readState = page => page.evaluate(READ);

/**
 * Plays the current battle with real key presses until the screen changes or the time runs out.
 * opts: wpm, err (probability a key is wrong), seed, healBelow, ult (bool), log(fn), onTick(state), stopWhen(state)
 */
export async function playBattle(page, opts = {}) {
  const wpm = opts.wpm ?? 80;
  const err = opts.err ?? 0.02;
  const rand = rng(opts.seed ?? 1);
  const gap = 60000 / (wpm * 5);
  const healBelow = opts.healBelow ?? 45;
  const t0 = Date.now();
  const maxMs = opts.maxMs ?? 600000;
  let memWord = '';
  let reactAt = 0;
  let lastKey = '';
  const stats = { keys: 0, wrongKeys: 0, hints: [], chosen: [], curses: new Set(), ults: 0, memories: 0, holds: [] };
  const press = async k => { await page.keyboard.press(k); stats.keys++; };
  const typeOne = async (want, pool = 'qzxwv') => {
    if (rand() < err) { const w = [...pool].filter(c => c !== want)[Math.floor(rand() * (pool.length - 1))]; await press(w); stats.wrongKeys++; }
    else await press(want);
    await sleep(gap);
  };
  while (Date.now() - t0 < maxMs) {
    const s = await readState(page);
    opts.onTick?.(s);
    if (opts.stopWhen?.(s)) return { ...stats, ended: 'stopWhen', state: s };
    // v7: a duel battle lives inside the 'duel' screen; opts.screens lets a duel suite use the same player.
    if (!(opts.screens ?? ['battle', 'training']).includes(s.screen) || (s.screen === 'duel' && !s.phase)) return { ...stats, ended: s.screen, state: s };
    if (s.dialog === 'hint') {
      stats.hints.push(await page.locator('[data-hint-text]').textContent());
      await sleep(opts.hintReadMs ?? 450);
      await page.locator('[data-action=hint-ok]').click();
      await sleep(60); continue;
    }
    if (s.dialog) { await sleep(100); continue; }
    // v7: read the power-up or hit film, then Continue explicitly (a reader's pause, past the 400 ms key guard).
    if (s.hold) {
      if (opts.onHold && await opts.onHold(s, { page })) continue;
      stats.holds.push(s.hold);
      await sleep(opts.holdReadMs ?? 500);
      await page.keyboard.press('Enter');
      await sleep(80); continue;
    }
    if (s.phase !== 'playing') { await sleep(40); continue; }
    if (opts.hook && await opts.hook(s, { press, page })) continue;
    if (opts.ult !== false && s.ultReady && s.stage !== 'memory-ready' && s.stage !== 'memory-study' && !s.curse) {
      await page.keyboard.press('Shift+Enter'); stats.ults++; await sleep(150); continue;
    }
    if (s.curse) {
      const c = s.curse;
      stats.curses.add(c.kind);
      if (c.phase !== 'active') { await sleep(40); continue; }
      if (c.wrong) { await press('Backspace'); await sleep(gap); continue; }
      if (c.kind === 'ink') await typeOne(c.word[c.typed.length]);
      else if (c.kind === 'mirror') await typeOne([...c.word].reverse().join('')[c.typed.length]);
      else if (c.kind === 'bones') await typeOne(c.keys[c.index], 'jkl');
      else if (c.kind === 'storm') {
        const k = c.keys[c.index]; if (rand() < err) { await press('ArrowUp'); } else await press(k); stats.keys++; await sleep(gap);
      } else {
        const open = c.ghosts.filter(g => !g.done);
        const tgt = open.find(g => g.n.startsWith(c.typed)) ?? open[0];
        if (!tgt) { await sleep(30); continue; }
        if (!tgt.n.startsWith(c.typed)) { await press('Backspace'); await sleep(gap); continue; }
        await typeOne(tgt.n[c.typed.length]);
      }
      continue;
    }
    if (s.stage === 'choose') {
      if (reactAt === 0) reactAt = Date.now() + (opts.reactMs ?? 350);
      if (Date.now() < reactAt) { await sleep(30); continue; }
      reactAt = 0;
      const ward = s.cards.find(c => c.effect === 'ward');
      const strikes = s.cards.filter(c => c.effect === 'damage').sort((a, b) => b.dmg - a.dmg);
      const pick = opts.choose ? opts.choose(s) : (s.spirit <= healBelow && ward ? ward : strikes[0] ?? s.cards[0]);
      stats.chosen.push(pick.effect);
      await press(String(pick.slot)); await sleep(gap); continue;
    }
    if (s.stage === 'memory-ready') { await sleep(opts.reactMs ?? 350); await press('Enter'); stats.memories++; await sleep(100); continue; }
    if (s.stage === 'memory-study') { if (s.mem?.word) memWord = s.mem.word; await sleep(40); continue; }
    if (s.stage === 'memory-hidden' && s.mem) {
      if (s.mem.wrong) { await press('Backspace'); await sleep(gap); continue; }
      const ch = memWord[s.mem.typed.length];
      if (ch) await typeOne(ch);
      continue;
    }
    if ((s.stage === 'cast' || s.stage === 'final') && s.inc) {
      if (s.inc.wrong) { await press('Backspace'); await sleep(gap); continue; }
      const ch = s.inc.text[s.inc.typed.length];
      if (ch === undefined) { await sleep(30); continue; }
      lastKey = ch;
      await typeOne(ch);
      continue;
    }
    void lastKey;
    await sleep(40);
  }
  return { ...stats, ended: 'timeout' };
}

export async function waitScreen(page, name, timeout = 15000) {
  await page.waitForFunction(n => document.querySelector('[data-screen]')?.getAttribute('data-screen') === n, name, { timeout });
}
