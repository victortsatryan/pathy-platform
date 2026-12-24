import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function requireEditor(sb: any, userId: string): Promise<"admin" | "teacher"> {
  const [admin, teacher] = await Promise.all([
    sb.rpc("has_role", { _user_id: userId, _role: "admin" }),
    sb.rpc("has_role", { _user_id: userId, _role: "teacher" }),
  ]);
  if (admin.error || teacher.error) throw new Error("Не удалось проверить роль редактора");
  if (admin.data) return "admin";
  if (teacher.data) return "teacher";
  throw new Error("Редактирование тем доступно только администратору и преподавателю");
}

/** Shared editor for an independent subject/topic curriculum, not an exam-only hierarchy. */
export const getTopicCatalogEditor = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase;
    const role = await requireEditor(sb, context.userId);
    const [s, t, m] = await Promise.all([
      sb.from("subjects").select("id,name").eq("is_public", true).order("name").limit(100),
      sb.from("topics").select("id,subject_id,title,description,parent_topic_id,topic_type,is_public,created_by,source_standard")
        .order("title").limit(1000),
      (sb as any).from("curriculum_topic_meta").select("topic_id,review_status,grade_bands,catalog_key").limit(1500),
    ]);
    if (s.error) throw new Error(s.error.message);
    if (t.error) throw new Error(t.error.message);
    if (m.error) throw new Error(m.error.message);
    const reviews = new Map<string, { review_status: string; grade_bands: string[]; catalog_key: string }>(
      (m.data ?? []).map((x: any) => [x.topic_id, x]),
    );
    return {
      role, subjects: s.data ?? [],
      topics: (t.data ?? []).map((x) => ({
        ...x, review_status: reviews.get(x.id)?.review_status ?? null,
        grade_bands: reviews.get(x.id)?.grade_bands ?? [],
        catalog_key: reviews.get(x.id)?.catalog_key ?? null,
      })),
    };
  });

export const createCatalogTopic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({
    subject_id: z.string().uuid(),
    title: z.string().trim().min(3).max(180),
    description: z.string().trim().max(2000).nullable().optional(),
    parent_topic_id: z.string().uuid().nullable().optional(),
    topic_type: z.enum(["topic", "section", "subtopic"]).default("topic"),
  }).parse(v))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const role = await requireEditor(sb, context.userId);
    const subject = await sb.from("subjects").select("id").eq("id", data.subject_id).maybeSingle();
    if (subject.error) throw new Error(subject.error.message);
    if (!subject.data) throw new Error("Предмет не найден");
    let parentLevel = 0;
    if (data.parent_topic_id) {
      const parent = await sb.from("topics").select("id,subject_id,level").eq("id", data.parent_topic_id).maybeSingle();
      if (parent.error) throw new Error(parent.error.message);
      if (!parent.data || parent.data.subject_id !== data.subject_id) throw new Error("Родительская тема должна относиться к тому же предмету");
      parentLevel = parent.data.level ?? 1;
    }
    const catalog = await sb.from("topics").select("id,title").eq("subject_id", data.subject_id).limit(1000);
    if (catalog.error) throw new Error(catalog.error.message);
    const normalized = (v: string) => v.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("ru");
    const found = (catalog.data ?? []).find((t) => normalized(t.title) === normalized(data.title));
    if (found) return { id: found.id, existing: true, role };
    const ins = await sb.from("topics").insert({
      subject_id: data.subject_id, title: data.title.trim(),
      description: data.description || null,
      parent_topic_id: data.parent_topic_id ?? null,
      topic_type: data.topic_type, level: parentLevel + 1, is_public: true, created_by: context.userId,
    }).select("id").single();
    if (ins.error) throw new Error(ins.error.message);
    return { id: ins.data.id, existing: false, role };
  });

/** Real published materials catalog. Legacy PCS imports and Python Worker publications share this table. */
export const getPublishedContentCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({
    subject_id: z.string().uuid().nullable().optional(),
    search: z.string().trim().max(150).default(""),
    offset: z.number().int().min(0).max(100000).default(0),
    include_drafts: z.boolean().default(false),
    source: z.string().trim().max(150).default(""),
  }).parse(v))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const role = await requireEditor(sb, context.userId);
    if (data.include_drafts && role !== "admin") throw new Error("Черновики доступны только администратору");
    let q = sb.from("materials")
      .select("id,title,subject_id,topic_id,material_type,source_name,created_at,status,is_public,license_type,extractor_unit_key:extractor_metadata->>unit_key,derived_kind:extractor_metadata->>derived_kind,quality_status:extractor_metadata->>quality_status,source_file:extractor_metadata->>source_file,subjects(name),topics:topics!materials_topic_id_fkey(title)", { count: "exact" })
       .order("created_at", { ascending: false })
      .range(data.offset, data.offset + 49);
    if (!data.include_drafts) q = q.eq("status", "published").eq("is_public", true);
    else q = q.in("status", ["published", "draft", "reviewed"]);
    if (data.source) q = q.ilike("source_name", "%" + data.source.replace(/[%_,]/g, " ").trim() + "%");
    if (data.subject_id) q = q.eq("subject_id", data.subject_id);
    if (data.search) q = q.ilike("title", "%" + data.search.replace(/[%_,]/g, " ").trim() + "%");
    const res = await q;
    if (res.error) throw new Error(res.error.message);
    return {
      count: res.count ?? 0,
      materials: (res.data ?? []).map((m) => ({
        id: m.id, title: m.title, subject_id: m.subject_id, topic_id: m.topic_id,
        material_type: m.material_type, source_name: m.source_name,
        status: m.status, is_public: m.is_public, license_type: m.license_type,
        subject_name: (m.subjects as any)?.name ?? null,
        topic_title: (m.topics as any)?.title ?? null,
        origin: m.extractor_unit_key ? "Python Extractor" : "PCS / редакция",
        source_file: m.source_file,
        quality: m.quality_status ?? (m.extractor_unit_key ? "legacy_unverified" : null),
        derived_kind: m.derived_kind,
      })),
    };
  });

