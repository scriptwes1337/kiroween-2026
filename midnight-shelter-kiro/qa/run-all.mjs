// Chrome QA runner. Runs every QA script ONE AT A TIME (never in parallel: parallel browsers caused false timing failures),
// each in its own Node process with a hard wall-clock cap, against a server that must already be running at MS_BASE
// (default http://127.0.0.1:4182, the production server from `npm start`). It never builds or starts a server.
// Only qa/duel.mjs opens two browser contexts, because a duel needs two players.
//
// Usage: node qa/run-all.mjs [--only a,b] [--from id] [--list]   (ids: script names, plus v7-ult-<scenario>, duel, duel-lockout,
//   duel-recast, duel-phone)
//   (every listed script always runs; a failure never stops the run)
// Exit code 0 only if every listed script exists, ran, saved a result, and reported 0 failures.
// A summary goes to qa/results/run-all.json; each script's raw output to qa/results/logs/<name>.txt.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const QA = dirname(fileURLToPath(import.meta.url));
const RESULTS = join(QA, 'results');
const LOGS = join(RESULTS, 'logs');
mkdirSync(LOGS, { recursive: true });
const BASE = process.env.MS_BASE ?? 'http://127.0.0.1:4182';

// Order: cheap and foundational first, long journeys last. Value = the script's watchdog cap in ms, passed to the child as
// QA_MAX_MS (the helper's Checks uses the larger of this and the script's own explicit cap). The runner's hard kill is the
// cap plus GRACE_MS, so the script's own watchdog always fires first and saves its partial result.
const DEFAULT_CAP_MS = 180000;
const GRACE_MS = 5000;
// story-wins: the script's journey limit is QA_MAX_MS ?? MS_QA_TIMEOUT_MS ?? 360000 and its Checks cap is that limit + 15 s. Both env vars
// are set to 360000 here so the limit is exactly 360 s (the child's QA_MAX_MS would otherwise be the 375 s cap). Checks 375 s; the runner's
// hard kill is cap 375 s + 5 s grace = 380 s, so the script's own watchdog and result save always come first.
const EXTRA_ENV = { 'story-wins': { QA_MAX_MS: '360000', MS_QA_TIMEOUT_MS: '360000' },
  // v4-cinematics: its limit is QA_MAX_MS ?? MS_QA_TIMEOUT_MS ?? 240000 and its Checks cap that + 15 s. v5 added a painted
  // story win (seal film), a custom cut-in and 8 more native probes, so it gets 360 s here, the runner cap is 375 s and
  // the hard kill 380 s (the script's own save always comes first).
  'v4-cinematics': { QA_MAX_MS: '360000', MS_QA_TIMEOUT_MS: '360000' } };
// v3: v3-combat uses QA_MAX_MS (its Checks adds 30 s for the final save); v3-media has its own 240 s Checks cap.
// layout (v7 batch 4): sequential viewports and the 14-lesson walk; its own wall limit is QA_MAX_MS (480 s here).
// v7 suites: each cap equals the script's own Checks cap, so the script's watchdog and result save come first.
const CAPS = { 'story-wins': 375000, 'keyboard-focus': 240000, layout: 480000, feedback: 180000, privacy: 180000, 'v3-combat': 180000, 'v3-media': 240000, 'v4-audio': 425000, 'v5-map': 300000,
  'v7-flow': 300000, 'v7-tutorial': 520000, 'v7-layout': 420000, 'v7-credits': 150000, 'v7-duel': 200000, 'v7-combat': 600000, 'v7-seal': 330000 };
