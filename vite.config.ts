// The shared config owns the TanStack, React, Tailwind and Cloudflare plugins.
import { execFileSync } from 'node:child_process';
import { defineConfig } from '@lovable.dev/vite-tanstack-config';
import { sourceFingerprint } from './build/source-fingerprint.mjs';

function checkedBuildSha(): string | null {
  // Real CI metadata is preferred; unlike a local dirty-check it also works
  // when the provider builds from a source snapshot without a .git directory.
  for (const envName of ['WORKERS_CI_COMMIT_SHA', 'GITHUB_SHA', 'CF_PAGES_COMMIT_SHA', 'VERCEL_GIT_COMMIT_SHA']) {
    const candidate = process.env[envName]?.trim();
    if (candidate && /^[0-9a-f]{40}$/.test(candidate)) return candidate;
  }
  try {
    const sha = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', '.', ':(exclude)tsconfig.tsbuildinfo'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return /^[0-9a-f]{40}$/.test(sha) && !dirty.trim() ? sha : null;
  } catch {
    return null;
  }
}

const buildFingerprint = sourceFingerprint();
// Public, non-secret release identifier: compare this value with /api/version.
console.info('[Pathy] Build source fingerprint:', buildFingerprint ?? 'unavailable');

export default defineConfig({
  vite: {
    define: {
      __PATHY_BUILD_SHA__: JSON.stringify(checkedBuildSha()),
      // Always attest to exact source contents, including cloud builds without Git.
      __PATHY_SOURCE_FINGERPRINT__: JSON.stringify(buildFingerprint),
    },
  },
});
