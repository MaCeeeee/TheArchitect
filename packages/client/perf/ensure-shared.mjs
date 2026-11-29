// Builds @thearchitect/shared when a fresh checkout lacks its dist (the perf config resolves it from there).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SHARED = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../shared');

if (!fs.existsSync(path.join(SHARED, 'dist/index.js'))) {
  console.error('perf: packages/shared/dist is missing, building shared (tsc -b --force) ...');
  // --force: a stale tsconfig.tsbuildinfo would otherwise make tsc -b skip silently while dist is missing.
  const r = spawnSync('npx', ['tsc', '-b', '--force'], { cwd: SHARED, stdio: 'inherit' });
  if (r.status !== 0 || !fs.existsSync(path.join(SHARED, 'dist/index.js'))) {
    throw new Error('perf: building packages/shared failed');
  }
}