// v7 batch 4 release list (fixed hero, 14 lessons, empty arenas, neutral defeat film). Each entry is its own bounded
// process with its own result file; a missing or stale result never counts as a pass.
const SCRIPTS = ['media', 'cinematic', 'first-use', 'battle-cards', 'feedback', 'memory-curses', 'counters', 'practice',
  'layout', 'keyboard-focus', 'privacy', 'sound-default', 'loss-retry', 'story-wins', 'v3-combat', 'v3-media',
  // v4-audio: its own Checks cap is 420 s (the larger of that and QA_MAX_MS); runner cap 425 s, hard kill 430 s.
  'v4-audio',
  // v5-map: real progression travel, revisit/reload, reduced motion, bitmap fallback, map layout at 5 sizes. Checks cap 300 s.
  'v5-map',
  // v7: journey and migration, the 14 lessons, layout/labels/arenas, credits and the 14 px stage, duel, combat, seal.
  'v7-flow', 'v7-tutorial', 'v7-layout', 'v7-credits', 'v7-duel', 'v7-combat', 'v7-seal'].map(n => ({ id: n, file: n, args: [], result: n, cap: CAPS[n] ?? DEFAULT_CAP_MS }))
  // qa/v7-ult.mjs takes one scenario; each is its own process and result file (qa/results/v7-ult-<scenario>.json), with
  // the scenario's own cap from that script.
  .concat([['land-miso', 200000], ['counter', 240000], ['soulfire', 300000], ['lethal', 340000], ['reduced', 200000]]
    .map(([s, cap]) => ({ id: `v7-ult-${s}`, file: 'v7-ult', args: [s], result: `v7-ult-${s}`, cap })))
  // qa/duel.mjs takes a mode argument; each mode is its own child process with its own result file and budget
  // (the script's own mode budget; the child gets the same value as QA_MAX_MS, hard kill 5 s later).
  .concat([['core', 'duel', 170000], ['lockout', 'duel-lockout', 120000], ['recast', 'duel-recast', 90000], ['phone', 'duel-phone', 60000]]
    .map(([mode, result, cap]) => ({ id: result, file: 'duel', args: [mode], result, cap })));

// Retired in v7 batch 4 (their subject, the wizard editor and the 5-lesson tutorial, no longer exists). The files stay as
// history; they are not run. Each requirement they covered is named with its replacement coverage. Recorded in run-all.json.
const RETIRED = [
  { file: 'qa/wizard.mjs', covered: 'wizard creation, live preview, voice choice, name length, HTML in fields, reload restore',
    replacement: 'superseded: no editor exists. Fixed identity and old-identity migration: v7-flow A/B, privacy M/B/C; no chooser on any screen: v7-flow B, v3-media, v4-audio; wire name/look: privacy D, v7-duel, duel core; name bound: tests/server-protocol.test.ts' },
  { file: 'qa/tutorial.mjs', covered: '5-lesson Training Hall played for real, skip paths, key guard, stored profile afterwards',
    replacement: 'v7-tutorial (all 14 lessons, Start/action/guarded Continue, focus), layout and v7-layout (14 lesson texts visible), first-use (lesson 1, Back pause, skip to map), v7-flow A (profile holds nothing typed)' },
  { file: 'qa/v4-cinematics.mjs', covered: 'finisher only after a real seal, death only after a real loss, finale skip/pause/reduced motion, Soulfire cut-in 3 s, custom-wizard framing, native clip probes',
    replacement: 'v7-seal and story-wins (finisher after the real seal, click skip), v7-flow D/E and loss-retry (first-loss townfall and neutral film, Esc skip, watch to end), v7-ult soulfire/reduced and duel core (cut-in film, reduced-motion still), cinematic (Space pause in story films), media + verify:media (all shipped clips). Custom-wizard framing: superseded. Space pause inside a real finale (timeline and native video hold, resume, Skip): v7-seal F. Soulfire cut-in held while paused (engine data-cutin-left and native clip frozen 1.4 s, Resume plays the remainder, full 3.0 s unpaused): v7-ult-soulfire' },
];
const args = process.argv.slice(2);
const arg = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
let list = SCRIPTS;
if (arg('--only')) { const want = arg('--only').split(','); list = SCRIPTS.filter(e => want.includes(e.id)); const unknown = want.filter(w => !SCRIPTS.some(e => e.id === w)); if (unknown.length) { console.error(`unknown script(s): ${unknown.join(',')}`); process.exit(2); } }
if (args.includes('--list')) { for (const e of list) console.log(`${e.id.padEnd(18)} qa/${e.file}.mjs ${e.args.join(' ')}`.padEnd(48) + ` cap ${e.cap / 1000} s`); console.log(`${list.length} entries; retired: ${RETIRED.map(r => r.file).join(', ')}`); process.exit(0); }
if (arg('--from')) { const i = list.findIndex(e => e.id === arg('--from')); if (i < 0) { console.error('unknown --from'); process.exit(2); } list = list.slice(i); }

