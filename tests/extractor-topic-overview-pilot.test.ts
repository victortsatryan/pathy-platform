import { beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  objectiveIds: [] as string[],
  filters: [] as Array<{ table: string; expression: string }>,
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: unknown) => fn };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/extractor/topic-linking", () => ({
  getLinkedMaterialIds: async () => [],
  materialTopicOrFilter: (topicId: string) => `topic_id.eq.${topicId}`,
}));

import { getTopicOverview } from "../src/lib/materials.functions";

const topic = "cae9f1bd-11c0-413b-8df4-dc932d86a9e9";
const objective = "6da98437-abb6-453a-9d92-f142a4da5218";
const examTask = "7555fbec-be84-49c4-a61d-7cd4bc6b9804";

function client() {
  return {
    from(table: string) {
      const q: any = {
        select: () => q,
        eq: () => q,
        or: (expression: string) => {
          state.filters.push({ table, expression });
          return q;
        },
        order: () => q,
        limit: () => q,
        single: async () => ({ data: { id: topic, title: "Тема" }, error: null }),
        then: (resolve: (value: unknown) => unknown) =>
          resolve({
            data:
              table === "learning_objectives"
                ? state.objectiveIds.map((id) => ({ id }))
                : table === "tasks"
                  ? [{ id: examTask }]
                  : [],
            error: null,
          }),
      };
      return q;
    },
  };
}

beforeEach(() => {
  state.filters = [];
  state.objectiveIds = [];
});

it("includes a published exam-format task through its approved teaching objective", async () => {
  state.objectiveIds = [objective];
  const result = await (getTopicOverview as any)({
    data: { topic_id: topic },
    context: { supabase: client() },
  });
  expect(result.tasks).toEqual([{ id: examTask }]);
  const filter = state.filters.find((item) => item.table === "tasks")?.expression ?? "";
  expect(filter).toContain(`topic_id.eq.${topic}`);
  expect(filter).toContain(`learning_objective_id.in.(${objective})`);
});

it("keeps the direct-topic filter when no published objective is available", async () => {
  await (getTopicOverview as any)({
    data: { topic_id: topic },
    context: { supabase: client() },
  });
  expect(state.filters.find((item) => item.table === "tasks")?.expression).toBe(
    `topic_id.eq.${topic}`,
  );
});