/** Curriculum approval is a deliberate administrator decision, not OCR classification. */
export const reviewCurriculumTopic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({
    topic_id: z.string().uuid(),
    decision: z.enum(["approved","draft"]),
  }).parse(v))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const admin = await sb.rpc("has_role",{_user_id:context.userId,_role:"admin"});
    if (admin.error || !admin.data) throw new Error("Утверждать темы может только администратор");
    const t = await sb.from("topics").select("id,subject_id,source_standard")
      .eq("id",data.topic_id).single();
    if (t.error || !t.data) throw new Error("Тема не найдена");
    if (t.data.source_standard !== "frp_ru_2025_working") {
      throw new Error("Эта операция разрешена только для каталога ФРП");
    }
    const m = await (sb as any).from("curriculum_topic_meta")
      .update({review_status:data.decision,reviewer_id:context.userId,
        reviewed_at:new Date().toISOString()})
      .eq("topic_id",data.topic_id).select("topic_id").single();
    if (m.error) throw new Error(m.error.message);
    const updated = await sb.from("topics").update({is_public:data.decision==="approved"})
      .eq("id",data.topic_id);
    if (updated.error) throw new Error(updated.error.message);
    const alias = await (sb as any).from("curriculum_topic_aliases")
      .update({is_approved:data.decision==="approved"})
      .eq("topic_id",data.topic_id);
    if (alias.error) throw new Error(alias.error.message);
    return { topic_id:data.topic_id,status:data.decision };
  });


/** Explicit, auditable curriculum linkage, without publication or changes to past lessons. */
export const linkMaterialToApprovedTopic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({
    material_id: z.string().uuid(),
    topic_id: z.string().uuid(),
  }).parse(v))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const role = await requireEditor(sb, context.userId);
    if (role !== "admin") throw new Error("Связывание материалов разрешено только администратору");
    const [material, topic, review] = await Promise.all([
      sb.from("materials").select("id,subject_id,status,is_public").eq("id", data.material_id).maybeSingle(),
      sb.from("topics").select("id,subject_id,is_public").eq("id", data.topic_id).maybeSingle(),
      (sb as any).from("curriculum_topic_meta").select("review_status").eq("topic_id", data.topic_id).maybeSingle(),
    ]);
    if (material.error || topic.error || review.error) throw new Error("Ошибка проверки материала или темы");
    if (!material.data || !topic.data) throw new Error("Материал или тема не найдены");
    if (material.data.subject_id !== topic.data.subject_id) throw new Error("Тема другого предмета");
    if (!topic.data.is_public || review.data?.review_status !== "approved") {
      throw new Error("Можно назначать только утверждённые темы учебной программы");
    }
    const existing = await (sb as any).from("material_topic_links")
      .select("material_id").eq("material_id", data.material_id).eq("topic_id", data.topic_id).maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data) return { existing: true, visible_in_lessons: material.data.status === "published" && material.data.is_public };
    const inserted = await (sb as any).from("material_topic_links").insert({
      material_id: data.material_id, topic_id: data.topic_id,
      link_type: "explains", link_source: "explicit_admin", linked_by: context.userId,
    });
    if (inserted.error) throw new Error(inserted.error.message);
    return { existing: false, visible_in_lessons: material.data.status === "published" && material.data.is_public };
  });


