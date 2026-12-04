// Copies the baseline media bytes into public/. Reads only; never writes to the baseline.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, '..', 'midnight-shelter', 'public');
const target = join(root, 'public');
if (!existsSync(source)) { console.error(`baseline media not found: ${source}`); process.exit(1); }
for (const dir of ['assets', 'audio', 'video', 'fonts']) {
  mkdirSync(join(target, dir), { recursive: true });
  cpSync(join(source, dir), join(target, dir), { recursive: true, force: false, errorOnExist: false });
  console.log(`copied ${dir}`);
}
