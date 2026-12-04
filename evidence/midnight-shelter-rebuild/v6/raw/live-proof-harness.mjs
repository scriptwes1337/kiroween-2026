// v6 read-only live proof against the SERVED app (MS_BASE, default 4182). Real Chrome, real keys and clicks only.
// Writes screenshots and a JSON line log to evidence/v6 only. Imports QA helpers read-only.
const Q = '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/qa/lib';
const { launch, BASE } = await import(`${Q}/chrome.mjs`);
const { enterThroughCinematic, screenOf } = await import(`${Q}/journey.mjs`);
const { playBattle, readState, waitScreen } = await import(`${Q}/bot.mjs`);
const OUT = '/Users/wellesley/hackathons/last-bus-teletext-v2/evidence/midnight-shelter-rebuild/v6';
const which = process.argv[2];
const log = (k, v) => console.log(JSON.stringify({ t: new Date().toISOString(), k, v }));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = (p, n) => p.screenshot({ path: `${OUT}/shots/${n}.png` });
const stats = p => p.evaluate(() => ({ acc: document.querySelector('[data-stats]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null, facts: [...document.querySelectorAll('[data-region=cast] *')].map(e => e.textContent).find(t => /accuracy/i.test(t ?? '')) ?? null, body: /accuracy must pass|enough accuracy|needs? \d+%|required/i.exec(document.body.innerText)?.[0] ?? null }));
let h; const t0 = Date.now();
const hard = setTimeout(() => { log('timeout', `${which} exceeded 180 s`); h?.close().catch(() => {}); process.exit(3); }, 180000);
try {
  h = await launch();
  if (which === 'story') {
    const p = h.page;
    await p.goto(`${BASE}/?seed=100`);
    log('url', p.url());
    await p.locator('[data-action=begin]').click();
    await waitScreen(p, 'wizard');
    await p.locator('[data-action=wizard-continue]').click();
    await enterThroughCinematic(p);
    await waitScreen(p, 'training');
    await p.locator('[data-action=skip-training]').click();
    await enterThroughCinematic(p);
    await waitScreen(p, 'briefing');
    log('briefing', (await p.locator('[data-screen-name=briefing]').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400));
    await sleep(450);
    await p.locator('[data-action=begin-battle]').click();
    await waitScreen(p, 'battle');
    let done = false;
    const r = await playBattle(p, { wpm: 110, err: 0.16, seed: 7, maxMs: 140000, hintReadMs: 300, stopWhen: s => s.stage === 'final' && s.inc && s.inc.typed === '' && !s.dialog,
      onTick: () => {} });
    log('reached', { ended: r.ended, keys: r.keys, wrongKeys: r.wrongKeys });
    let s = await readState(p);
    if (s.stage !== 'final') throw new Error(`final seal not reached: ${s.screen} ${s.stage}`);
    const before = await stats(p);
    log('final-open', { spirit: s.spirit, seal: s.inc.text, ...before });
    await shot(p, 'story-final-open');
    // wrong key on the seal: costs Spirit, blocks progress
    await p.keyboard.press(s.inc.text[0]); await sleep(80);
    const sp1 = (await readState(p)).spirit;
    await p.keyboard.press('#'); await sleep(120);
    let w = await readState(p);
    log('wrong-key', { spiritBefore: sp1, spiritAfter: w.spirit, wrong: w.inc.wrong, typed: w.inc.typed });
    await p.keyboard.press(w.inc.text[1]); await sleep(80);
    w = await readState(p);
    log('correct-key-while-wrong-pending', { typed: w.inc.typed, wrong: w.inc.wrong });
    while ((await readState(p)).inc?.wrong) { await p.keyboard.press('Backspace'); await sleep(60); }
    s = await readState(p);
    for (const ch of s.inc.text.slice(s.inc.typed.length)) { await p.keyboard.press(ch); await sleep(55); }
    const launched = await stats(p);
    log('seal-typed', { ...launched, sealFlight: await p.locator('[data-seal-flight]').count() });
    await shot(p, 'story-seal-flight');
    let end = null;
    for (let i = 0; i < 120 && !end; i++) { const x = await readState(p); if (x.finale || x.screen !== 'battle') end = x; else { if (/Cast it again/.test(x.strip)) log('strip', x.strip); await sleep(100); } }
    log('result', { screen: end?.screen, finale: end?.finale, outcome: end?.outcome, lastStrip: end?.strip });
    await shot(p, 'story-after-arrival');
  } else if (which === 'duel') {
    const A = h.page;
    const ctxB = await h.browser.newContext({ viewport: { width: 1280, height: 720 } });
    const B = await ctxB.newPage();
    for (const p of [A, B]) { await p.goto(`${BASE}/`); await p.locator('[data-action=duel]').click(); await p.waitForSelector('[data-action=duel-create]'); }
    log('url', A.url());
    await A.locator('[data-action=duel-create]').click();
    await A.waitForSelector('[data-room-code]');
    const code = (await A.locator('[data-room-code]').innerText()).trim();
    await B.locator('[data-duel-code-input]').fill(code);
    await B.locator('[data-action=duel-join]').click();
    await A.waitForFunction(() => document.querySelectorAll('[data-player]').length === 2);
    await B.locator('[data-action=duel-ready]').click(); await A.locator('[data-action=duel-ready]').click();
    for (const p of [A, B]) await p.waitForSelector('[data-duel-battle]', { timeout: 15000 });
    log('room', code);
    const rd = p => p.evaluate(() => { const q = s => document.querySelector(s); const bt = q('[data-duel-battle]'); const inc = q('p[data-text]'); const m = [...document.querySelectorAll('[data-region=hud] [role=meter]')].map(e => Number(e.getAttribute('aria-valuenow'))); return { stage: bt?.getAttribute('data-stage') ?? null, spirit: m[0], foe: m[3], inc: inc ? { text: inc.getAttribute('data-text'), typed: inc.getAttribute('data-typed'), wrong: inc.getAttribute('data-wrong') } : null, stats: q('[data-stats]')?.textContent?.replace(/\s+/g, ' ').trim(), result: q('[data-duel-result]')?.getAttribute('data-duel-result') ?? null, reason: q('[data-duel-reason]')?.getAttribute('data-duel-reason') ?? null, screen: q('[data-duel-screen]')?.getAttribute('data-duel-screen') }; });
    const waitFor = async (p, f, ms = 8000) => { const e = Date.now() + ms; for (;;) { const s = await rd(p); if (f(s)) return s; if (Date.now() > e) throw new Error('timeout ' + JSON.stringify(s)); await sleep(50); } };
    // A: choose a card, make 20 wrong keys (repairing every 8), so A's accuracy will be low (old duel gate was 94 %).
    await waitFor(A, s => s.stage === 'choose');
    await A.keyboard.press('1'); await waitFor(A, s => s.stage === 'cast');
    for (let done = 0; done < 20;) { const n = Math.min(8, 20 - done); for (let i = 0; i < n; i++) { await A.keyboard.press('#'); await sleep(50); } done += n; for (let i = 0; i < n; i++) { await A.keyboard.press('Backspace'); await sleep(50); } }
    log('A-after-typos', await rd(A));
    // B breaks its OWN ward with wrong keys (typo damage 2: 50 keys), opening A's final seal.
    await waitFor(B, s => s.stage === 'choose'); await B.keyboard.press('1'); await waitFor(B, s => s.stage === 'cast');
    for (let done = 0; done < 50;) { const n = Math.min(8, 50 - done); for (let i = 0; i < n; i++) { await B.keyboard.press('#'); await sleep(50); } done += n; for (let i = 0; i < n; i++) { await B.keyboard.press('Backspace'); await sleep(50); } }
    log('B-after-self-break', await rd(B));
    // A finishes its current card (if still casting) then reaches the seal
    let a = await rd(A);
    if (a.stage === 'cast' && a.inc) { for (const ch of a.inc.text.slice(a.inc.typed.length)) { await A.keyboard.press(ch); await sleep(50); } }
    a = await waitFor(A, s => s.stage === 'final' && s.inc && s.inc.typed === '', 10000);
    log('A-final-open', a);
    await shot(A, 'duel-A-final-open');
    await A.keyboard.press(a.inc.text[0]); await sleep(120);
    const sp = (await rd(A)).spirit;
    await A.keyboard.press('#'); await sleep(200);
    let w = await rd(A);
    log('A-wrong-key-on-seal', { spiritBefore: sp, spiritAfter: w.spirit, wrong: w.inc?.wrong, typed: w.inc?.typed });
    while ((await rd(A)).inc?.wrong) { await A.keyboard.press('Backspace'); await sleep(60); }
    w = await rd(A);
    for (const ch of w.inc.text.slice(w.inc.typed.length)) { await A.keyboard.press(ch); await sleep(50); }
    log('A-seal-typed', await rd(A));
    const endA = await waitFor(A, s => s.screen === 'ended', 12000);
    const endB = await waitFor(B, s => s.screen === 'ended', 12000);
    log('result', { A: endA, B: endB });
    await shot(A, 'duel-A-result'); await shot(B, 'duel-B-result');
    await ctxB.close();
  }
  log('errors', h.errors); log('external', h.external);
} catch (e) { log('exception', String(e?.stack ?? e).slice(0, 600)); process.exitCode = 1; }
finally { clearTimeout(hard); log('elapsed-s', Math.round((Date.now() - t0) / 1000)); await h?.close().catch(() => {}); }
