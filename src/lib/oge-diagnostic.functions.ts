import { createServerFn } from "@tanstack/react-start";
import { PATHY_TARGET_SUPABASE_URL, PATHY_TARGET_SUPABASE_PUBLISHABLE_KEY } from "@/integrations/supabase/pathy-target-config";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isAnswerCorrect } from "@/lib/answer-check";

export type DiagnosticTaskRow = {
  id: string;
  subjectId: string;
  subjectName: string;
  topicId: string | null;
  topicTitle: string | null;
  prompt: string;
  answerType: "single" | "multiple" | "text";
  options: string[];
  difficulty: string;
};

export type SubjectDiagnosticBundle = {
  subjectId: string;
  subjectName: string;
  weeklyTopics: Array<{ topicId: string | null; topicTitle: string }>;
  tasks: DiagnosticTaskRow[];
};

export type DiagnosticAnswerDetail = {
  taskId: string;
  taskNumber: number;
  taskType?: string | null;
  isCorrect: boolean;
  topicTitle: string | null;
  errorTitle?: string | null;
  prompt: string | null;
  answerType: string | null;
  userAnswer: string | string[] | null;
  correctAnswer: string | string[] | null;
  comment?: string | null;
};

export type DiagnosticHistoryItem = {
  id: string;
  source: "platform" | "external";
  subjectId: string;
  subjectName: string;
  date: string;
  score: number | null;
  maxScore: number | null;
  scorePercent: number | null;
  weakTopics: string[];
  strongTopics: string[];
  notes: string | null;
  autoSubmitted: boolean;
  diagnosticType: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  rawText: string | null;
  attachmentUrl: string | null;
  attachmentKind: string | null;
  details: DiagnosticAnswerDetail[];
};

const subjectIdSchema = z.object({ subjectId: z.string().uuid() });

function normalizeAnswer(value: unknown): string | string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") return value;
  if (value == null) return "";
  return String(value);
}

function mapTask(row: any): DiagnosticTaskRow {
  return {
    id: row.id,
    subjectId: row.subject_id,
    subjectName: row.subjects?.name ?? "",
    topicId: row.topic_id,
    topicTitle: row.topics?.title ?? null,
    prompt: row.prompt,
    answerType: (row.answer_type ?? "single") as "single" | "multiple" | "text",
    options: Array.isArray(row.options) ? row.options.map(String) : [],
    difficulty: row.difficulty ?? "medium",
  };
}

/** Loads tasks for a subject filtered by recently studied topic titles (this week). */
export const loadSubjectDiagnostic = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      subjectId: z.string().uuid(),
      weeklyTopicTitles: z.array(z.string()).default([]),
      limit: z.number().min(1).max(40).default(10),
    }),
  )
  .middleware([requireSupabaseAuth])
  .handler(async ({ data }) => {
    const { subjectId, weeklyTopicTitles, limit } = data;

    // Find topic ids matching the weekly topic titles for this subject (fuzzy: ilike).
    let topicIds: string[] = [];
    if (weeklyTopicTitles.length > 0) {
      const { data: topicRows } = await supabaseAdmin
        .from("topics")
        .select("id, title")
        .eq("subject_id", subjectId);
      if (topicRows) {
        const lowered = weeklyTopicTitles.map((t) => t.toLowerCase());
        topicIds = topicRows
          .filter((t) =>
            lowered.some(
              (w) => t.title.toLowerCase().includes(w) || w.includes(t.title.toLowerCase()),
            ),
          )
          .map((t) => t.id);
      }
    }

    let query = supabaseAdmin
      .from("tasks")
      .select("id, subject_id, topic_id, prompt, answer_type, options, difficulty, subjects(name), topics(title)")
      .eq("subject_id", subjectId)
      .eq("is_published", true)
      .limit(limit);

    if (topicIds.length > 0) {
      query = query.in("topic_id", topicIds);
    }

    const { data: rows, error } = await query;
    if (error) {
      console.error("loadSubjectDiagnostic error", error);
      return { tasks: [] as DiagnosticTaskRow[] };
    }

    return { tasks: (rows ?? []).map(mapTask) };
  });

