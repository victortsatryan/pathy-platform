import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pcsSchema, pcsDiagnosticSchema, detectPcsKind, validatePcsKnowledgeIntake, pcsKnowledgeSchema, type PcsKnowledgePayload } from "./schema";

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw error;
  if (!data) throw new Error("Только для администраторов");
}

// Resolve only existing curriculum records. The RPC repeats these checks
// under the same transaction; preview is not an authorization boundary.
async function resolveKnowledge(sb: any, p: PcsKnowledgePayload) {
  const m = p.metadata;
  const topicId = m.subtopic ?? m.topic;
  const [subject, program, topic, meta, existing] = await Promise.all([
    sb.from("subjects").select("id,name").eq("id", m.subject).maybeSingle(),
    sb.from("subject_programs").select("id,title,subject_id").eq("id", m.program).maybeSingle(),
    sb.from("topics").select("id,title,subject_id,parent_topic_id").eq("id", topicId).maybeSingle(),
    sb.from("curriculum_topic_meta").select("review_status").eq("topic_id", topicId).maybeSingle(),
    sb.from("learning_objectives").select("id,topic_id,objective_type,pcs_version,status,version").eq("pcs_key", m.id),
  ]);
  for (const r of [subject, program, topic, meta, existing]) if (r.error) throw r.error;
  if (!subject.data || program.data?.subject_id !== m.subject || topic.data?.subject_id !== m.subject ||
      meta.data?.review_status !== "approved" || (m.subtopic && topic.data?.parent_topic_id !== m.topic)) {
    throw new Error("PCS v2: выберите существующую утвержденную тему и программу того же предмета");
  }
  if ((existing.data ?? []).some((row: any) => row.topic_id !== topicId || row.objective_type !== "knowledge" || row.pcs_version !== "2.0")) {
    throw new Error("PCS v2: идентификатор уже используется другой учебной единицей");
  }
  const ids = [...p.relations.prerequisites, ...p.relations.related, ...p.relations.next];
  let resolved = new Set<string>();
  if (ids.length) {
    const refs = await sb.from("learning_objectives").select("pcs_key").in("pcs_key", ids)
      .eq("objective_type", "knowledge").eq("pcs_version", "2.0").eq("status", "published").eq("is_public", true);
    if (refs.error) throw refs.error;
    resolved = new Set((refs.data ?? []).map((r: any) => r.pcs_key));
  }
  return {
    subject: subject.data.name, program: program.data.title, topic: topic.data.title,
    existing: (existing.data ?? []).length > 0, unresolved: ids.filter(id => !resolved.has(id)),
  };
}

export const amIContentAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any).rpc("has_role", {
      _user_id: context.userId, _role: "admin",
    });
    return { isAdmin: Boolean(data) };
  });

export const pcsDashboardCounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as any;
    await assertAdmin(sb, context.userId);
    const tables = [
      "subject_programs", "subjects", "topics", "learning_objectives",
      "materials", "task_patterns", "content_imports",
    ];
    // task_patterns are intentionally not readable by ordinary authenticated
    // clients. The caller has already passed the admin-role check above, so
    // read that one count through the trusted server connection only.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const counts: Record<string, number> = {};
    for (const t of tables) {
      const reader = t === "task_patterns" ? supabaseAdmin : sb;
      const { count, error } = await reader
        .from(t)
        .select("*", { count: "exact", head: true });
      if (error) throw error;
      counts[t] = count ?? 0;
    }
    const { count: sectionCount } = await sb.from("topics")
      .select("*", { count: "exact", head: true }).eq("topic_type", "section");
    counts.sections = sectionCount ?? 0;
    const { data: lastImport } = await sb.from("content_imports")
      .select("*").order("imported_at", { ascending: false }).limit(1).maybeSingle();
    return { counts, lastImport };
  });

