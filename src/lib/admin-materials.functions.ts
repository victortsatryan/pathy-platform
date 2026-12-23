import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  MATERIAL_TYPES,
  STATUSES,
  formatRowIssues,
  normalizeRow,
  str,
  type NormalizedRow,
} from "@/lib/admin-import-normalize";
import {
  describeRows,
  isDiagnosticRow,
  looksDiagnostic,
  normalizeDiagnosticRow,
  type DiagnosticRow,
} from "@/lib/admin-import-diagnostic";

export type ImportRow = NormalizedRow;

const rowsSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).max(2000),
  fileName: z.string().optional(),
  format: z.enum(["csv", "json"]).optional(),
});


async function requireAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin role required");
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "item";
}

async function upsertSubject(sb: any, title: string) {
  const { data: existing } = await sb.from("subjects").select("id").eq("name", title).maybeSingle();
  if (existing?.id) return existing.id as string;
  const { data, error } = await sb
    .from("subjects")
    .insert({ name: title, slug: slugify(title) })
    .select("id")
    .single();
  if (error) throw new Error(`subject insert failed: ${error.message}`);
  return data.id as string;
}

async function upsertProgram(sb: any, subjectId: string, title: string, grade: string) {
  if (!title) return null;
  const slug = slugify(`${title}-${grade || "all"}`);
  const { data: existing } = await sb
    .from("subject_programs")
    .select("id")
    .eq("subject_id", subjectId)
    .eq("slug", slug)
    .maybeSingle();
  if (existing?.id) return existing.id as string;
  // Fall back to title match so slightly different slugs don't fork the program.
  const { data: byTitle } = await sb
    .from("subject_programs")
    .select("id")
    .eq("subject_id", subjectId)
    .ilike("title", title)
    .maybeSingle();
  if (byTitle?.id) return byTitle.id as string;
  const { data, error } = await sb
    .from("subject_programs")
    .insert({ subject_id: subjectId, title, slug, grade: grade || null })
    .select("id")
    .single();
  if (error) throw new Error(`program insert failed: ${error.message}`);
  return data.id as string;
}

async function upsertTopic(
  sb: any,
  subjectId: string,
  title: string,
  parentId: string | null,
  level: number,
) {
  if (!title) return null;
  const { data: existing } = await sb
    .from("topics")
    .select("id")
    .eq("subject_id", subjectId)
    .eq("title", title)
    .maybeSingle();
  if (existing?.id) return existing.id as string;
  const { data, error } = await sb
    .from("topics")
    .insert({ subject_id: subjectId, title, parent_topic_id: parentId, level })
    .select("id")
    .single();
  if (error) throw new Error(`topic insert failed: ${error.message}`);
  return data.id as string;
}

async function upsertObjective(sb: any, topicId: string, title: string) {
  if (!title || !topicId) return null;
  const { data: existing } = await sb
    .from("learning_objectives")
    .select("id")
    .eq("topic_id", topicId)
    .eq("title", title)
    .maybeSingle();
  if (existing?.id) return existing.id as string;
  const { data, error } = await sb
    .from("learning_objectives")
    .insert({ topic_id: topicId, title })
    .select("id")
    .single();
  if (error) throw new Error(`objective insert failed: ${error.message}`);
  return data.id as string;
}

async function upsertDiagnosticTest(
  sb: any,
  subjectId: string,
  programId: string | null,
  row: DiagnosticRow,
  userId: string,
) {
  const { data: existing } = await sb
    .from("diagnostic_tests")
    .select("id")
    .eq("subject_id", subjectId)
    .eq("title", row.diagnostic_title)
    .maybeSingle();
  if (existing?.id) {
    await sb
      .from("diagnostic_tests")
      .update({ is_public: true, program_id: programId, diagnostic_type: row.diagnostic_type })
      .eq("id", existing.id);
    return existing.id as string;
  }
  const { data, error } = await sb
    .from("diagnostic_tests")
    .insert({
      subject_id: subjectId,
      program_id: programId,
      title: row.diagnostic_title,
      diagnostic_type: row.diagnostic_type,
      is_public: true,
      pcs_key: slugify(row.diagnostic_title),
      source_name: row.source_name || null,
      source_url: row.source_url || null,
      created_by: userId,
    })
    .select("id")
    .single();
  if (error) throw new Error(`diagnostic test insert failed: ${error.message}`);
  return data.id as string;
}