/** Search the task pool to add a task manually. */
export const searchTasksForSubject = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      subjectId: z.string().uuid(),
      query: z.string().max(200).default(""),
      excludeIds: z.array(z.string().uuid()).default([]),
    }),
  )
  .middleware([requireSupabaseAuth])
  .handler(async ({ data }) => {
    let q = supabaseAdmin
      .from("tasks")
      .select("id, subject_id, topic_id, prompt, answer_type, options, difficulty, subjects(name), topics(title)")
      .eq("subject_id", data.subjectId)
      .eq("is_published", true)
      .limit(20);

    if (data.query.trim().length > 0) {
      q = q.ilike("prompt", `%${data.query.trim()}%`);
    }

    const { data: rows, error } = await q;
    if (error) {
      console.error("searchTasksForSubject", error);
      return { tasks: [] as DiagnosticTaskRow[] };
    }
    const filtered = (rows ?? []).filter((r) => !data.excludeIds.includes(r.id));
    return { tasks: filtered.map(mapTask) };
  });

const sessionResultSchema = z.object({
  subjectId: z.string().uuid(),
  autoSubmitted: z.boolean().default(false),
  answers: z.array(
    z.object({
      taskId: z.string().uuid(),
      studentAnswer: z.union([z.string(), z.array(z.string())]),
    }),
  ).min(1).max(40),
});

export const saveDiagnosticSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(sessionResultSchema)
  .handler(async ({ data, context }) => {
    const taskIds = data.answers.map((answer) => answer.taskId);
    if (new Set(taskIds).size !== taskIds.length) throw new Error("В диагностике есть повторяющиеся задания.");

    const { data: taskRows, error: taskError } = await (supabaseAdmin as any)
      .from("tasks")
      .select("id, subject_id, topic_id, prompt, answer_type, correct_answer, explanation, exam_task_number, topics(title)")
      .eq("subject_id", data.subjectId)
      .eq("is_published", true)
      .in("id", taskIds);
    if (taskError) throw new Error(taskError.message);
    if ((taskRows ?? []).length !== taskIds.length) {
      throw new Error("Одно или несколько заданий недоступны для этой диагностики.");
    }

    const tasksById = new Map<string, any>((taskRows ?? []).map((task: any) => [task.id, task]));
    const evaluated = data.answers.map((answer, index) => {
      const task = tasksById.get(answer.taskId);
      const hasAttempt = Array.isArray(answer.studentAnswer)
        ? answer.studentAnswer.some((value) => value.trim().length > 0)
        : answer.studentAnswer.trim().length > 0;
      return {
        taskId: task.id,
        taskNumber: task.exam_task_number ?? index + 1,
        isCorrect: hasAttempt && isAnswerCorrect(task.correct_answer, answer.studentAnswer) === true,
        topicTitle: task.topics?.title ?? null,
        prompt: task.prompt,
        answerType: task.answer_type ?? "single",
        userAnswer: answer.studentAnswer,
        correctAnswer: hasAttempt ? normalizeAnswer(task.correct_answer) : null,
        comment: hasAttempt ? task.explanation ?? null : null,
        ...(index === 0 ? { autoSubmitted: data.autoSubmitted } : {}),
      };
    });
    const correctCount = evaluated.filter((answer) => answer.isCorrect).length;
    const scorePercent = Math.round((correctCount / Math.max(evaluated.length, 1)) * 100);
    const topicTallies = new Map<string, { correct: number; total: number }>();
    for (const answer of evaluated) {
      const topic = answer.topicTitle ?? "Без темы";
      const tally = topicTallies.get(topic) ?? { correct: 0, total: 0 };
      tally.total += 1;
      tally.correct += answer.isCorrect ? 1 : 0;
      topicTallies.set(topic, tally);
    }
    const topicStats = [...topicTallies.entries()].map(([topic, tally]) => ({
      topic,
      correct: tally.correct,
      total: tally.total,
      percent: Math.round((tally.correct / tally.total) * 100),
    }));
    const weakTopics = topicStats.filter((topic) => topic.percent < 70).map((topic) => topic.topic);
    const strongTopics = topicStats.filter((topic) => topic.percent >= 80).map((topic) => topic.topic);

    const { error } = await (supabaseAdmin as any).from("diagnostic_sessions").insert({
      user_id: context.userId,
      subject_id: data.subjectId,
      diagnostic_type: "weekly_subject" as any,
      score: correctCount,
      max_score: evaluated.length,
      completed_at: new Date().toISOString(),
      answers: evaluated as any,
      weaknesses: weakTopics as any,
      strengths: strongTopics as any,
      recommendations: [] as any,
    });
    if (error) {
      console.error("saveDiagnosticSession", error);
      return { ok: false, error: error.message };
    }
    return {
      ok: true,
      result: { scorePercent, correctCount, topicStats, weakTopics, evaluatedTasks: evaluated },
    };
  });

