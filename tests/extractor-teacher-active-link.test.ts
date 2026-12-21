import { beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  queried: [] as string[],
  privilegedFrom: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: unknown) => fn };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: state.privilegedFrom },
}));

import {
  getTeacherStudentDetail,
  getTeacherAnalytics,
  listTeacherLessons,
  listMyTeacherStudents,
} from "../src/lib/teacher.functions";

function client() {
  return {
    from(table: string) {
      const q: any = {
        select: () => q,
        eq: (field: string, value: unknown) => {
          state.queried.push(`${table}.${field}=${value}`);
          return q;
        },
        order: () => q,
        maybeSingle: async () => ({
          data: table === "teacher_profiles" ? { id: "teacher-profile" } : null,
          error: null,
        }),
        then: (resolve: (value: unknown) => unknown) =>
          resolve({ data: [], error: null }),
      };
      return q;
    },
  };
}

const context = { userId: "teacher", supabase: client() };

beforeEach(() => {
  state.queried = [];
  state.privilegedFrom.mockReset();
});

it("denies student detail unless the teacher-student link is active", async () => {
  await expect((getTeacherStudentDetail as any)({
    context,
    data: { student_profile_id: "6da98437-abb6-453a-9d92-f142a4da5218" },
  })).rejects.toThrow("No active link");
  expect(state.queried).toContain("teacher_student_links.status=active");
  expect(state.privilegedFrom).not.toHaveBeenCalled();
});

it("only requests active links before reading teacher lessons", async () => {
  expect(await (listTeacherLessons as any)({ context })).toEqual({ lessons: [] });
  expect(state.queried).toContain("teacher_student_links.status=active");
  expect(state.privilegedFrom).not.toHaveBeenCalled();
});

it("only requests active links before computing teacher analytics", async () => {
  const result = await (getTeacherAnalytics as any)({ context });
  expect(result.total_students).toBe(0);
  expect(state.queried).toContain("teacher_student_links.status=active");
  expect(state.privilegedFrom).not.toHaveBeenCalled();
});

it("does not privilege-hydrate a paused student's profile in the teacher list", async () => {
  const result = await (listMyTeacherStudents as any)({ context });
  expect(result.students).toEqual([]);
  expect(state.queried).toContain("teacher_student_links.status=active");
  expect(state.privilegedFrom).not.toHaveBeenCalled();
});
