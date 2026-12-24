import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  admin: true, roleError: false, reads: 0, writes: 0, filters: [] as unknown[],
  calls: [] as any[], state: "draft", fingerprint: "a".repeat(32),
  events: [] as any[], kind: "task", dbError: null as string | null,
}));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const c = { middleware: () => c, inputValidator: () => c, handler: (fn: unknown) => fn }; return c;
}}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  from: (table: string) => {
    mock.reads++;
    const row = { id: "id", task_key: "sample-key", title: "Example", content_text: "Example text",
      prompt: "Example question", answer_type: "text", correct_answer: "synthetic secret",
      revision_label: "1.0", revision_state: mock.state, revision_events: mock.events,
      is_published: mock.state === "published", is_public: mock.state === "published", status: mock.state };
    let selected = "";
    const q: any = {
      select: (v: string) => { selected = v; return q; },
      eq: (...args: unknown[]) => { mock.filters.push(args); return q; },
      ilike: (...args: unknown[]) => { mock.filters.push(args); return q; },
      order: () => q, limit: () => q,
      maybeSingle: async () => ({ data: row, error: null }),
      then: (resolve: any) => resolve({ data: [selected === "*" ? row : {
        id: row.id, task_key: row.task_key, title: row.title, revision_state: row.revision_state,
      }], error: null }),
    }; return q;
  },
  rpc: async (name: string, params: any) => {
    mock.calls.push({ name, params, actor: "trusted-reader" });
    if (name !== "content_revision_fingerprint") throw new Error("Trusted reader must never publish");
    return { data: mock.fingerprint, error: null };
  },
}}));
import { findEditorialTasks, getEditorialRevision, transitionEditorialRevision } from "../src/lib/content-catalog.functions";
const context = () => ({ userId: "actual-user", supabase: { rpc: async (name: string, params: any) => {
  mock.calls.push({ name, params, actor: "signed-user" });
  if (name === "has_role") return { data: mock.admin, error: mock.roleError ? { message: "role error" } : null };
  if (name !== "content_revision_transition") throw new Error("Unexpected signed RPC");
  mock.writes++;
  if (mock.dbError) return { data: null, error: { message: mock.dbError } };
  if (params.p_fingerprint !== mock.fingerprint) return { data: null, error: { message: "Content changed; reload before review" } };
  const last = mock.events.at(-1);
  if (mock.state === params.p_next && last?.from === params.p_expected_state && last?.note === params.p_note)
    return { data: { id: params.p_id, state: mock.state, fingerprint: mock.fingerprint }, error: null };
  if (mock.state !== params.p_expected_state) return { data: null, error: { message: "Invalid editorial transition" } };
  mock.events.push({ from: mock.state, to: params.p_next, note: params.p_note });
  mock.state = params.p_next;
  return { data: { id: params.p_id, state: mock.state, fingerprint: mock.fingerprint }, error: null };
}}});
const read = (kind = "task") => (getEditorialRevision as any)({ data: { kind, id: "id" }, context: context() });
const search = (data: any = { key: "sample" }) => (findEditorialTasks as any)({ data, context: context() });
const move = (expected: string, next: string, rest: Record<string, unknown> = {}) =>
  (transitionEditorialRevision as any)({ data: { kind: "task", id: "id", expected, next,
    fingerprint: "a".repeat(32), rights: "", keyReviewed: false, ...rest }, context: context() });
beforeEach(() => Object.assign(mock, { admin: true, roleError: false, reads: 0, writes: 0, filters: [],
  calls: [], state: "draft", fingerprint: "a".repeat(32), events: [], dbError: null }));
describe("admin-only DAT-03 catalog adapter", () => {
  it.each([false, true])("denies non-admin or role lookup failure before privileged reads/writes (%s)", async roleError => {
    mock.admin = roleError; mock.roleError = roleError;
    await expect(read()).rejects.toThrow("только администратору");
    await expect(search()).rejects.toThrow("только администратору");
    await expect(move("draft", "review")).rejects.toThrow("только администратору");
    expect(mock.reads).toBe(0); expect(mock.writes).toBe(0);
  });
  it("lists drafts without answer keys; exact review detail includes key only after role check", async () => {
    const list = await search({ key: "sample", topic_id: "topic", objective_id: "objective" });
    expect(list.tasks[0]).toMatchObject({ state: "draft", key: "sample-key" });
    expect(JSON.stringify(list)).not.toContain("synthetic secret");
    expect(mock.filters).toEqual([["task_key","sample%"],["topic_id","topic"],["learning_objective_id","objective"]]);
    const row = await read();
    expect(row).toMatchObject({ answer: "synthetic secret", fingerprint: "a".repeat(32), state: "draft" });
    expect(mock.calls.at(-1)).toMatchObject({ name: "content_revision_fingerprint", actor: "trusted-reader" });
    expect((await read("material")).answer).toBeNull();
  });
  it("requires explicit rights and key confirmation, never skips review", async () => {
    await expect(move("draft","published")).rejects.toThrow("Недопустимый");
    await move("draft","review");
    await expect(move("review","approved")).rejects.toThrow("основание");
    await expect(move("review","approved",{ rights: "Original work" })).rejects.toThrow("ключа");
    expect(mock.writes).toBe(1);
    await move("review","approved",{ rights: "Original work", keyReviewed: true });
    await move("approved","published");
    expect(mock.events.map(e => e.to)).toEqual(["review","approved","published"]);
    expect(mock.events[1].note).toContain("Ключ ответа проверен");
    expect(mock.calls.filter(c => c.name === "content_revision_transition").every(c => c.actor === "signed-user")).toBe(true);
  });
  it("passes the reviewed fingerprint unchanged and propagates stale state/content denial", async () => {
    mock.fingerprint = "b".repeat(32);
    await expect(move("draft","review")).rejects.toThrow("Content changed");
    expect(mock.calls.at(-1).params.p_fingerprint).toBe("a".repeat(32));
    expect(mock.events).toHaveLength(0);
    mock.fingerprint = "a".repeat(32); mock.state = "review";
    await expect(move("draft","review",{ rights: "different" })).rejects.toThrow("Invalid editorial transition");
  });
  it("uses the single writer and preserves its idempotent retry", async () => {
    await move("draft","review"); await move("draft","review");
    expect(mock.events).toHaveLength(1);
    expect(mock.writes).toBe(2);
  });
});