type ImportOutcome = {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: { row: number; message: string }[];
};

async function processRows(sb: any, userId: string, rawRows: unknown[], dryRun: boolean): Promise<ImportOutcome> {
  const outcome: ImportOutcome = { total: rawRows.length, created: 0, updated: 0, skipped: 0, errors: [] };
  /** diagnostic_test_id -> task ids seen in this file (used to prune stale links) */
  const diagnosticTouched = new Map<string, Set<string>>();

  for (let i = 0; i < rawRows.length; i++) {
    try {
      if (isDiagnosticRow(rawRows[i])) {
        const parsed = normalizeDiagnosticRow(rawRows[i]);
        if (!parsed.ok) {
          outcome.errors.push({ row: i + 1, message: `Строка ${i + 1}: ${formatRowIssues(parsed.issues)}` });
          continue;
        }
        const d = parsed.row;
        // Validation must not create catalogue records or touch diagnostic
        // assignments. Counts here represent valid rows, not DB insertions.
        if (dryRun) {
          outcome.created++;
          continue;
        }
        const subjectId = await upsertSubject(sb, d.subject_title);
        const programId = await upsertProgram(sb, subjectId, d.program_title, d.grade);
        const parentTopicId = d.topic_title
          ? await upsertTopic(sb, subjectId, d.topic_title, null, 1)
          : null;
        const subTopicId = d.subtopic_title
          ? await upsertTopic(sb, subjectId, d.subtopic_title, parentTopicId, 2)
          : null;
        const topicId = subTopicId ?? parentTopicId;

        const num = d.exam_task_number ?? d.order_index ?? i + 1;
        const taskKey = `${slugify(d.diagnostic_title)}-q${num}`;

        const testId = await upsertDiagnosticTest(sb, subjectId, programId, d, userId);
        const taskPayload = {
          subject_id: subjectId,
          program_id: programId,
          topic_id: topicId,
          task_key: taskKey,
          exam_task_number: d.exam_task_number,
          prompt: d.prompt,
          answer_type: d.answer_type,
          options: [],
          correct_answer: d.correct_answer,
          explanation: d.explanation || null,
          difficulty: d.difficulty <= 2 ? "easy" : d.difficulty >= 4 ? "hard" : "medium",
          task_type: "diagnostic",
          source_name: d.source_name || null,
          source_url: d.source_url || null,
          is_published: true,
        };

        // Existing task keys resolve to their root and active revision in SQL.
        // A changed published task becomes a private successor; the current
        // diagnostic membership stays on the active version until DAT-03.4.
        const { task_key: _key, is_published: _published, ...taskPatch } = taskPayload;
        const { data: revision, error: revisionError } = await sb.rpc("content_stage_revision", {
          p_kind: "task", p_identity: taskKey, p_patch: taskPatch,
          p_reason: "CSV diagnostic import: " + taskKey, p_bump: "minor",
        });
        if (revisionError) throw new Error(revisionError.message);
        let taskId: string;
        if (revision?.status !== "missing") {
          if (!revision?.active_id) throw new Error("Версия задания не найдена");
          taskId = revision.active_id;
          if (revision.status === "skipped") outcome.skipped++;
          else outcome.updated++;
        } else {
          const { data: created, error } = await sb
            .from("tasks").insert(taskPayload).select("id").single();
          if (error) throw new Error(error.message);
          taskId = created.id as string;
          outcome.created++;
        }

        const { error: linkErr } = await sb
          .from("diagnostic_test_tasks")
          .upsert(
            {
              diagnostic_test_id: testId,
              task_id: taskId,
              order_index: d.order_index ?? num,
              points: d.points,
            },
            { onConflict: "diagnostic_test_id,task_id" },
          );
        if (linkErr) throw new Error(linkErr.message);

        const seen = diagnosticTouched.get(testId) ?? new Set<string>();
        seen.add(taskId);
        diagnosticTouched.set(testId, seen);
        continue;
      }

      if (looksDiagnostic(rawRows[i])) {
        outcome.errors.push({
          row: i + 1,
          message:
            `Строка ${i + 1}: похоже на диагностическое задание, но не хватает ключа ответа ` +
            `(correct_answer). Строка не импортирована как материал.`,
        });
        continue;
      }

      const normalized = normalizeRow(rawRows[i]);
      if (!normalized.ok) {
        outcome.errors.push({ row: i + 1, message: `Строка ${i + 1}: ${formatRowIssues(normalized.issues)}` });
        continue;
      }
      const row = normalized.row;
      if (dryRun) {
        outcome.created++;
        continue;
      }

      const subjectId = await upsertSubject(sb, row.subject_title);
      const programId = await upsertProgram(sb, subjectId, row.program_title, row.grade);
      const topicId = await upsertTopic(sb, subjectId, row.topic_title, null, 1);
      const subtopicId = row.subtopic_title
        ? await upsertTopic(sb, subjectId, row.subtopic_title, topicId, 2)
        : null;
      const effectiveTopicId = subtopicId ?? topicId;
      const objectiveId = effectiveTopicId
        ? await upsertObjective(sb, effectiveTopicId, row.learning_objective_title)
        : null;

      // Dedup: subject_id + topic_id + lower(title) + source_url
      let rootQuery = sb.from("materials").select("id")
        .eq("subject_id", subjectId).is("revision_root_id", null)
        .ilike("title", row.title);
      rootQuery = effectiveTopicId ? rootQuery.eq("topic_id", effectiveTopicId) : rootQuery.is("topic_id", null);
      rootQuery = row.source_url ? rootQuery.eq("source_url", row.source_url) : rootQuery.or("source_url.is.null,source_url.eq.");
      const { data: existing, error: rootError } = await rootQuery.maybeSingle();
      if (rootError) throw new Error(rootError.message);

      const payload = {
        subject_id: subjectId,
        program_id: programId,
        topic_id: effectiveTopicId,
        learning_objective_id: objectiveId,
        grade: row.grade || null,
        title: row.title,
        description: row.description || null,
        material_type: row.material_type,
        source_name: row.source_name || null,
        source_url: row.source_url || null,
        content_text: row.content_text || null,
        video_url: row.video_url || null,
        file_url: row.file_url || null,
        image_url: row.image_url || null,
        difficulty: row.difficulty,
        estimated_time_minutes: row.estimated_time_minutes ?? null,
        license_note: row.license_note || null,
        status: row.status,
        created_by: userId,
      };

      if (existing) {
        const { status: _status, created_by: _createdBy, ...patch } = payload;
        const { data: revision, error } = await sb.rpc("content_stage_revision", {
          p_kind: "material", p_identity: existing.id, p_patch: patch,
          p_reason: "CSV material import", p_bump: "minor",
        });
        if (error) throw new Error(error.message);
        if (revision?.status === "skipped") outcome.skipped++;
        else if (revision?.status === "staged" || revision?.status === "updated") outcome.updated++;
        else throw new Error("Не удалось сопоставить редакцию материала");
      } else {
        if (!dryRun) {
          const { error } = await sb.from("materials").insert(payload);
          if (error) throw new Error(error.message);
        }
        outcome.created++;
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : str(e) || "неизвестная ошибка";
      outcome.errors.push({ row: i + 1, message: `Строка ${i + 1}: ${message}` });
    }

  }

  // A diagnostic file is authoritative: drop links to tasks it no longer contains,
  // so the test always holds exactly the imported set.
  for (const [testId, taskIds] of diagnosticTouched) {
    const keep = Array.from(taskIds);
    const { data: links } = await sb
      .from("diagnostic_test_tasks")
      .select("task_id")
      .eq("diagnostic_test_id", testId);
    const stale = ((links ?? []) as { task_id: string }[])
      .map((l) => l.task_id)
      .filter((id) => !keep.includes(id));
    if (stale.length > 0) {
      await sb
        .from("diagnostic_test_tasks")
        .delete()
        .eq("diagnostic_test_id", testId)
        .in("task_id", stale);
    }
  }

  return outcome;
}

export const amIAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    return { isAdmin: Boolean(data) };
  });

