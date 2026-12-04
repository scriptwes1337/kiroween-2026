// Root launcher for The Midnight Shelter (midnight-shelter-kiro/). Maps `npm run <task>` at the repository root to the game's
// own npm scripts. No shell is involved: arguments are passed as an array, so nothing you type is re-evaluated.
// It never installs anything by itself. Dependencies go into midnight-shelter-kiro/node_modules only, via `npm run install:game`.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const APP = join(ROOT, 'midnight-shelter-kiro');
// task -> game npm script (null = special). `needs` says what must exist first.
export const TASKS = {
  install: { argv: ['ci', '--no-audit', '--no-fund'] },
  dev: { argv: ['run', 'dev'], needs: 'deps' },
  build: { argv: ['run', 'build'], needs: 'deps' },
  start: { argv: ['run', 'start'], needs: 'dist' },
  typecheck: { argv: ['run', 'typecheck'], needs: 'deps' },
  test: { argv: ['run', 'test'], needs: 'deps' },
  qa: { argv: ['run', 'qa'], needs: 'deps' },
  'verify:media': { argv: ['run', 'verify:media'], needs: 'deps' },
  'verify:provenance': { argv: ['run', 'verify:provenance'], needs: 'deps' }
};

/** Returns a problem message, or null when the task can run. */
export function precheck(task, app = APP) {
  const t = TASKS[task];
  if (!t) return `Unknown task "${task}". Known: ${Object.keys(TASKS).join(', ')}.`;
  if (!existsSync(join(app, 'package.json'))) return `Game folder not found: ${app}`;
  if (t.needs && !existsSync(join(app, 'node_modules'))) return 'Game dependencies are not installed. Run: npm run install:game (installs into midnight-shelter-kiro/node_modules only).';
  if (t.needs === 'dist' && !existsSync(join(app, 'dist', 'index.html'))) return 'The game is not built yet. Run: npm run build';
  return null;
}

/** The exact command that would run, without running it. */
export function plan(task, extra = [], app = APP) {
  const t = TASKS[task];
  const argv = task === 'install' ? t.argv : [...t.argv, ...(extra.length ? ['--', ...extra] : [])];
  return { cmd: 'npm', argv, cwd: app };
}

function main(argv) {
  const [task, ...extra] = argv;
  const problem = precheck(task);
  if (problem) { console.error(problem); return 1; }
  const p = plan(task, extra);
  const r = spawnSync(p.cmd, p.argv, { cwd: p.cwd, stdio: 'inherit' });
  return r.status ?? 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