// DAT-03: these handlers are an adapter to the existing editorial writer.
// Task keys are protected by column grants; only a verified administrator may
// use the trusted reader. All transitions retain the real caller's JWT.
const revisionKind = z.enum(["material", "task"]);
const revisionState = z.enum(["draft", "review", "approved", "published", "deprecated", "archived"]);
type RevisionState = z.infer<typeof revisionState>;
async function requireRevisionAdmin(context: { supabase: any; userId: string }) {
  const role = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (role.error || role.data !== true) throw new Error("Редакция материалов и заданий доступна только администратору");
}
function currentRevisionState(row: any, kind: "material" | "task"): RevisionState {
  return revisionState.parse(row.revision_state ?? (kind === "task"
    ? (row.is_published ? "published" : "draft")
    : (row.status === "published" && row.is_public ? "published" : row.status === "archived" ? "archived" : "draft")));
}
export const findEditorialTasks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({
    key: z.string().trim().max(128).regex(/^[a-zA-Z0-9_.:-]*$/).default(""),
    topic_id: z.string().uuid().nullable().optional(),
    objective_id: z.string().uuid().nullable().optional(),
  }).refine(v => Boolean(v.key || v.topic_id || v.objective_id), "Укажите ключ, тему или учебную цель").parse(v))
  .handler(async ({ context, data }) => {
    await requireRevisionAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = (supabaseAdmin as any).from("tasks")
      .select("id,task_key,title,topic_id,learning_objective_id,is_published,revision_state")
      .order("task_key").limit(50);
    if (data.key) q = q.ilike("task_key", data.key.replace(/_/g, "\\_") + "%");
    if (data.topic_id) q = q.eq("topic_id", data.topic_id);
    if (data.objective_id) q = q.eq("learning_objective_id", data.objective_id);
    const result = await q;
    if (result.error) throw new Error(result.error.message);
    return { tasks: (result.data ?? []).map((row: any) => ({
      id: row.id as string, key: row.task_key as string, title: row.title as string | null,
      state: currentRevisionState(row, "task"),
    })) as { id: string; key: string; title: string | null; state: RevisionState }[] };
  });

export const getEditorialRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ kind: revisionKind, id: z.string().uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    await requireRevisionAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const reader = supabaseAdmin as any;
    const result = await reader.from(data.kind === "material" ? "materials" : "tasks")
      .select("*").eq("id", data.id).maybeSingle();
    if (result.error || !result.data) throw new Error(result.error?.message ?? "Редакция не найдена");
    const row = result.data;
    // The DB owns the fingerprint algorithm. Do not recalculate it on submit:
    // the reviewed fingerprint must be the one the writer verifies under lock.
    const fp = await reader.rpc("content_revision_fingerprint", { p: row });
    if (fp.error || typeof fp.data !== "string" || !/^[a-f0-9]{32}$/.test(fp.data))
      throw new Error("Не удалось получить контрольную сумму редакции");
    return {
      id: row.id as string, kind: data.kind, state: currentRevisionState(row, data.kind),
      fingerprint: fp.data as string, version: row.revision_label as string | null,
      title: (row.title ?? row.task_key ?? "") as string,
      taskKey: (data.kind === "task" ? row.task_key : null) as string | null,
      text: (data.kind === "task" ? row.prompt : row.content_text) as string | null,
      answerType: (data.kind === "task" ? row.answer_type : null) as string | null,
      options: data.kind === "task" && row.options != null ? (typeof row.options === "string" ? row.options : JSON.stringify(row.options)) : null,
      answer: data.kind === "task" && row.correct_answer != null ? (typeof row.correct_answer === "string" ? row.correct_answer : JSON.stringify(row.correct_answer)) : null,
      explanation: (data.kind === "task" ? row.explanation : null) as string | null,
      source: row.source_name as string | null, sourceUrl: row.source_url as string | null,
      license: (data.kind === "material" ? row.license_type : null) as string | null,
      licenseNote: (data.kind === "material" ? row.license_note : null) as string | null,
      events: (Array.isArray(row.revision_events) ? row.revision_events : []) as {
        from: string; to: string; at: string; actor?: string; note?: string | null;
      }[],
    };
  });

export const transitionEditorialRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({
    kind: revisionKind, id: z.string().uuid(), expected: revisionState,
    fingerprint: z.string().regex(/^[a-f0-9]{32}$/), next: revisionState,
    rights: z.string().trim().max(3800).default(""), keyReviewed: z.boolean().default(false),
  }).parse(v))
  .handler(async ({ context, data }) => {
    await requireRevisionAdmin(context);
    const allowed: Partial<Record<RevisionState, RevisionState[]>> = {
      draft: ["review"], review: ["draft", "approved"], approved: ["published"],
      published: ["deprecated"], deprecated: ["archived"],
    };
    if (!allowed[data.expected]?.includes(data.next)) throw new Error("Недопустимый редакционный переход");
    const rights = data.rights?.trim() ?? "";
    if (["approved", "deprecated"].includes(data.next) && !rights)
      throw new Error("Укажите основание прав или причину снятия с публикации");
    if (data.kind === "task" && data.next === "approved" && data.keyReviewed !== true)
      throw new Error("Подтвердите проверку ключа ответа");
    const note = data.next === "approved" && data.kind === "task"
      ? rights + "\nКлюч ответа проверен редактором." : rights || null;
    const result = await (context.supabase as any).rpc("content_revision_transition", {
      p_kind: data.kind, p_id: data.id, p_expected_state: data.expected,
      p_fingerprint: data.fingerprint, p_next: data.next, p_note: note,
    });
    if (result.error) throw new Error(result.error.message);
    if (result.data?.id !== data.id || result.data?.state !== data.next || result.data?.fingerprint !== data.fingerprint)
      throw new Error("Не удалось подтвердить редакционный переход");
    return { id: data.id, state: data.next };
  });
