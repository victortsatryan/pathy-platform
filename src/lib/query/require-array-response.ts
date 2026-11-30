/**
 * Strict collection response boundary for TanStack server-function calls.
 * The domain API returns T[]; common transport envelopes can wrap it.
 * Unexpected or error-shaped payloads become query errors, never fake empty data.
 */
const ENVELOPE_KEYS = ["data", "items", "rows", "results", "list", "result"] as const;

export function requireArrayResponse<T>(raw: unknown, source: string): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw !== null && typeof raw === "object") {
    const payload = raw as Record<string, unknown>;
    if (payload.error != null) {
      throw new Error(`Unexpected ${source} error response`);
    }
    for (const key of ENVELOPE_KEYS) {
      if (Array.isArray(payload[key])) return payload[key] as T[];
    }
  }
  throw new Error(`Unexpected ${source} response shape: expected an array`);
}
