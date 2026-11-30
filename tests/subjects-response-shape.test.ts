import { describe, expect, it } from "vitest";
import { requireArrayResponse } from "../src/lib/query/require-array-response";

describe("student subjects response contracts", () => {
  const subjects = [{ id: "s1", subject: { id: "math", name: "Математика" } }];
  const analytics = [{ subject_id: "math", avg_mastery: 64, topics_total: 10 }];

  it("preserves a direct subjects array", () => {
    expect(requireArrayResponse(subjects, "student subjects")).toEqual(subjects);
  });

  it("reads standard collection envelopes, without treating them as objects", () => {
    expect(requireArrayResponse({ data: analytics }, "subject analytics")).toEqual(analytics);
    expect(requireArrayResponse({ rows: subjects }, "student subjects")).toEqual(subjects);
    expect(requireArrayResponse({ result: analytics }, "subject analytics")).toEqual(analytics);
  });

  it("preserves legitimate empty collections", () => {
    expect(requireArrayResponse([], "student subjects")).toEqual([]);
    expect(requireArrayResponse({ data: [] }, "subject analytics")).toEqual([]);
  });

  it("rejects malformed responses instead of calling .map on an object", () => {
    expect(() => requireArrayResponse({ message: "unexpected" }, "subject analytics"))
      .toThrow(/expected an array/);
    expect(() => requireArrayResponse(null, "student subjects"))
      .toThrow(/expected an array/);
    expect(() => requireArrayResponse({ error: "unauthorized", data: [] }, "student subjects"))
      .toThrow(/error response/);
  });
});
