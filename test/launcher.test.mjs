// Tests for scripts/game.mjs (root launcher). Nothing is executed or installed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP, TASKS, plan, precheck } from '../scripts/game.mjs';

test('install runs npm ci inside the game folder only', () => {
  assert.deepEqual(plan('install'), { cmd: 'npm', argv: ['ci', '--no-audit', '--no-fund'], cwd: APP });
});
test('user arguments are passed as separate argv items (no shell)', () => {
  const p = plan('qa', ['--only', 'duel; rm -rf ~']);
  assert.deepEqual(p.argv, ['run', 'qa', '--', '--only', 'duel; rm -rf ~']);
});
test('unknown task and missing dependencies give a clear message', () => {
  assert.match(precheck('nope'), /Unknown task/);
  const d = mkdtempSync(join(tmpdir(), 'ms-app-'));
  try {
    writeFileSync(join(d, 'package.json'), '{}');
    assert.match(precheck('build', d), /install:game/);
    assert.equal(precheck('install', d), null);
    mkdirSync(join(d, 'node_modules'));
    assert.match(precheck('start', d), /not built/);
    assert.equal(precheck('build', d), null);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('every task maps to a game script that exists', async () => {
  const pkg = JSON.parse((await import('node:fs')).readFileSync(join(APP, 'package.json'), 'utf8'));
  for (const [k, t] of Object.entries(TASKS)) if (k !== 'install') assert.ok(pkg.scripts[t.argv[1]], `${k} -> ${t.argv[1]}`);
});