const externalSchema = z.object({
  subjectId: z.string().uuid(),
  sourceName: z.string().min(1).max(200),
  takenOn: z.string().min(8),
  score: z.number().min(0).nullable().optional(),
  maxScore: z.number().min(0).nullable().optional(),
  scorePercent: z.number().min(0).max(100).nullable().optional(),
  weakTopics: z.array(z.string()).default([]),
  strongTopics: z.array(z.string()).default([]),
  notes: z.string().max(2000).optional().nullable(),
  sourceUrl: z.string().url().max(2000).optional().nullable(),
  rawText: z.string().max(20000).optional().nullable(),
  attachmentUrl: z.string().max(2000).optional().nullable(),
  attachmentKind: z.enum(["link", "text", "photo"]).optional().nullable(),
  taskDetails: z.array(
    z.object({
      taskNumber: z.number().int().min(1),
      taskType: z.string().max(120).optional().nullable(),
      topicTitle: z.string().max(240).optional().nullable(),
      errorTitle: z.string().max(240).optional().nullable(),
      userAnswer: z.string().max(1000).optional().nullable(),
      correctAnswer: z.string().max(1000).optional().nullable(),
      comment: z.string().max(1000).optional().nullable(),
    }),
  ).default([]),
});

export const saveExternalDiagnostic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(externalSchema)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("external_diagnostic_results" as any).insert({
      user_id: userId,
      subject_id: data.subjectId,
      source_name: data.sourceName,
      taken_on: data.takenOn,
      score: data.score ?? null,
      max_score: data.maxScore ?? null,
      score_percent: data.scorePercent ?? null,
      weak_topics: data.weakTopics,
      strong_topics: data.strongTopics,
      notes: data.notes ?? null,
      source_url: data.sourceUrl ?? null,
      raw_text: data.rawText ?? null,
      attachment_url: data.attachmentUrl ?? null,
      attachment_kind: data.attachmentKind ?? null,
      task_details: data.taskDetails as any,
    });
    if (error) {
      console.error("saveExternalDiagnostic", error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  });

export const deleteExternalDiagnostic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("external_diagnostic_results" as any).delete().eq("id", data.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });

