import { describe, expect, it } from "vitest";
import { requirePublishedCatalog, requireTopicCatalog } from "../src/lib/query/published-catalog-contract";

describe("published materials UI response boundary", () => {
  const valid = { count: 2, materials: [{ id: "m1" }, { id: "m2" }] };
  const topics = { role: "teacher", subjects: [{ id: "s1" }], topics: [{ id: "t1" }] };

  it("accepts normal and empty published content", () => {
    expect(requirePublishedCatalog(valid)).toEqual(valid);
    expect(requirePublishedCatalog({ count: 0, materials: [] })).toEqual({ count: 0, materials: [] });
  });

  it("accepts standard server transport envelopes", () => {
    expect(requirePublishedCatalog({ data: valid })).toEqual(valid);
    expect(requirePublishedCatalog({ result: valid })).toEqual(valid);
    expect(requireTopicCatalog({ data: topics })).toEqual(topics);
  });

  it("rejects missing materials, missing count, non-array and error payloads", () => {
    for (const invalid of [{ count: 0 }, { count: 0, materials: null }, { materials: [] },
      { count: 1, materials: {} }, { count: "2", materials: [] }, { error: "403", data: valid }, null]) {
      expect(() => requirePublishedCatalog(invalid)).toThrow();
    }
  });

  it("rejects malformed subjects/topics instead of crashing map/filter", () => {
    expect(requireTopicCatalog(topics)).toEqual(topics);
    expect(() => requireTopicCatalog({ topics: [] })).toThrow();
    expect(() => requireTopicCatalog({ subjects: [], topics: null })).toThrow();
  });
});