export const previewImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => rowsSchema.parse(d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const outcome = await processRows(context.supabase, context.userId, data.rows, true);
    const sample = data.rows.slice(0, 10).map((r) => {
      const obj: Record<string, string> = {};
      for (const [k, v] of Object.entries(r ?? {})) obj[k] = str(v);
      return obj;
    });

    return { ...outcome, sample, report: describeRows(data.rows) };
  });

export const runImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => rowsSchema.parse(d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);

    const { data: logRow, error: logErr } = await context.supabase
      .from("content_import_logs")
      .insert({
        import_type: data.format ?? "csv",
        file_name: data.fileName ?? null,
        status: "started",
        total_rows: data.rows.length,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (logErr || !logRow) throw new Error(logErr?.message ?? "Failed to create import log");
    const logId = logRow.id as string;

    let outcome: ImportOutcome;
    try {
      outcome = await processRows(context.supabase, context.userId, data.rows, false);
    } catch (e: any) {
      await context.supabase
        .from("content_import_logs")
        .update({ status: "failed", errors: [{ row: 0, message: e?.message ?? String(e) }] })
        .eq("id", logId);
      throw e;
    }

    const status =
      outcome.errors.length === 0
        ? "completed"
        : outcome.created + outcome.updated > 0
          ? "partially_completed"
          : "failed";

    await context.supabase
      .from("content_import_logs")
      .update({
        status,
        created_count: outcome.created,
        updated_count: outcome.updated,
        skipped_count: outcome.skipped,
        error_count: outcome.errors.length,
        errors: outcome.errors.length ? outcome.errors : null,
      })
      .eq("id", logId);

    return { ...outcome, logId };
  });

