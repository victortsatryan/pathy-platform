import { describe, expect, it, vi } from "vitest";
import { findPublishedPcsKnowledge } from "../src/lib/pcs/published-knowledge.server";
const subject = "10000000-0000-4000-8000-000000000001";
const program = "10000000-0000-4000-8000-000000000002";
const topic = "10000000-0000-4000-8000-000000000003";
const wrongTopic = "10000000-0000-4000-8000-000000000004";
const admin = "10000000-0000-4000-8000-000000000005";
const student = "10000000-0000-4000-8000-000000000006";
const pilot = "10000000-0000-4000-8000-000000000007";
const otherProgram = "10000000-0000-4000-8000-000000000008";

const fixture = () => ({
  metadata: { id: "SYN-K-001", version: "1", status: "draft", education_system: "test",
    program, subject, topic, grade: "11", subtopic: null, learning_objective: "SYN-S-001" },
  knowledge: { question: "Synthetic question", intuition: "Intuition", rule: "Rule", why: "Reason", self_check: "Check" },
  examples: {
    correct: [{ id: "EX1", statement: "Example one", explanation: "Explanation one" }, { id: "EX2", statement: "Example two", explanation: "Explanation two" }],
    incorrect: [{ id: "EX3", statement: "Incorrect", explanation: "Why incorrect", correction: "Corrected", mistake_id: "M1" }],
    counter_examples: [{ id: "EX4", statement: "Boundary", explanation: "Different rule" }],
  },
  typical_mistakes: { mistakes: [{ id: "M1", description: "Mistake", reason: "Reason", how_to_avoid: "Avoid" }] },
  relations: { prerequisites: ["SYN-K-002"], related: ["SYN-K-003"], next: [] as string[] },
  references: [{ type: "author", title: "Synthetic source", year: 2026, url: null }],
});


const row = (overrides: Record<string,unknown> = {}) => {
  const p = fixture();
  p.metadata.status = "published";
  p.knowledge.question = "How to explain a synthetic alternating root?";
  p.knowledge.rule = "Synthetic alternating root rule";
  return { id: "synthetic-row", topic_id: topic, pcs_key: p.metadata.id, pcs_version: "2.0",
    objective_type: "knowledge", status: "published", is_public: true, version: 1, source_json: p, ...overrides };
};
function mockClient(rows: unknown[], error: unknown = null) {
  const chain: any = { select: vi.fn(() => chain), eq: vi.fn(() => chain), or: vi.fn(() => chain),
    order: vi.fn(() => chain), limit: vi.fn(async () => ({ data: rows, error })) };
  return { from: vi.fn(() => chain), chain };
}
describe("published PCS knowledge retrieval", () => {
  it("uses all publication predicates, validates canonical content and omits legacy, draft and mismatched rows", async () => {
    const wrong = row(); wrong.source_json.metadata.status = "draft";
    const invalid = row(); (invalid.source_json.knowledge as any).rule = "";
    const db = mockClient([row(), row({status:"draft"}), row({is_public:false}), row({objective_type:"skill"}), row({pcs_version:null}), wrong, invalid, row({pcs_key:"other"})]);
    const result = await findPublishedPcsKnowledge(db, "alternating root");
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id:"SYN-K-001", version:"1.0", rule:"Synthetic alternating root rule" });
    expect(result[0]).not.toHaveProperty("source_json");
    expect(result[0]).not.toHaveProperty("pcs_editorial");
    expect(db.from).toHaveBeenCalledWith("learning_objectives");
    for (const [field,value] of [["objective_type","knowledge"],["pcs_version","2.0"],["status","published"],["is_public",true]]) expect(db.chain.eq).toHaveBeenCalledWith(field,value);
    expect(db.chain.select.mock.calls[0][0]).not.toContain("correct_answer");
  });
  it("does not scan for empty or generic queries; sanitizes query syntax", async () => {
    const db=mockClient([row()]);
    expect(await findPublishedPcsKnowledge(db,"как это правило")).toEqual([]);
    expect(db.from).not.toHaveBeenCalled();
    await findPublishedPcsKnowledge(db, "root,%)");
    expect(db.chain.or.mock.calls[0][0]).toContain("title.ilike.%root%");
    expect(db.chain.or.mock.calls[0][0]).not.toContain(")");
  });
  it("returns bounded context and fails closed on lookup errors", async () => {
    const db=mockClient(Array.from({length:20},(_,i)=>{ const r=row(); r.pcs_key="SYN-K-"+(100+i); r.source_json.metadata.id=r.pcs_key; return r; }));
    expect((await findPublishedPcsKnowledge(db,"root")).length).toBeLessThanOrEqual(4);
    await expect(findPublishedPcsKnowledge(mockClient([],{}),"root")).rejects.toThrow("Published PCS lookup failed");
  });
});