export const listDiagnosticHistory = createServerFn({ method: "GET" })
  .handler(async () => {
    // Try to get auth, but return empty list gracefully if unauthenticated
    const { getRequest } = await import("@tanstack/react-start/server");
    const { createClient } = await import("@supabase/supabase-js");
    const request = getRequest();
    const authHeader = request?.headers?.get?.("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return { items: [] as DiagnosticHistoryItem[] };
    }
    const token = authHeader.replace("Bearer ", "");
    const supabase = createClient(
      PATHY_TARGET_SUPABASE_URL,
      PATHY_TARGET_SUPABASE_PUBLISHABLE_KEY,
      { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data: claimsData } = await supabase.auth.getClaims(token);
    const userId = claimsData?.claims?.sub;
    if (!userId) return { items: [] as DiagnosticHistoryItem[] };

    const [internal, external, subjects] = await Promise.all([
      supabase
        .from("diagnostic_sessions")
        .select("id, subject_id, score, max_score, weaknesses, strengths, completed_at, created_at, diagnostic_type, answers")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("external_diagnostic_results" as any)
        .select("id, subject_id, source_name, taken_on, score, max_score, score_percent, weak_topics, strong_topics, notes, created_at, source_url, raw_text, attachment_url, attachment_kind, task_details")
        .order("taken_on", { ascending: false })
        .limit(50),
      supabaseAdmin.from("subjects").select("id, name"),
    ]);

    const subjectMap = new Map<string, string>(
      (subjects.data ?? []).map((s) => [s.id, s.name]),
    );

    const items: DiagnosticHistoryItem[] = [];

    for (const row of (internal.data ?? []) as any[]) {
      const score = row.score == null ? null : Number(row.score);
      const max = row.max_score == null ? null : Number(row.max_score);
      const pct = score != null && max && max > 0 ? Math.round((score / max) * 100) : null;
      const rawAnswers: any[] = Array.isArray(row.answers) ? row.answers : [];
      const details: DiagnosticAnswerDetail[] = rawAnswers.map((a, idx) => ({
        taskId: String(a?.taskId ?? ""),
        taskNumber: Number(a?.taskNumber ?? idx + 1),
        taskType: a?.taskType ?? a?.answerType ?? null,
        isCorrect: Boolean(a?.isCorrect),
        topicTitle: a?.topicTitle ?? null,
        errorTitle: a?.errorTitle ?? null,
        prompt: a?.prompt ?? null,
        answerType: a?.answerType ?? null,
        userAnswer: a?.userAnswer ?? null,
        correctAnswer: a?.correctAnswer ?? null,
        comment: a?.comment ?? null,
      }));
      const autoFlag = rawAnswers.some((a) => a?.autoSubmitted === true);
      items.push({
        id: row.id,
        source: "platform",
        subjectId: row.subject_id,
        subjectName: subjectMap.get(row.subject_id) ?? "—",
        date: row.completed_at ?? row.created_at,
        score,
        maxScore: max,
        scorePercent: pct,
        weakTopics: Array.isArray(row.weaknesses) ? (row.weaknesses as any[]).map(String) : [],
        strongTopics: Array.isArray(row.strengths) ? (row.strengths as any[]).map(String) : [],
        notes: null,
        autoSubmitted: autoFlag,
        diagnosticType: row.diagnostic_type ?? null,
        sourceName: null,
        sourceUrl: null,
        rawText: null,
        attachmentUrl: null,
        attachmentKind: null,
        details,
      });
    }

    for (const row of (external.data ?? []) as any[]) {
      const score = row.score == null ? null : Number(row.score);
      const max = row.max_score == null ? null : Number(row.max_score);
      const rawDetails: any[] = Array.isArray(row.task_details) ? row.task_details : [];
      const details: DiagnosticAnswerDetail[] = rawDetails.map((d, idx) => ({
        taskId: `external-${row.id}-${idx}`,
        taskNumber: Number(d?.taskNumber ?? idx + 1),
        taskType: d?.taskType ?? null,
        isCorrect: !d?.errorTitle,
        topicTitle: d?.topicTitle ?? null,
        errorTitle: d?.errorTitle ?? null,
        prompt: null,
        answerType: d?.taskType ?? null,
        userAnswer: d?.userAnswer ?? null,
        correctAnswer: d?.correctAnswer ?? null,
        comment: d?.comment ?? null,
      }));
      items.push({
        id: row.id,
        source: "external",
        subjectId: row.subject_id,
        subjectName: subjectMap.get(row.subject_id) ?? "—",
        date: row.taken_on,
        score,
        maxScore: max,
        scorePercent: row.score_percent != null ? Number(row.score_percent) : null,
        weakTopics: Array.isArray(row.weak_topics) ? row.weak_topics.map(String) : [],
        strongTopics: Array.isArray(row.strong_topics) ? row.strong_topics.map(String) : [],
        notes: row.notes ?? null,
        autoSubmitted: false,
        diagnosticType: "external",
        sourceName: row.source_name ?? null,
        sourceUrl: row.source_url ?? null,
        rawText: row.raw_text ?? null,
        attachmentUrl: row.attachment_url ?? null,
        attachmentKind: row.attachment_kind ?? null,
        details,
      });
    }

    items.sort((a, b) => (a.date < b.date ? 1 : -1));
    return { items };
  });

export const listSubjects = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await supabaseAdmin
    .from("subjects")
    .select("id, name, slug, sort_order")
    .eq("is_public", true)
    .order("sort_order", { ascending: true });
  return { subjects: (data ?? []).map((s) => ({ id: s.id, name: s.name, slug: s.slug })) };
});