export const listImportLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("content_import_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return { logs: data ?? [] };
  });

const manualSchema = z.object({
  subject_title: z.string().trim().min(1),
  title: z.string().trim().min(1).max(500),
  material_type: z.enum(MATERIAL_TYPES),
  status: z.enum(STATUSES).optional(),
  grade: z.string().optional(),
  program_title: z.string().optional(),
  topic_title: z.string().optional(),
  subtopic_title: z.string().optional(),
  learning_objective_title: z.string().optional(),
  description: z.string().optional(),
  source_name: z.string().optional(),
  source_url: z.string().optional(),
  content_text: z.string().optional(),
  video_url: z.string().optional(),
  file_url: z.string().optional(),
  image_url: z.string().optional(),
  difficulty: z.union([z.string(), z.number()]).optional(),
  license_note: z.string().optional(),
  estimated_time_minutes: z.union([z.string(), z.number()]).optional().nullable(),
});


export const createMaterialManual = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => manualSchema.parse(d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const outcome = await processRows(context.supabase, context.userId, [data], false);
    if (outcome.errors.length) throw new Error(outcome.errors[0]!.message);
    return { ok: true, created: outcome.created, updated: outcome.updated };
  });

export const listContentSources = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("content_sources")
      .select("*")
      .order("title");
    if (error) throw new Error(error.message);
    return { sources: data ?? [] };
  });

const sourceSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(200),
  base_url: z.string().url().optional().nullable().or(z.literal("")),
  source_type: z.enum([
    "official",
    "open_education",
    "textbook",
    "video_platform",
    "practice_bank",
    "encyclopedia",
    "other",
  ]),
  description: z.string().optional().nullable(),
  license_note: z.string().optional().nullable(),
  is_approved: z.boolean().optional().default(false),
});

export const upsertContentSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => sourceSchema.parse(d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const payload = {
      title: data.title,
      base_url: data.base_url || null,
      source_type: data.source_type,
      description: data.description || null,
      license_note: data.license_note || null,
      is_approved: data.is_approved ?? false,
      created_by: context.userId,
    };
    if (data.id) {
      const { error } = await context.supabase.from("content_sources").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await context.supabase
      .from("content_sources")
      .insert(payload)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });
