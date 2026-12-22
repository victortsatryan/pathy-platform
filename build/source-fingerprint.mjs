import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

// Identifies the exact application source used to build a deployment, even when
// Lovable's cloud builder does not supply a Git checkout or commit environment.
// Include code, relevant config and public assets; exclude local secrets and
// generated files whose contents can vary during the build.
const SOURCE_DIRS = ['src', 'public', 'build'];
const SOURCE_FILES = ['package.json', 'package-lock.json', 'vite.config.ts', 'wrangler.jsonc'];
const GENERATED = new Set(['src/routeTree.gen.ts']);

export function sourceFingerprint(root = process.cwd()) {
  const entries = [];
  for (const dir of SOURCE_DIRS) {
    const top = resolve(root, dir);
    if (!existsSync(top)) continue;
    const pending = [top];
    while (pending.length) {
      const current = pending.pop();
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const full = join(current, entry.name);
        const rel = relative(root, full).split(sep).join('/');
        if (entry.isDirectory()) pending.push(full);
        else if (entry.isFile() && !GENERATED.has(rel)) entries.push(rel);
      }
    }
  }
  for (const file of SOURCE_FILES) {
    if (existsSync(resolve(root, file))) entries.push(file);
  }
  // A missing source tree must fail rather than claim an arbitrary build identity.
  if (!entries.some((name) => name.startsWith('src/'))) return null;
  const hash = createHash('sha256');
  for (const rel of [...new Set(entries)].sort()) {
    const file = resolve(root, rel);
    const stat = statSync(file);
    if (!stat.isFile()) continue;
    const bytes = readFileSync(file);
    // Encode boundaries to prevent accidental collisions between file layouts.
    hash.update(rel, 'utf8').update('\0');
    hash.update(String(bytes.length), 'utf8').update('\0');
    hash.update(bytes).update('\0');
  }
  return hash.digest('hex');
}
