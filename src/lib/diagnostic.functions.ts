import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { RELEASE_SUBJECT_IDS } from "@/lib/release-scope";
import { isAnswerCorrect } from "@/lib/answer-check";
import { assignedRevisionVisible } from "@/lib/assigned-revision.server";

// ---------------- Helpers ----------------

async function ensureProfile(sb: any, userId: string) {
  let { data: profile } = await sb
    .from("student_profiles")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!profile) {
    const r = await sb
      .from("student_profiles")
      .insert({ user_id: userId })
      .select("id")
      .single();
    if (r.error) throw r.error;
    profile = r.data;
  }
  return profile as { id: string };
}

function checkAnswer(task: any, studentAnswer: string | null): boolean | null {
  return isAnswerCorrect(task?.correct_answer, studentAnswer);
}

function mistakeTypeFor(subjectSlug: string | undefined): string {
  switch (subjectSlug) {
    case "mathematics":
      return "calculation_error";
    case "russian":
      return "grammar_error";
    case "english":
      return "vocabulary_gap";
    case "biology":
      return "concept_gap";
    default:
      return "other";
  }
}


// The only privileged read here uses IDs from a server-pinned manifest after
// ownership was established by the caller. No keys are returned to a browser.
async function readPinnedDiagnosticTasks(session: any, userId: string) {
  const admin = supabaseAdmin as any;
  const { data: pin, error } = await admin.rpc("pin_diagnostic_revisions", {
    p_user_id:userId, p_test_id:session.diagnostic_test_id, p_profile_id:session.student_profile_id,
    p_session_id:session.id,
  });
  if (error) throw new Error(error.message);
  const items = pin?.manifest?.items as {task_id:string;points:number;order_index:number}[] | undefined;
  if (!items?.length) throw new Error("Состав диагностики недоступен.");
  const ids = items.map(item=>item.task_id);
  const {data:rows,error:readError}=await admin.from("tasks")
    .select("id,prompt,answer_type,options,exam_task_number,topic_id,correct_answer,is_published,revision_state,revision_events,topic:topics(id,title)")
    .in("id",ids);
  if (readError) throw new Error(readError.message);
  const byId=new Map<string,any>((rows??[]).map((row:any)=>[row.id,row]));
  return items.map(item=>({ ...item, task:byId.get(item.task_id) }));
}

// ---------------- Catalog ----------------

export const listAvailableDiagnostics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        subject_id: z.string().uuid().optional(),
        diagnostic_type: z.string().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    let q = sb
      .from("diagnostic_tests")
      .select(
        "id, title, description, diagnostic_type, duration_minutes, subject:subjects(id, slug, name, exam_type), program:subject_programs(id, title, exam_type, grade)",
      )
      .eq("is_public", true)
      // Pre-release: only diagnostics of the shipped program are visible.
      .in("subject_id", RELEASE_SUBJECT_IDS)
      .order("created_at", { ascending: false });
    if (data.subject_id) q = q.eq("subject_id", data.subject_id);
    if (data.diagnostic_type) q = q.eq("diagnostic_type", data.diagnostic_type);
    const { data: rows, error } = await q;
    if (error) throw error;
    const tests = (rows ?? []) as any[];
    if (tests.length === 0) return [];

    // Attempt status is strictly personal: only sessions of the current user
    // for that exact diagnostic_test_id count.
    const { data: sessions } = await sb
      .from("diagnostic_sessions")
      .select("id, diagnostic_test_id, status, score_percent, completed_at, started_at")
      .eq("user_id", context.userId)
      .in(
        "diagnostic_test_id",
        tests.map((t) => t.id),
      )
      .order("started_at", { ascending: false });

    const byTest = new Map<string, any[]>();
    for (const s of (sessions ?? []) as any[]) {
      if (!s.diagnostic_test_id) continue;
      const list = byTest.get(s.diagnostic_test_id) ?? [];
      list.push(s);
      byTest.set(s.diagnostic_test_id, list);
    }

    return tests.map((t) => {
      const own = byTest.get(t.id) ?? [];
      const active = own.find((s) => s.status === "in_progress");
      const done = own.find((s) => s.status === "completed");
      return {
        ...t,
        attempt_status: active ? "in_progress" : done ? "completed" : "none",
        attempt_session_id: active?.id ?? done?.id ?? null,
        attempt_score_percent: done?.score_percent ?? null,
        attempt_completed_at: done?.completed_at ?? null,
      };
    });
  });

// ---------------- Start / Resume ----------------

export const startDiagnosticSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ diagnostic_test_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const profile = await ensureProfile(sb, context.userId);

    const { data: test, error: tErr } = await sb
      .from("diagnostic_tests")
      .select("id, subject_id, program_id, diagnostic_type")
      .eq("id", data.diagnostic_test_id).eq("is_public",true).in("subject_id",RELEASE_SUBJECT_IDS)
      .single();
    if (tErr) throw tErr;

    // student_subject (auto if missing)
    let studentSubjectId: string | null = null;
    const { data: ss } = await sb
      .from("student_subjects")
      .select("id")
      .eq("student_profile_id", profile.id)
      .eq("subject_id", test.subject_id)
      .maybeSingle();
    if (ss) studentSubjectId = ss.id;

    // Creation and revision pinning happen in the same locked transaction.
    const { data: pinned, error: pinError } = await (supabaseAdmin as any).rpc("pin_diagnostic_revisions", {
      p_user_id:context.userId,p_test_id:test.id,p_profile_id:profile.id,p_student_subject_id:studentSubjectId,
    });
    if (pinError) throw new Error(pinError.message);
    if (!pinned?.id) throw new Error("Не удалось открыть диагностику.");
    return { session_id:pinned.id };
  });

