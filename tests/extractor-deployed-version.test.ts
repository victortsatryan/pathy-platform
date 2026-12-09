import { afterEach, expect, it, vi } from 'vitest';
import { deployedVersionResponse } from '../src/lib/deployed-version.server';

afterEach(() => vi.unstubAllGlobals());
it('returns only the clean-build SHA and public project ref with caching disabled', async () => {
  vi.stubGlobal('__PATHY_BUILD_SHA__', 'a'.repeat(40));
  const res=deployedVersionResponse();
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toContain('no-store');
  expect(await res.json()).toEqual({build_sha:'a'.repeat(40),supabase_project_ref:'qdqrruhjaxygyyucdagg'});
});
it.each([null,'not-a-sha','a'.repeat(39)])('fails closed when the build identity is unavailable', async (sha) => {
  vi.stubGlobal('__PATHY_BUILD_SHA__',sha);
  const res=deployedVersionResponse();
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({build_sha:null,supabase_project_ref:'qdqrruhjaxygyyucdagg'});
});
