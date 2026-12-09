// The shared config owns the TanStack, React, Tailwind and Cloudflare plugins.
import { execFileSync } from 'node:child_process';
import { defineConfig } from '@lovable.dev/vite-tanstack-config';

function checkedBuildSha(): string | null {
  try {
    const sha = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', '.', ':(exclude)tsconfig.tsbuildinfo'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return /^[0-9a-f]{40}$/.test(sha) && !dirty.trim() ? sha : null;
  } catch {
    return null;
  }
}

export default defineConfig({ vite: { define: { __PATHY_BUILD_SHA__: JSON.stringify(checkedBuildSha()) } } });
