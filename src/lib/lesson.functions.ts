import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isAnswerCorrect } from "@/lib/answer-check";
import { assignedRevisionVisible, publicAssignedRevision } from "@/lib/assigned-revision.server";
import { canReadLessonDetails } from "@/lib/access-control";
import { LESSON_THEORY_MATERIAL_TYPES, getLinkedMaterialIds, materialTopicOrFilter } from "@/lib/extractor/topic-linking";
import { isTaskAssignedToLesson } from "@/lib/lesson-security";
import { completeLessonForUser } from "@/lib/lesson-completion.server";
import { isStandaloneTopicPath } from "@/lib/learning-path-kind";

// Shared by route creation and calendar/path generation; the authenticated
// identity and RLS-scoped client always come from the server handler.
export async function buildLessonFromPathItemForUser(context: any, pathItemId: string, initializeAssignments = true) {
    const sb = context.supabase;

    const { data: item, error: iErr } = await sb
      .from("learning_path_items")
      .select("*")
      .eq("id", pathItemId)
      .eq("user_id", context.userId)
      .single();
    if (iErr) throw new Error(iErr.message);

    // Check if a lesson already exists for this item
    const existing = await sb
      .from("lessons")
      .select("id, status")
      .eq("learning_path_item_id", pathItemId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    let lessonId = existing.data?.id as string | undefined;
    if (lessonId && existing.data?.status === "completed") return { lesson_id: lessonId };

    if (!lessonId) {
      const ins = await (supabaseAdmin as any)
        .from("lessons")
        .insert({
          user_id: context.userId,
          student_profile_id: item.student_profile_id,
          learning_path_id: item.learning_path_id,
          learning_path_item_id: item.id,
          subject_id: item.subject_id,
          topic_id: item.topic_id,
          program_id: item.program_id,
          learning_objective_id: item.learning_objective_id,
          lesson_date: item.planned_date ?? new Date().toISOString().slice(0, 10),
          title: item.title,
          goal: `Изучить тему: ${item.title}`,
          description: item.description,
          duration_minutes: item.duration_minutes,
        })
        .select("id")
        .single();
      if (ins.error) {
        if (ins.error.code !== "23505") throw new Error(ins.error.message);
        // Another request won the unique path-item insert. Only return the
        // authenticated owner's same item, never an unrelated constraint hit.
        const winner = await sb.from("lessons").select("id, status")
          .eq("learning_path_item_id", pathItemId).eq("user_id", context.userId).maybeSingle();
        if (winner.error) throw new Error(winner.error.message);
        if (!winner.data?.id) throw new Error("Не удалось безопасно открыть занятие.");
        lessonId = winner.data.id;
        if (winner.data.status === "completed") return { lesson_id: lessonId };
      } else {
        lessonId = ins.data.id;
      }
    }

    // Calendar generation only creates the shell; content is selected on open.
    if (!initializeAssignments) return { lesson_id: lessonId };

    // Get mastery for this topic
    let mastery = 0;
    if (item.topic_id) {
      const { data: prog } = await sb
        .from("student_topic_progress")
        .select("mastery_score")
        .eq("student_profile_id", item.student_profile_id)
        .eq("topic_id", item.topic_id)
        .maybeSingle();
      mastery = prog?.mastery_score ?? 0;
    }

    // ---- Materials: theory first, then practice from the same topic ----
    // The library stores practice items as materials (material_type = 'task'),
    // so a lesson mixes explanation + exercises instead of coming out empty.
    const theoryCount = mastery < 30 ? 3 : mastery < 70 ? 2 : 1;
    const practiceCount = mastery < 30 ? 3 : mastery < 70 ? 5 : 6;

    const picked: { id: string }[] = [];
    if (item.topic_id) {
      const linkedIds = await getLinkedMaterialIds(sb, item.topic_id);
      const topicFilter = materialTopicOrFilter(item.topic_id, linkedIds);
      const [{ data: theory }, { data: practice }] = await Promise.all([
        sb
          .from("materials")
          .select("id, difficulty")
          .or(topicFilter)
          .eq("status", "published")
          .eq("is_public", true)
          .eq("subject_id", item.subject_id)
          .in("material_type", [...LESSON_THEORY_MATERIAL_TYPES])
          .order("difficulty", { ascending: true, nullsFirst: true })
          .limit(theoryCount),
        sb
          .from("materials")
          .select("id, difficulty")
          .or(topicFilter)
          .eq("status", "published")
          .eq("is_public", true)
          .eq("subject_id", item.subject_id)
          .in("material_type", ["task", "practice", "exercise_set", "test"])
          .order("difficulty", { ascending: true, nullsFirst: true })
          .limit(practiceCount),
      ]);
      picked.push(...(theory ?? []), ...(practice ?? []));
      // No subject-level fallback on purpose: a lesson for "Задание N ЕГЭ" must
      // only contain content of that exact topic, otherwise the student gets
      // irrelevant material.
    }


    // ---- Interactive tasks (auto-checked) ----
    const taskCount = mastery < 30 ? 4 : mastery < 70 ? 6 : 4;
    let tasks: { id: string }[] = [];
    if (item.topic_id) {
      // An approved PCS objective can bind a task to this educational topic
      // while the task retains its separate examination-format topic_id.
      const objectives = await sb.from("learning_objectives").select("id")
        .eq("topic_id", item.topic_id).eq("status", "published").eq("is_public", true);
      if (objectives.error) throw new Error(objectives.error.message);
      const ids = (objectives.data ?? []).map((o: { id: string }) => o.id);
      const filter = ids.length
        ? `topic_id.eq.${item.topic_id},learning_objective_id.in.(${ids.join(",")})`
        : `topic_id.eq.${item.topic_id}`;
      const result = await sb.from("tasks").select("id").or(filter)
        .eq("subject_id", item.subject_id).eq("is_published", true).limit(taskCount);
      if (result.error) throw new Error(result.error.message);
      tasks = result.data ?? [];
    }


    // The RPC locks the lesson against completion and initializes only an
    // untouched lesson. Existing assignments and history are never rewritten.
    const { data: initialized, error: initError } = await (supabaseAdmin as any)
      .rpc("initialize_lesson_assignments", {
        p_lesson_id: lessonId, p_user_id: context.userId,
        p_material_ids: [...new Set(picked.map((m) => m.id))],
        p_task_ids: [...new Set((tasks ?? []).map((t: { id: string }) => t.id))],
      });
    if (initError) throw new Error(initError.message);
    if (!initialized) throw new Error("Не удалось открыть занятие.");
    return initialized;

}

export const buildLessonFromPathItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ path_item_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => buildLessonFromPathItemForUser(context, data.path_item_id));