export const pcsPreviewImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ json: z.any() }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    await assertAdmin(sb, context.userId);
    const kind = detectPcsKind(data.json);

    if (kind === "knowledge") {
      const parsed = validatePcsKnowledgeIntake(data.json);
      if (!parsed.success) return { ok: false, kind, errors: parsed.error.issues.map(i => ({ path: i.path.join("."), message: i.message })) };
      try {
        const resolved = await resolveKnowledge(sb, parsed.data);
        return { ok: true, kind, summary: {
          subject: resolved.subject, program: resolved.program, topic: resolved.topic,
          learning_objective: parsed.data.metadata.learning_objective, pcs_version: "2.0",
          status: "draft", unresolved_relations: resolved.unresolved,
        }, resolved: { subject_exists: true, program_exists: true, lo_exists: resolved.existing } };
      } catch (e) {
        return { ok: false, kind, errors: [{ path: "metadata", message: e instanceof Error ? e.message : String(e) }] };
      }
    }

    if (kind === "diagnostic_test") {
      const parsed = pcsDiagnosticSchema.safeParse(data.json);
      if (!parsed.success) {
        return {
          ok: false,
          kind,
          errors: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        };
      }
      const p = parsed.data;
      const { data: subject } = await sb.from("subjects").select("id,name")
        .or(`pcs_key.eq.${p.subject.key},slug.eq.${p.subject.key}`).maybeSingle();
      const { data: test } = await sb.from("diagnostic_tests").select("id")
        .eq("pcs_key", p.diagnostic_test.key).maybeSingle();
      const topicKeys = Array.from(new Set(
        p.diagnostic_test.tasks.map((t) => t.topic_key).filter((k): k is string => !!k),
      ));
      let resolvedTopicKeys: string[] = [];
      let missingTopicKeys: string[] = [];
      if (subject && topicKeys.length > 0) {
        const { data: topics } = await sb.from("topics")
          .select("pcs_key, slug, theme_code")
          .eq("subject_id", subject.id);
        const known = new Set<string>();
        for (const row of topics ?? []) {
          if (row.pcs_key) known.add(row.pcs_key);
          if (row.slug) known.add(row.slug);
          if (row.theme_code) known.add(row.theme_code);
        }
        for (const k of topicKeys) (known.has(k) ? resolvedTopicKeys : missingTopicKeys).push(k);
      } else {
        missingTopicKeys = topicKeys;
      }
      return {
        ok: true,
        kind,
        summary: {
          subject: p.subject.title,
          program: p.program?.title ?? null,
          diagnostic_title: p.diagnostic_test.title,
          diagnostic_type: p.diagnostic_test.diagnostic_type,
          tasks: p.diagnostic_test.tasks.length,
          pcs_version: p.pcs_version,
          schema_version: p.schema_version,
        },
        resolved: {
          subject_exists: Boolean(subject),
          diagnostic_exists: Boolean(test),
          topic_keys_resolved: resolvedTopicKeys,
          topic_keys_missing: missingTopicKeys,
        },
      };
    }

    const parsed = pcsSchema.safeParse(data.json);
    if (!parsed.success) {
      return {
        ok: false,
        kind,
        errors: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      };
    }
    const p = parsed.data;
    const { data: subject } = await sb.from("subjects").select("id,title:name")
      .or(`pcs_key.eq.${p.subject.key},slug.eq.${p.subject.key}`).maybeSingle();
    const { data: program } = await sb.from("subject_programs").select("id,title")
      .or(`pcs_key.eq.${p.program.key},slug.eq.${p.program.key}`).maybeSingle();

    let loExists = false;
    if (subject) {
      const subtopicKey = p.subtopic?.key ?? p.topic.key;
      const { data: subt } = await sb.from("topics").select("id")
        .eq("subject_id", subject.id).eq("pcs_key", subtopicKey).maybeSingle();
      if (subt) {
        const { data: lo } = await sb.from("learning_objectives").select("id")
          .eq("topic_id", subt.id).eq("pcs_key", p.learning_objective.key).maybeSingle();
        loExists = Boolean(lo);
      }
    }
    return {
      ok: true,
      kind,
      summary: {
        program: p.program.title,
        subject: p.subject.title,
        section: p.section.title,
        topic: p.topic.title,
        subtopic: p.subtopic?.title ?? null,
        learning_objective: p.learning_objective.title,
        materials: p.materials?.length ?? 0,
        task_patterns: p.task_patterns.length,
        examples: p.examples?.length ?? 0,
        sources: p.sources?.length ?? 0,
        pcs_version: p.pcs_version,
        schema_version: p.schema_version,
      },
      resolved: {
        subject_exists: Boolean(subject),
        program_exists: Boolean(program),
        lo_exists: loExists,
      },
    };
  });

export const pcsRunImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    json: z.any(),
    filename: z.string().optional(),
    mode: z.enum(["update", "new_version", "skip"]).default("update"),
  }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    await assertAdmin(sb, context.userId);
    const kind = detectPcsKind(data.json);
    if (kind === "knowledge") {
      const p = validatePcsKnowledgeIntake(data.json);
      if (!p.success) throw new Error("PCS v2: " + p.error.issues.map(i => i.message).join("; "));
      if (data.mode === "new_version") throw new Error("Версии PCS v2 создаются редакционным механизмом; здесь только первичный черновик");
      await resolveKnowledge(sb, p.data);
      const { data: rpc, error } = await sb.rpc("pcs_import", { payload: p.data, mode: data.mode });
      if (error) throw new Error(error.message);
      await sb.from("content_imports").insert({
        filename: data.filename, imported_by: context.userId, pcs_version: "2.0",
        status: "success", rows_created: rpc?.created ?? 0, rows_updated: rpc?.updated ?? 0, summary: rpc as any,
      });
      return { ok: true, kind, result: rpc };
    }
    const schema = kind === "diagnostic_test" ? pcsDiagnosticSchema : pcsSchema;
    const parsed = schema.safeParse(data.json);
    if (!parsed.success) {
      await sb.from("content_imports").insert({
        filename: data.filename, imported_by: context.userId,
        pcs_version: null, status: "failed", rows_failed: 1,
        error_log: parsed.error.issues as any,
      });
      throw new Error("PCS JSON: " + parsed.error.issues.map((i) => i.message).join("; "));
    }
    const rpcName = kind === "diagnostic_test" ? "pcs_import_diagnostic" : "pcs_import";
    const { data: rpc, error } = await sb.rpc(rpcName, {
      payload: parsed.data as any, mode: data.mode,
    });
    if (error) {
      await sb.from("content_imports").insert({
        filename: data.filename, imported_by: context.userId,
        pcs_version: (parsed.data as any).pcs_version, status: "failed", rows_failed: 1,
        error_log: { message: error.message } as any,
      });
      throw new Error(error.message);
    }
    const created = rpc?.created ?? 0;
    const updated = rpc?.updated ?? 0;
    await sb.from("content_imports").insert({
      filename: data.filename, imported_by: context.userId,
      pcs_version: (parsed.data as any).pcs_version, status: "success",
      rows_created: created, rows_updated: updated,
      summary: rpc as any,
    });
    return { ok: true, kind, result: rpc };
  });

export const pcsListImports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as any;
    await assertAdmin(sb, context.userId);
    const { data, error } = await sb.from("content_imports")
      .select("*").order("imported_at", { ascending: false }).limit(50);
    if (error) throw error;
    return { logs: data ?? [] };
  });

export const pcsProgramTree = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as any;
    await assertAdmin(sb, context.userId);
    const [{ data: subjects }, { data: topics }, { data: los }] = await Promise.all([
      sb.from("subjects").select("id,name,slug").eq("is_public", true).order("name"),
      sb.from("topics").select("id,subject_id,title,topic_type,parent_topic_id,sort_order").order("sort_order"),
      sb.from("learning_objectives").select("id,topic_id,title,status,version").order("sort_order"),
    ]);
    return { subjects: subjects ?? [], topics: topics ?? [], learning_objectives: los ?? [] };
  });

export const pcsGetLearningObjective = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    await assertAdmin(sb, context.userId);
    const [{ data: lo }, { data: examples }, { data: patterns }, { data: sources }, { data: diag }] = await Promise.all([
      sb.from("learning_objectives").select("*").eq("id", data.id).maybeSingle(),
      sb.from("lo_examples").select("*").eq("learning_objective_id", data.id).order("order_index"),
      sb.from("task_patterns").select("*").eq("learning_objective_id", data.id).order("order_index"),
      sb.from("lo_sources").select("*").eq("learning_objective_id", data.id).order("order_index"),
      sb.from("lo_diagnostic_settings").select("*").eq("learning_objective_id", data.id).maybeSingle(),
    ]);
    if (!lo) throw new Error("Не найдено");
    const parsedKnowledge = lo.objective_type === "knowledge" && lo.pcs_version === "2.0"
      ? pcsKnowledgeSchema.safeParse(lo.source_json) : null;
    if (parsedKnowledge && !parsedKnowledge.success) throw new Error("Некорректная структура сохраненного PCS v2");
    return { lo, knowledge: parsedKnowledge?.success ? parsedKnowledge.data : null, examples: examples ?? [], patterns: patterns ?? [], sources: sources ?? [], diagnostic: diag };
  });

// Explicit editorial action on the exact reviewed document, separate from intake.
export const pcsEditorialTransition = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    id: z.string().uuid(), expected: pcsKnowledgeSchema,
    next: z.enum(["draft", "review", "approved", "published", "deprecated", "archived"]),
    note: z.string().max(4000).optional(),
  }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    await assertAdmin(sb, context.userId);
    const { data: result, error } = await sb.rpc("pcs_editorial_transition", {
      p_id: data.id, p_expected: data.expected, p_next: data.next, p_note: data.note ?? null,
    });
    if (error) throw new Error(error.message);
    return result as { id: string; status: string };
  });

// Editorial successor creation is separate from file intake and from publishing.
export const pcsCreateRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    previousId: z.string().uuid(), expected: pcsKnowledgeSchema, payload: pcsKnowledgeSchema,
    bump: z.enum(["major", "minor"]), reason: z.string().trim().min(1).max(4000),
  }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    await assertAdmin(sb, context.userId);
    const { data: result, error } = await sb.rpc("pcs_create_revision", {
      p_previous: data.previousId, p_expected: data.expected, p_payload: data.payload,
      p_bump: data.bump, p_reason: data.reason,
    });
    if (error) throw new Error(error.message);
    return result as { id: string; version: string; status: "created" | "skipped" };
  });

export const pcsListLearningObjectives = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as any;
    await assertAdmin(sb, context.userId);
    const { data, error } = await sb.from("learning_objectives")
      .select("id,title,status,version,pcs_key,topic:topics(id,title,subject_id,subject:subjects(name))")
      .order("updated_at", { ascending: false }).limit(500);
    if (error) throw error;
    return { items: data ?? [] };
  });
