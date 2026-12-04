// Tests for scripts/midnight-shelter-hook.mjs. They use temporary fixture apps only: the real game, its dependencies and
// its servers are never touched. They show the runner's behaviour; they do not prove that Kiro fires the hook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOCUSED_TESTS, GUARD, judgeTests, LOG_NAME, PAUSE_NAME, REPO, main, parseCounts, runChecks, sanitizeEvent, eventFromStdin } from '../scripts/midnight-shelter-hook.mjs';

const SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'midnight-shelter-hook.mjs');

/** Fixture app: a fake tsc and tiny node:test files with the focused names. tscExit/failTest choose the outcome. */
function fixture({ tscExit = 0, tscSleep = 0, failTest = false, omit = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ms-hook-'));
  const app = join(root, 'app');
  mkdirSync(join(app, 'node_modules', '.bin'), { recursive: true });
  mkdirSync(join(app, 'tests'), { recursive: true });
  const tsc = join(app, 'node_modules', '.bin', 'tsc');
  writeFileSync(tsc, `#!/bin/sh\n${tscSleep ? `sleep ${tscSleep}\n` : ''}echo "marker:$${GUARD}" > "${root}/tsc-env.txt"\nexit ${tscExit}\n`);
  chmodSync(tsc, 0o755);
  for (const f of FOCUSED_TESTS) {
    if (omit.includes(f)) continue;
    writeFileSync(join(app, f), `import { test } from 'node:test';\ntest('ok', () => {});\n${failTest && f.includes('final') ? "test('bad', () => { throw new Error('x'); });\n" : ''}`);
  }
  return { root, app, log: join(root, 'log') };
}
const lines = dir => readFileSync(join(dir, LOG_NAME), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const quiet = () => {};

test('definition: v1 Stop command hook that runs the runner, with a timeout, and no Chrome QA', () => {
  const def = JSON.parse(readFileSync(join(REPO, '.kiro', 'hooks', 'midnight-shelter-checks.json'), 'utf8'));
  assert.equal(def.version, 'v1');
  assert.equal(def.hooks.length, 1);
  assert.equal(def.hooks[0].trigger, 'Stop');
  assert.deepEqual(def.hooks[0].action, { type: 'command', command: 'node scripts/midnight-shelter-hook.mjs' });
  assert.ok(def.hooks[0].timeout >= 60 && def.hooks[0].timeout <= 300);
  assert.ok(!/qa|chrome|playwright/i.test(def.hooks[0].action.command));
});

test('focused tests are few, exist in the game, and are never the Chrome suites', () => {
  assert.ok(FOCUSED_TESTS.length <= 6);
  for (const f of FOCUSED_TESTS) {
    assert.match(f, /^tests\/.+\.test\.ts$/);
    assert.ok(existsSync(join(REPO, 'midnight-shelter-kiro', f)), `${f} exists`);
  }
});

test('event names are allow-listed; counts parse from tap and spec output', () => {
  assert.equal(sanitizeEvent('Stop'), 'Stop');
  for (const v of ['rm -rf /', 'private prompt', undefined, 7]) assert.equal(sanitizeEvent(v), 'unknown');
  assert.equal(eventFromStdin('{"hook_event_name":"Stop","prompt":"secret"}'), 'Stop');
  assert.equal(eventFromStdin('nope'), 'unknown');
  assert.deepEqual(parseCounts('# tests 9\n# pass 8\n# fail 1\n'), { tests: 9, pass: 8, fail: 1 });
  assert.deepEqual(parseCounts('ℹ tests 3\nℹ pass 3\nℹ fail 0\n'), { tests: 3, pass: 3, fail: 0 });
  assert.deepEqual(parseCounts('garbage'), { tests: null, pass: null, fail: null });
});

test('success probe: typecheck and tests pass, one minimal line is written, exit 0', () => {
  const f = fixture();
  try {
    const out = [];
    const code = main({ env: {}, stdinText: '{"hook_event_name":"Stop","prompt":"TOP SECRET"}', repo: f.root, appDir: f.app, logDir: f.log, write: s => out.push(s) });
    assert.equal(code, 0);
    const [rec] = lines(f.log);
    assert.equal(rec.result, 'passed');
    assert.equal(rec.event, 'Stop');
    assert.equal(rec.typecheck.status, 'passed');
    assert.equal(rec.tests.status, 'passed');
    assert.equal(rec.tests.files, FOCUSED_TESTS.length);
    assert.equal(rec.tests.fail, 0);
    assert.deepEqual(Object.keys(rec).sort(), ['event', 'result', 'tests', 'timestamp', 'typecheck']);
    assert.ok(!JSON.stringify(rec).includes('SECRET') && !JSON.stringify(rec).includes(f.root));
    assert.match(out[0], /PASSED/);
    // The child saw the recursion guard.
    assert.match(readFileSync(join(f.root, 'tsc-env.txt'), 'utf8'), /marker:1/);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('failure probe (typecheck): reported as failed with the exit code, still exit 0, tests still run once', () => {
  const f = fixture({ tscExit: 2 });
  try {
    const out = [];
    assert.equal(main({ env: {}, repo: f.root, appDir: f.app, logDir: f.log, write: s => out.push(s) }), 0);
    const rec = lines(f.log).at(-1);
    assert.equal(rec.result, 'failed');
    assert.deepEqual([rec.typecheck.status, rec.typecheck.exit], ['failed', 2]);
    assert.equal(rec.tests.status, 'passed');
    assert.match(out[0], /FAILED/);
    assert.equal(lines(f.log).length, 1); // no retry
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('failure probe (test): a failing test is counted and reported honestly', () => {
  const f = fixture({ failTest: true });
  try {
    const rec = runChecks({ repo: f.root, appDir: f.app, event: 'Stop' });
    assert.equal(rec.result, 'failed');
    assert.equal(rec.tests.status, 'failed');
    assert.equal(rec.tests.fail, 1);
    assert.equal(rec.typecheck.status, 'passed');
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('a focused test file that is missing makes the run fail, not pass quietly', () => {
  const f = fixture({ omit: [FOCUSED_TESTS[0]] });
  try {
    const rec = runChecks({ repo: f.root, appDir: f.app, event: 'Stop' });
    assert.equal(rec.tests.files, FOCUSED_TESTS.length - 1);
    assert.equal(rec.tests.status, 'not-run');
    assert.equal(rec.result, 'failed');
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('regression: all focused files missing and an unrelated suite present: no test child is started, no counts invented', () => {
  const f = fixture({ omit: FOCUSED_TESTS });
  try {
    // A decoy that auto-discovery would find: a failing test and a marker-writing test.
    writeFileSync(join(f.app, 'tests', 'decoy.test.ts'), `import { test } from 'node:test';\nimport { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(join(f.root, 'decoy-ran.txt'))}, 'ran');\ntest('bad', () => { throw new Error('decoy'); });\n`);
    const t0 = Date.now();
    const out = [];
    main({ env: {}, repo: f.root, appDir: f.app, logDir: f.log, write: s => out.push(s) });
    assert.ok(Date.now() - t0 < 20000);
    const rec = lines(f.log)[0];
    assert.equal(rec.result, 'failed');
    assert.equal(rec.reason, 'missing-focused-tests');
    assert.deepEqual(rec.tests, { status: 'not-run', exit: null, files: 0, expected: FOCUSED_TESTS.length });
    assert.ok(!('tests' in rec.tests) && !('pass' in rec.tests) && !('fail' in rec.tests), 'no invented counts');
    assert.equal(rec.typecheck.status, 'passed');
    assert.ok(!existsSync(join(f.root, 'decoy-ran.txt')), 'the decoy suite was never run');
    assert.match(out[0], /missing, so no tests were run/);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('zero or unreadable test counts are not a pass', () => {
  assert.equal(judgeTests('passed', { tests: 0, pass: 0, fail: 0 }), 'no-tests');
  assert.equal(judgeTests('passed', { tests: null, pass: null, fail: null }), 'no-tests');
  assert.equal(judgeTests('passed', { tests: 4, pass: 3, fail: 1 }), 'no-tests');
  assert.equal(judgeTests('passed', { tests: 4, pass: 4, fail: 0 }), 'passed');
  assert.equal(judgeTests('failed', { tests: 4, pass: 3, fail: 1 }), 'failed');
  assert.equal(judgeTests('timeout', { tests: null, pass: null, fail: null }), 'timeout');
});

test('timeout probe: a hung step is killed and reported as timeout', () => {
  const f = fixture({ tscSleep: 5 });
  try {
    const t0 = Date.now();
    const rec = runChecks({ repo: f.root, appDir: f.app, event: 'Stop', timeouts: { typecheck: 300, tests: 30000 } });
    assert.ok(Date.now() - t0 < 4500, 'did not wait for the sleep');
    assert.equal(rec.typecheck.status, 'timeout');
    assert.equal(rec.result, 'failed');
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('dependencies not installed: skipped with a reason, nothing guessed', () => {
  const root = mkdtempSync(join(tmpdir(), 'ms-hook-'));
  try {
    const rec = runChecks({ repo: root, appDir: join(root, 'none'), event: 'Stop' });
    assert.deepEqual([rec.result, rec.reason], ['skipped', 'dependencies-not-installed']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('recursion guard: with the guard variable set nothing runs and nothing is written', () => {
  const f = fixture();
  try {
    assert.equal(main({ env: { [GUARD]: '1' }, repo: f.root, appDir: f.app, logDir: f.log, write: quiet }), 0);
    assert.ok(!existsSync(join(f.log, LOG_NAME)));
    assert.ok(!existsSync(join(f.root, 'tsc-env.txt')));
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('pause marker and MS_HOOK_DISABLE skip the run and record why', () => {
  const f = fixture();
  try {
    mkdirSync(f.log, { recursive: true });
    writeFileSync(join(f.log, PAUSE_NAME), 'x');
    main({ env: {}, repo: f.root, appDir: f.app, logDir: f.log, write: quiet });
    rmSync(join(f.log, PAUSE_NAME));
    main({ env: { MS_HOOK_DISABLE: '1' }, repo: f.root, appDir: f.app, logDir: f.log, write: quiet });
    const recs = lines(f.log);
    assert.deepEqual(recs.map(r => [r.result, r.reason]), [['skipped', 'paused'], ['skipped', 'paused']]);
    assert.ok(!existsSync(join(f.root, 'tsc-env.txt')));
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('as a process from another working directory: resolves paths itself, exits 0 even when checks fail', () => {
  const f = fixture({ tscExit: 1 });
  const elsewhere = mkdtempSync(join(tmpdir(), 'ms-cwd-'));
  try {
    const r = spawnSync(process.execPath, [SCRIPT], { cwd: elsewhere, encoding: 'utf8', input: '{"hook_event_name":"Stop"}',
      env: { PATH: process.env.PATH, MS_HOOK_APP_DIR: f.app, MS_HOOK_LOG_DIR: f.log } });
    assert.equal(r.status, 0);
    assert.match(r.stdout, /FAILED/);
    assert.equal(lines(f.log)[0].event, 'Stop');
    assert.ok(!existsSync(join(elsewhere, 'evidence')), 'wrote nothing relative to the cwd');
  } finally { rmSync(f.root, { recursive: true, force: true }); rmSync(elsewhere, { recursive: true, force: true }); }
});