export const getLessonDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ lesson_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const lessonRes = await sb.from("lessons")
      .select("*, subjects(name), topics(title, description)")
      .eq("id", data.lesson_id)
      .single();
    if (lessonRes.error) throw new Error(lessonRes.error.message);

    const viewerIsOwner = lessonRes.data.user_id === context.userId;
    let hasActiveTeacherLink = false;
    if (!viewerIsOwner) {
      const { data: linked, error } = await (sb as any).rpc("can_teacher_view_lesson", {
        _lesson_id: data.lesson_id,
      });
      if (error) throw new Error(error.message);
      hasActiveTeacherLink = linked === true;
    }
    if (!canReadLessonDetails({
      viewerId: context.userId,
      ownerId: lessonRes.data.user_id,
      hasActiveTeacherLink,
    })) throw new Error("Forbidden");

    // Owner/active linked teacher was checked above. Resolve only this lesson's
    // immutable assignments through the service client, with a field allowlist.
    const history = supabaseAdmin as any;
    const [matsRes, tasksRes, resultRes, attemptsRes] = await Promise.all([
      history.from("lesson_materials")
        .select("id, order_index, is_required, materials(id, title, description, material_type, source_name, source_url, video_url, difficulty, estimated_time_minutes, content_text, status, is_public, revision_state, revision_events)")
        .eq("lesson_id", data.lesson_id).eq("user_id",lessonRes.data.user_id)
        .order("order_index"),
      history.from("lesson_tasks")
        .select("id, order_index, points, is_required, tasks(id, title, prompt, task_type, difficulty, options, is_published, revision_state, revision_events)")
        .eq("lesson_id", data.lesson_id)
        .order("order_index"),
      sb.from("lesson_results").select("*").eq("lesson_id", data.lesson_id).maybeSingle(),
      sb.from("task_attempts").select("task_id, is_correct, student_answer, mistake_type, validated_by_server")
        .eq("lesson_id", data.lesson_id),
    ]);
    for (const result of [matsRes, tasksRes, resultRes, attemptsRes]) {
      if (result.error) throw new Error(result.error.message);
    }

    const materials = (matsRes.data ?? []).map((row: any) => ({ ...row, materials: publicAssignedRevision(row.materials,"material") }));
    const tasks = (tasksRes.data ?? []).map((row: any) => ({ ...row, tasks: publicAssignedRevision(row.tasks,"task") }));
    const visibleTaskIds = new Set(tasks.flatMap((row: any) => row.tasks ? [row.tasks.id] : []));
    const revealableTaskIds = [...new Set(
      (attemptsRes.data ?? [])
        .filter((attempt: any) => attempt.validated_by_server && visibleTaskIds.has(attempt.task_id))
        .map((attempt: any) => attempt.task_id as string),
    )];
    const answerRows = revealableTaskIds.length > 0
      ? await (supabaseAdmin as any)
          .from("task_attempts")
          .select("task_id, correct_answer, tasks(explanation)")
          .eq("lesson_id", data.lesson_id)
          .eq("user_id", lessonRes.data.user_id)
          .eq("validated_by_server", true)
          .in("task_id", revealableTaskIds)
      : { data: [], error: null };
    if (answerRows.error) throw new Error(answerRows.error.message);
    const answerByTaskId = new Map<string, { correct_answer: unknown; explanation: string | null }>();
    for (const attempt of answerRows.data ?? []) {
      answerByTaskId.set(attempt.task_id, {
        correct_answer: attempt.correct_answer,
        explanation: attempt.tasks?.explanation ?? null,
      });
    }
    const attempts = (attemptsRes.data ?? []).filter(
      (attempt: any) => attempt.validated_by_server || lessonRes.data.status === "completed",
    ).map((attempt: any) => {
      const answer = attempt.validated_by_server ? answerByTaskId.get(attempt.task_id) : undefined;
      return {
        ...attempt,
        correct_answer: answer?.correct_answer ?? null,
        explanation: answer?.explanation ?? null,
      };
    });

    // Mastery context
    let mastery = 0;
    if (lessonRes.data?.topic_id && lessonRes.data?.student_profile_id) {
      const { data: prog } = await sb
        .from("student_topic_progress")
        .select("mastery_score, status, mistakes_count")
        .eq("student_profile_id", lessonRes.data.student_profile_id)
        .eq("topic_id", lessonRes.data.topic_id)
        .maybeSingle();
      mastery = prog?.mastery_score ?? 0;
      (lessonRes.data as any).__progress = prog;
    }

    // Next not-completed step of the same learning path (for "next lesson").
    let nextPathItemId: string | null = null;
    const pathItemId = lessonRes.data?.learning_path_item_id as string | null;
    const pathId = lessonRes.data?.learning_path_id as string | null;
    let lessonPathKind: "standalone" | "main" | null = null;
    if (pathId) {
      // The owner can see the parent path. A teacher does not need its metadata
      // to review a lesson; never broaden access or infer a main route from absence.
      if (viewerIsOwner) {
        const { data: parent, error: parentError } = await sb.from("learning_paths")
          .select("generated_by,description").eq("id", pathId).eq("user_id", context.userId).maybeSingle();
        if (!parentError && parent) lessonPathKind = isStandaloneTopicPath(parent) ? "standalone" : "main";
      }
      const { data: items } = await sb
        .from("learning_path_items")
        .select("id, status, order_index")
        .eq("learning_path_id", pathId)
        .order("order_index", { ascending: true });
      const list = items ?? [];
      const curIdx = list.findIndex((i: any) => i.id === pathItemId);
      const next = list.slice(curIdx + 1).find((i: any) => i.status !== "completed")
        ?? list.find((i: any) => i.id !== pathItemId && i.status !== "completed");
      nextPathItemId = next?.id ?? null;
    }

    return {
      lesson: lessonRes.data,
      materials,
      tasks,
      result: resultRes.data,
      attempts,
      mastery,
      next_path_item_id: nextPathItemId,
      lesson_path_kind: lessonPathKind,
      viewer_is_owner: viewerIsOwner,
    };
  });