// The server must be up already. Refuse to run against nothing rather than report a pile of timeouts.
try {
  const r = await fetch(BASE + '/', { signal: AbortSignal.timeout(3000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
} catch (e) {
  console.error(`No app at ${BASE} (${e.message}). Start it first (npm run build && npm start), or set MS_BASE. Nothing was run.`);
  process.exit(3);
}

function runOne(entry) {
  const { id: name, cap: capMs } = entry;
  return new Promise(resolve => {
    const file = join(QA, `${entry.file}.mjs`);
    if (!existsSync(file)) { resolve({ name, status: 'missing', code: null, seconds: 0 }); return; }
    const t0 = Date.now();
    // detached: the script and every Chrome it launches share a new process group, so the cap kills them all at once.
    const child = spawn(process.execPath, [file, ...entry.args], { env: { ...process.env, MS_BASE: BASE, QA_MAX_MS: String(capMs), ...(EXTRA_ENV[name] ?? {}) }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    const killGroup = sig => { try { process.kill(-child.pid, sig); } catch { /* group already gone */ } };
    let out = '';
    child.stdout.on('data', d => { out += d; process.stdout.write(d); });
    child.stderr.on('data', d => { out += d; process.stderr.write(d); });
    let killed = false;
    const timer = setTimeout(() => { killed = true; killGroup('SIGTERM'); setTimeout(() => killGroup('SIGKILL'), 3000).unref(); }, capMs + GRACE_MS);
    child.on('close', code => {
      clearTimeout(timer);
      killGroup('SIGKILL'); // a Chrome left behind by a crashed script never overlaps the next script
      writeFileSync(join(LOGS, `${name}.txt`), out);
      resolve({ name, code, killed, seconds: Math.round((Date.now() - t0) / 100) / 10, t0 });
    });
  });
}

// Preserve every existing result before this run can overwrite it (failed results are evidence).
{
  const prev = readdirSync(RESULTS).filter(f => f.endsWith('.json'));
  if (prev.length) {
    const dir = join(RESULTS, 'previous', new Date().toISOString().replace(/[:.]/g, '-'));
    mkdirSync(dir, { recursive: true });
    for (const f of prev) copyFileSync(join(RESULTS, f), join(dir, f));
    console.log(`Preserved ${prev.length} earlier result file(s) in ${dir}`);
  }
}
const rows = [];
console.log(`QA against ${BASE}, ${list.length} scripts, sequential.`);
for (const entry of list) {
  const { id: name, cap } = entry;
  console.log(`\n=== ${name} (watchdog ${cap / 1000} s, hard kill ${(cap + GRACE_MS) / 1000} s) ===`);
  const r = await runOne(entry);
  // A result counts only if the script wrote it during this run.
  const resFile = join(RESULTS, `${entry.result}.json`);
  let res = null;
  if (existsSync(resFile) && r.t0 && statSync(resFile).mtimeMs >= r.t0) { try { res = JSON.parse(readFileSync(resFile, 'utf8')); } catch { res = null; } }
  // Killed at the hard cap without a fresh result: record the timeout as a failed result so it can never read as a pass.
  if (r.killed && !res) {
    res = { name, base: BASE, at: new Date().toISOString(), passed: 0, failed: 1, timedOut: true, items: [{ label: `killed by qa/run-all.mjs at ${(cap + GRACE_MS) / 1000} s`, pass: false, detail: 'no result saved by the script' }] };
    writeFileSync(resFile, JSON.stringify(res, null, 2));
  }
  const status = r.status === 'missing' ? 'missing'
    : r.killed ? 'killed-at-cap'
    : !res ? 'no-result'
    : res.timedOut ? 'timed-out'
    : res.failed > 0 || r.code !== 0 ? 'failed' : 'passed';
  rows.push({ name, file: `qa/${entry.file}.mjs`, args: entry.args, capMs: cap, status, exit: r.code, seconds: r.seconds, passed: res?.passed ?? null, failed: res?.failed ?? null, failedChecks: res ? res.items.filter(i => !i.pass).map(i => i.label) : [], skipped: res?.skipped ?? res?.notReached ?? [] });
  console.log(`=== ${name}: ${status} (${r.seconds} s)`);
}

const bad = rows.filter(r => r.status !== 'passed');
const summary = { base: BASE, at: new Date().toISOString(), scripts: rows.length, passed: rows.length - bad.length, notPassed: bad.length, rows, retired: RETIRED };
writeFileSync(join(RESULTS, 'run-all.json'), JSON.stringify(summary, null, 2));
console.log('\nSummary');
for (const r of rows) console.log(`${r.status.padEnd(14)} ${r.name.padEnd(15)} ${String(r.passed ?? '-').padStart(4)} pass ${String(r.failed ?? '-').padStart(3)} fail  ${r.seconds} s`);
console.log(`${summary.passed}/${rows.length} scripts passed.`);
process.exit(bad.length ? 1 : 0);

