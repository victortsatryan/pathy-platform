import { PATHY_TARGET_SUPABASE_URL } from '@/integrations/supabase/pathy-target-config';

declare const __PATHY_BUILD_SHA__: string | null;

/** A SHA is emitted only when the build checked a clean Git checkout. */
export function deployedVersionResponse(): Response {
  const sha = typeof __PATHY_BUILD_SHA__ === 'string' && /^[0-9a-f]{40}$/.test(__PATHY_BUILD_SHA__)
    ? __PATHY_BUILD_SHA__ : null;
  const project = new URL(PATHY_TARGET_SUPABASE_URL).hostname.match(/^([a-z0-9]{20})\.supabase\.co$/)?.[1] ?? null;
  return Response.json({ build_sha: sha, supabase_project_ref: project }, {
    status: sha && project ? 200 : 503,
    headers: { 'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' },
  });
}