export const getDiagnosticSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ session_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const { data: session, error: sErr } = await sb
      .from("diagnostic_sessions")
      .select(
        "id, status, diagnostic_test_id, student_profile_id, diagnostic_type, score, max_score, score_percent, summary, ai_summary, completed_at, subject:subjects(id, slug, name), diagnostic_test:diagnostic_tests(id, title, description, duration_minutes)",
      )
      .eq("id", data.session_id)
      .eq("user_id", context.userId)
      .single();
    if (sErr) throw sErr;

    // Completed sessions are displayed from their saved results, not today's
    // test membership. Never pin an invented historical manifest.
    const pinned = session.status === "completed" ? [] : await readPinnedDiagnosticTasks(session,context.userId);
    const items = pinned.map(({task,order_index,points})=>{
      if (!assignedRevisionVisible(task,"task")) throw new Error("Редакция задания недоступна.");
      return {order_index,points,task:{id:task.id,prompt:task.prompt,answer_type:task.answer_type,options:task.options,
        exam_task_number:task.exam_task_number,topic_id:task.topic_id,topic:task.topic}};
    });

    const { data: answers } = await sb
      .from("diagnostic_answers")
      .select("task_id, student_answer, is_correct, points_awarded, max_points, mistake_type")
      .eq("diagnostic_session_id", data.session_id);

    return {
      session,
      tasks: items ?? [],
      answers: answers ?? [],
    };
  });

// ---------------- Complete ----------------

const completeSchema = z.object({
  session_id: z.string().uuid(),
  answers: z
    .array(
      z.object({
        task_id: z.string().uuid(),
        student_answer: z.string().nullable(),
      }),
    )
    .min(1)
    .max(500),
});

export const completeDiagnosticSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => completeSchema.parse(input))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;

    const { data: session, error: sErr } = await sb
      .from("diagnostic_sessions")
      .select(
        "id, user_id, student_profile_id, subject_id, program_id, diagnostic_test_id, status, subject:subjects(slug)",
      )
      .eq("id", data.session_id)
      .eq("user_id", context.userId)
      .single();
    if (sErr) throw sErr;
    if (session.status === "completed") {
      // Idempotent: just return aggregates
      const { data: topics } = await sb
        .from("diagnostic_topic_results")
        .select("*, topic:topics(title)")
        .eq("diagnostic_session_id", data.session_id);
      return { session, topicResults: topics ?? [] };
    }

    const profileId = session.student_profile_id as string | null;
    if (!profileId) throw new Error("Missing student profile on session");

    const subjectSlug = session.subject?.slug as string | undefined;
    const baseMistake = mistakeTypeFor(subjectSlug);

    const testTasks = await readPinnedDiagnosticTasks(session,context.userId);
    const tasksMap = new Map<string,any>();
    for (const tt of testTasks) {
      if (!assignedRevisionVisible(tt.task,"task")) throw new Error("Редакция задания недоступна.");
      tasksMap.set(tt.task_id,{...tt.task,max_points:tt.points});
    }

    // Validate: at least one non-empty answer
    const nonEmpty = data.answers.filter((a) => a.student_answer && a.student_answer.trim() !== "");
    if (nonEmpty.length === 0) {
      throw new Error("Нельзя завершить диагностику без ответов");
    }

    // Build answer rows + per-task correctness
    type AnswerRow = {
      diagnostic_session_id: string;
      task_id: string;
      student_answer: string | null;
      is_correct: boolean | null;
      points_awarded: number;
      max_points: number;
      checked_by: string;
      mistake_type: string | null;
      mistake_description: string | null;
      answer_key_snapshot: unknown;
    };
    const answerRows: AnswerRow[] = [];
    if (new Set(data.answers.map((a) => a.task_id)).size !== data.answers.length) {
      throw new Error("Повторяющееся задание в диагностике.");
    }
    for (const ans of data.answers) if (!tasksMap.has(ans.task_id)) throw new Error("Задание не входит в диагностику.");
    const submitted = new Map(data.answers.map(a=>[a.task_id,a.student_answer]));
    // Unanswered pinned tasks count toward the denominator, even if the
    // caller omitted them. The full set is verified by the atomic RPC.
    for (const [taskId,task] of tasksMap) {
      const ans = {task_id:taskId,student_answer:submitted.get(taskId) ?? null};
      const maxP = Number(task.max_points ?? 1);
      const isCorrect = checkAnswer(task, ans.student_answer);
      const points = isCorrect === true ? maxP : 0;

      answerRows.push({
        diagnostic_session_id: data.session_id,
        task_id: ans.task_id,
        student_answer: ans.student_answer,
        is_correct: isCorrect,
        points_awarded: points,
        max_points: maxP,
        checked_by: "auto",
        mistake_type: isCorrect === false ? baseMistake : null,
        mistake_description: isCorrect === false ? "Неправильный ответ в диагностике" : null,
        answer_key_snapshot: task.correct_answer ?? null,
      });
    }

    // All derived progress, results, mistakes and session state commit under
    // one server-only transaction. No client-supplied score is accepted.
    const { data: closed, error: cErr } = await (supabaseAdmin as any).rpc("complete_diagnostic_atomic", {
      p_session_id: data.session_id, p_user_id: context.userId, p_answers: answerRows,
    });
    if (cErr) throw cErr;
    if (!closed) throw new Error("Не удалось завершить диагностику.");

    // Final aggregates with topic titles
    const { data: topicResults } = await sb
      .from("diagnostic_topic_results")
      .select("*, topic:topics(id, title)")
      .eq("diagnostic_session_id", data.session_id);

    return { session: closed, topicResults: topicResults ?? [] };
  });

