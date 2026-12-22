import { PATHY_TARGET_SUPABASE_URL } from '@/integrations/supabase/pathy-target-config';

declare const __PATHY_BUILD_SHA__: string | null;
declare const __PATHY_SOURCE_FINGERPRINT__: string | null;

/**
 * A Git commit SHA is shown only if it was verified at build time.
 * Lovable can publish from a source snapshot with no Git metadata: in that case
 * the deterministic SHA-256 fingerprint of the actual source tree is the
 * independently verifiable release identity instead of a guessed Git SHA.
 */
export function deployedVersionResponse(): Response {
  const sha = typeof __PATHY_BUILD_SHA__ === 'string' && /^[0-9a-f]{40}$/.test(__PATHY_BUILD_SHA__)
    ? __PATHY_BUILD_SHA__ : null;
  const sourceFingerprint = typeof __PATHY_SOURCE_FINGERPRINT__ === 'string'
    && /^[0-9a-f]{64}$/.test(__PATHY_SOURCE_FINGERPRINT__)
    ? __PATHY_SOURCE_FINGERPRINT__ : null;
  const project = new URL(PATHY_TARGET_SUPABASE_URL).hostname.match(/^([a-z0-9]{20})\.supabase\.co$/)?.[1] ?? null;

  // In production the fingerprint proves which source snapshot was compiled
  // even if the provider did not expose a Git checkout during the build.
  return Response.json({
    build_sha: sha,
    source_fingerprint: sourceFingerprint,
    supabase_project_ref: project,
  }, {
    status: (sha || sourceFingerprint) && project ? 200 : 503,
    headers: { 'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' },
  });
}