const submitSchema = z.object({
  lesson_id: z.string().uuid(),
  task_id: z.string().uuid(),
  student_answer: z.string().max(2000),
});

export const submitLessonTaskAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => submitSchema.parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const lessonRes = await sb.from("lessons")
      .select("student_profile_id, subject_id, topic_id, user_id, status")
      .eq("id", data.lesson_id)
      .single();
    if (lessonRes.error) throw new Error(lessonRes.error.message);
    if (lessonRes.data.user_id !== context.userId) throw new Error("Forbidden");

    const { data: lessonTask, error: linkError } = await sb
      .from("lesson_tasks")
      .select("task_id")
      .eq("lesson_id", data.lesson_id)
      .eq("task_id", data.task_id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (linkError) throw new Error(linkError.message);
    if (!lessonTask || !isTaskAssignedToLesson([lessonTask.task_id], data.task_id)) {
      throw new Error("Задание не входит в это занятие.");
    }

    if (data.student_answer.trim() === "") throw new Error("Введите ответ");

    // Never reveal the key of a withdrawn/archived revision, even on retry.
    // The lesson membership check above is mandatory before this lookup.
    const taskRes = await (supabaseAdmin as any)
      .from("tasks")
      .select("id, prompt, correct_answer, answer_type, subject_id, topic_id, learning_objective_id, is_published, revision_state, revision_events")
      .eq("id", lessonTask.task_id).single();
    if (taskRes.error) throw new Error(taskRes.error.message);
    if (!assignedRevisionVisible(taskRes.data,"task")) throw new Error("Редакция задания больше недоступна.");

    // An answer is final: repeated submits (double click, navigation) return the stored result.
    const { data: existing, error: existingError } = await (supabaseAdmin as any)
      .from("task_attempts")
      .select("id, is_correct, correct_answer")
      .eq("user_id", context.userId)
      .eq("lesson_id", data.lesson_id)
      .eq("task_id", data.task_id)
      .eq("validated_by_server", true)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existing?.id) {
      return { is_correct: !!existing.is_correct, correct_answer: existing.correct_answer, already_submitted: true };
    }

    if (lessonRes.data.status === "completed") throw new Error("Занятие уже завершено.");

    const key = taskRes.data.correct_answer;
    if (key == null || (typeof key === "string" && key.trim() === "") || (Array.isArray(key) && key.length === 0)) {
      throw new Error("У задания нет ключа ответа.");
    }
    const checked = isAnswerCorrect(key, data.student_answer);
    if (checked === null) throw new Error("Ответ не может быть проверен.");
    const isCorrect = checked;

    const row = {
      user_id: context.userId,
      student_profile_id: lessonRes.data.student_profile_id,
      lesson_id: data.lesson_id,
      task_id: data.task_id,
      task_key: data.task_id,
      prompt_snapshot: taskRes.data.prompt,
      subject_id: taskRes.data.subject_id,
      topic_id: taskRes.data.topic_id,
      learning_objective_id: taskRes.data.learning_objective_id,
      student_answer: data.student_answer as any,
      correct_answer: taskRes.data.correct_answer,
      is_correct: isCorrect,
      points_awarded: isCorrect ? 1 : 0,
      max_points: 1,
      checked_by: "auto",
      mistake_type: isCorrect ? null : "careless_error",
    };

    const ins = await (supabaseAdmin as any)
      .from("task_attempts")
      .insert({ ...row, validated_by_server: true, checked_by: "pathy-server-v1" });
    if (ins.error) {
      // A concurrent request can insert after the initial read. The partial
      // unique index identifies the winning submission, whose result must be
      // returned unchanged, even when the retry supplied a different answer.
      if (ins.error.code === "23505") {
        const { data: winner, error: winnerError } = await (supabaseAdmin as any)
          .from("task_attempts")
          .select("is_correct, correct_answer")
          .eq("user_id", context.userId)
          .eq("lesson_id", data.lesson_id)
          .eq("task_id", data.task_id)
          .eq("validated_by_server", true)
          .maybeSingle();
        if (winnerError) throw new Error(winnerError.message);
        if (winner) return { is_correct: !!winner.is_correct, correct_answer: winner.correct_answer, already_submitted: true };
      }
      throw new Error(ins.error.message);
    }

    return { is_correct: isCorrect, correct_answer: taskRes.data.correct_answer, already_submitted: false };
  });

export const completeLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ lesson_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    return completeLessonForUser(supabaseAdmin as any, context.userId, data.lesson_id);
  });