// ---------------- Results / History ----------------

export const getDiagnosticResults = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ session_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const { data: session, error } = await sb
      .from("diagnostic_sessions")
      .select(
        "id, status, score, max_score, score_percent, summary, ai_summary, completed_at, subject:subjects(id, slug, name), diagnostic_test:diagnostic_tests(id, title, diagnostic_type)",
      )
      .eq("id", data.session_id)
      .eq("user_id", context.userId)
      .single();
    if (error) throw error;
    if (session.status !== "completed") {
      throw new Error("Результаты появятся после завершения диагностики.");
    }

    const { data: topicResults } = await sb
      .from("diagnostic_topic_results")
      .select("*, topic:topics(id, title)")
      .eq("diagnostic_session_id", data.session_id)
      .order("score_percent");

    const { data: answers, error: answersError } = await sb
      .from("diagnostic_answers")
      .select("task_id, student_answer, is_correct, mistake_type, points_awarded, max_points")
      .eq("diagnostic_session_id", data.session_id);
    if (answersError) throw answersError;

    const snapshots = await (supabaseAdmin as any).from("diagnostic_answers")
      .select("task_id,answer_key_snapshot").eq("diagnostic_session_id",data.session_id);
    if (snapshots.error) throw snapshots.error;
    const keysById = new Map<string,any>((snapshots.data??[]).map((r:any)=>[r.task_id,r.answer_key_snapshot]));
    const answerTaskIds = [...new Set((answers ?? []).map((answer: any) => answer.task_id as string))];
    const { data: tasks, error: tasksError } = answerTaskIds.length > 0
      ? await (supabaseAdmin as any)
          .from("tasks")
          .select("id, prompt, exam_task_number, is_published, revision_state, revision_events, topics(id, title)")
          .in("id", answerTaskIds)
      : { data: [], error: null };
    if (tasksError) throw tasksError;
    const tasksById = new Map<string, any>((tasks ?? []).map((task: any) => [task.id, task]));

    const taskResults = ((answers ?? []) as any[])
      .map((a) => {
        const raw = tasksById.get(a.task_id);
        const task = assignedRevisionVisible(raw,"task") ? raw : null;
        const key = task ? keysById.get(a.task_id) : null;
        return {
        task_id: a.task_id as string,
        exam_task_number: (task?.exam_task_number ?? null) as number | null,
        prompt: (task?.prompt ?? "") as string,
        topic_title: (task?.topics?.title ?? null) as string | null,
        student_answer: (a.student_answer ?? null) as string | null,
        correct_answer:
          typeof a.student_answer === "string" && a.student_answer.trim() !== ""
            ? typeof key === "string"
              ? key
              : key != null
                ? JSON.stringify(key)
                : null
            : null,
        is_correct: (a.is_correct ?? null) as boolean | null,
      }})
      .sort((x, y) => (x.exam_task_number ?? 999) - (y.exam_task_number ?? 999));

    const strongNumbers = taskResults
      .filter((t) => t.is_correct === true && t.exam_task_number != null)
      .map((t) => t.exam_task_number as number);
    const weakNumbers = taskResults
      .filter((t) => t.is_correct !== true && t.exam_task_number != null)
      .map((t) => t.exam_task_number as number);

    const mistakes = ((answers ?? []) as any[]).filter((a) => a.is_correct === false);
    const weak = (topicResults ?? []).filter((r: any) => r.score_percent < 50);

    return {
      session,
      topicResults: topicResults ?? [],
      taskResults,
      strongNumbers,
      weakNumbers,
      correctCount: taskResults.filter((t) => t.is_correct === true).length,
      totalCount: taskResults.length,
      mistakes,
      weak,
    };
  });

export const listMyDiagnosticHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as any;
    const { data, error } = await sb
      .from("diagnostic_sessions")
      .select(
        "id, status, score, max_score, score_percent, completed_at, started_at, diagnostic_type, subject:subjects(name), diagnostic_test:diagnostic_tests(title)",
      )
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw error;
    return data ?? [];
  });
