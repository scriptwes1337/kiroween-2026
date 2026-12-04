// Kiro Stop hook for The Midnight Shelter: a REPORTING hook, not an enforcement gate.
// After an agent turn it runs, one after another and each with a timeout:
//   1. typecheck (tsc --noEmit) in midnight-shelter-kiro/
//   2. a few focused engine and protocol test files (not the whole suite, never the Chrome QA)
// then appends ONE minimal JSON line to evidence/midnight-shelter-rebuild/submission/hook-events.jsonl and prints a summary.
// It always exits 0: a red result is reported, never retried and never turned into a blocked turn.
//
// Persisted per run: timestamp, allow-listed event name, status and exit code of each step, test counts.
// Never persisted: prompts, environment, tool inputs, paths, session or account identifiers.
//
// Repo root comes from this file's location, so the working directory does not matter.
// Paused while the marker file `submission/HOOK_PAUSED` exists (used during a full Chrome QA run) or MS_HOOK_DISABLE=1.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const GUARD = 'MIDNIGHT_SHELTER_HOOK_ACTIVE';
export const SUBMISSION_DIR = join('evidence', 'midnight-shelter-rebuild', 'submission');
export const LOG_NAME = 'hook-events.jsonl';
export const PAUSE_NAME = 'HOOK_PAUSED';
export const KNOWN_EVENTS = new Set(['Stop', 'AgentStop', 'agentStop', 'SubagentStop', 'SessionStart', 'manual']);
// Small on purpose: fast pure-engine and protocol files only.
export const FOCUSED_TESTS = ['tests/engine-final.test.ts', 'tests/engine-cards.test.ts', 'tests/engine-typing.test.ts', 'tests/server-protocol.test.ts'];
export const TIMEOUTS_MS = { typecheck: 90000, tests: 60000 };

export function sanitizeEvent(raw) { return typeof raw === 'string' && KNOWN_EVENTS.has(raw) ? raw : 'unknown'; }
export function eventFromStdin(text) { try { return sanitizeEvent(JSON.parse(text)?.hook_event_name); } catch { return 'unknown'; } }

/** Counts from node:test output (tap or spec reporter), or nulls. */
export function parseCounts(output) {
  const n = name => { const m = new RegExp(`^(?:# |ℹ )${name} (\\d+)`, 'm').exec(output); return m ? Number(m[1]) : null; };
  return { tests: n('tests'), pass: n('pass'), fail: n('fail') };
}

export function stepStatus(r) {
  if (r.error?.code === 'ETIMEDOUT' || r.signal === 'SIGTERM') return 'timeout';
  if (r.error) return 'error';
  return r.status === 0 ? 'passed' : 'failed';
}

/** A pass needs a real count: zero or unreadable test counts never count as a pass. */
export function judgeTests(status, counts) {
  return status === 'passed' && !(counts.tests > 0 && counts.fail === 0) ? 'no-tests' : status;
}

/** Run one child without a shell. Minimal environment; the guard stops any nested hook run. */
function runStep(cmd, args, cwd, timeout) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout, killSignal: 'SIGKILL', maxBuffer: 8 * 1024 * 1024,
    env: { PATH: process.env.PATH ?? '', [GUARD]: '1' } });
  return r;
}

export function runChecks({ repo = REPO, appDir = join(repo, 'midnight-shelter-kiro'), event = 'unknown', timeouts = TIMEOUTS_MS, tests = FOCUSED_TESTS, now = new Date() } = {}) {
  const base = { timestamp: now.toISOString(), event: sanitizeEvent(event) };
  const tsc = join(appDir, 'node_modules', '.bin', 'tsc');
  if (!existsSync(tsc)) {
    // Dependencies not installed: say so, do not guess.
    return { ...base, result: 'skipped', reason: 'dependencies-not-installed', typecheck: null, tests: null };
  }
  const t = runStep(tsc, ['--noEmit'], appDir, timeouts.typecheck);
  const typecheck = { status: stepStatus(t), exit: t.status ?? null };
  const present = tests.filter(f => existsSync(join(appDir, f)));
  if (present.length !== tests.length) {
    // Never start the test runner with a partial or empty file list: with no files, node --test discovers a whole suite.
    return { ...base, result: 'failed', reason: 'missing-focused-tests', typecheck,
      tests: { status: 'not-run', exit: null, files: present.length, expected: tests.length } };
  }
  const u = runStep(process.execPath, ['--experimental-strip-types', '--test', '--test-reporter=tap', ...present], appDir, timeouts.tests);
  const counts = parseCounts(u.stdout ?? '');
  const status = judgeTests(stepStatus(u), counts);
  const testStep = { status, exit: u.status ?? null, files: present.length, ...counts };
  const ok = typecheck.status === 'passed' && status === 'passed';
  return { ...base, result: ok ? 'passed' : 'failed', typecheck, tests: testStep };
}

export function summary(rec) {
  if (rec.result === 'skipped') return `Midnight Shelter checks SKIPPED (${rec.reason}).`;
  const tc = rec.typecheck, ts = rec.tests;
  if (rec.reason === 'missing-focused-tests') return `Midnight Shelter checks FAILED: ${rec.tests.expected - rec.tests.files} of ${rec.tests.expected} focused test files are missing, so no tests were run; typecheck ${rec.typecheck.status} (exit ${rec.typecheck.exit}). Reporting only.`;
  return `Midnight Shelter checks ${rec.result === 'passed' ? 'PASSED' : 'FAILED'}: typecheck ${tc.status} (exit ${tc.exit}); focused tests ${ts.status} (exit ${ts.exit}), ${ts.pass ?? '?'} passed, ${ts.fail ?? '?'} failed of ${ts.tests ?? '?'} in ${ts.files} files. Reporting only; nothing was retried or blocked.`;
}

export function main({ env = process.env, stdinText = '', repo = REPO, appDir, logDir, write = s => console.log(s) } = {}) {
  if (env[GUARD]) return 0; // recursion guard: do nothing, write nothing
  const dir = logDir ?? join(repo, SUBMISSION_DIR);
  const event = eventFromStdin(stdinText.slice(0, 65536));
  const paused = env.MS_HOOK_DISABLE === '1' || existsSync(join(dir, PAUSE_NAME));
  const rec = paused
    ? { timestamp: new Date().toISOString(), event, result: 'skipped', reason: 'paused', typecheck: null, tests: null }
    : runChecks({ repo, appDir: appDir ?? join(repo, 'midnight-shelter-kiro'), event });
  try { mkdirSync(dir, { recursive: true }); appendFileSync(join(dir, LOG_NAME), JSON.stringify(rec) + '\n'); } catch { /* logging never breaks the hook */ }
  write(summary(rec));
  return 0; // always 0: red is reported, never retried or blocking
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let text = '';
  if (!process.stdin.isTTY) { try { text = readFileSync(0, 'utf8'); } catch { /* no stdin */ } }
  const env = { ...process.env };
  process.exitCode = main({ env, stdinText: text, appDir: env.MS_HOOK_APP_DIR, logDir: env.MS_HOOK_LOG_DIR });
}
