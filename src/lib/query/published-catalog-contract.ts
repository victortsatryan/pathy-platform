/**
 * Validate collection payloads at the UI/server-function boundary.
 * A TypeScript return type is not runtime proof of a successful transport result.
 * Keep an empty valid collection distinct from an unexpected response shape.
 */
function unwrapPayload(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid catalog response: expected an object");
  }
  const outer = value as Record<string, unknown>;
  if (outer.error != null) throw new Error("Catalog server error");
  const nested = outer.data ?? outer.result;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const inner = nested as Record<string, unknown>;
    if (inner.error != null) throw new Error("Catalog server error");
    return inner;
  }
  return outer;
}

export function requirePublishedCatalog<T extends { materials: unknown[]; count: number }>(value: unknown): T {
  const payload = unwrapPayload(value);
  if (!Array.isArray(payload.materials) ||
      typeof payload.count !== "number" ||
      !Number.isSafeInteger(payload.count) ||
      payload.count < 0) {
    throw new Error("Invalid published materials response: expected materials[] and count");
  }
  return payload as T;
}

export function requireTopicCatalog<T extends { subjects: unknown[]; topics: unknown[] }>(value: unknown): T {
  const payload = unwrapPayload(value);
  if (!Array.isArray(payload.subjects) || !Array.isArray(payload.topics)) {
    throw new Error("Invalid topic catalog response: expected subjects[] and topics[]");
  }
  return payload as T;
}
