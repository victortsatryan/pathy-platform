import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canReadMaterial, readIsAdmin } from "@/lib/access-control";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assignedRevisionVisible } from "@/lib/assigned-revision.server";
import { getLinkedMaterialIds, materialTopicOrFilter } from "@/lib/extractor/topic-linking";

const listSchema = z.object({
  subject_id: z.string().uuid().optional(),
  topic_id: z.string().uuid().optional(),
  material_type: z.string().optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  search: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

export const listMaterials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => listSchema.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("materials")
      .select("id, title, description, material_type, source_name, source_url, video_url, difficulty, estimated_time_minutes, topic_id, subject_id, subjects(name), topics:topics!materials_topic_id_fkey(title)")
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.subject_id) q = q.eq("subject_id", data.subject_id);
    if (data.topic_id) q = q.or(materialTopicOrFilter(data.topic_id, await getLinkedMaterialIds(context.supabase, data.topic_id)));
    if (data.material_type) q = q.eq("material_type", data.material_type);
    if (data.difficulty) q = q.eq("difficulty", data.difficulty);
    if (data.search?.trim()) q = q.ilike("title", `%${data.search.trim()}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { materials: rows ?? [] };
  });

export const getTopicOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ topic_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const topicFilter = materialTopicOrFilter(data.topic_id, await getLinkedMaterialIds(sb, data.topic_id));
    // The exam-format task may belong to another topic_id but be linked to this
    // approved teaching topic through its published learning objective.
    // Use the same eligibility rule as the lesson initializer.
    const objectives = await sb.from("learning_objectives").select("id")
      .eq("topic_id", data.topic_id).eq("status", "published").eq("is_public", true);
    if (objectives.error) throw new Error(objectives.error.message);
    const objectiveIds = (objectives.data ?? []).map((o: { id: string }) => o.id);
    const taskFilter = objectiveIds.length
      ? `topic_id.eq.${data.topic_id},learning_objective_id.in.(${objectiveIds.join(",")})`
      : `topic_id.eq.${data.topic_id}`;
    const [topicRes, matsRes, tasksRes, testsRes] = await Promise.all([
      sb.from("topics").select("id, title, description, subject_id, subjects(name)").eq("id", data.topic_id).single(),
      sb.from("materials").select("id, title, description, material_type, source_name, source_url, video_url, difficulty, estimated_time_minutes")
        .or(topicFilter).eq("status", "published").eq("is_public", true).order("difficulty"),
      sb.from("tasks").select("id, title, prompt, task_type, difficulty, source_name")
        .or(taskFilter).eq("is_published", true).limit(20),
      sb.from("tests").select("id, title, description, test_type, duration_minutes, difficulty")
        .eq("topic_id", data.topic_id).eq("is_public", true),
    ]);
    if (topicRes.error) throw new Error(topicRes.error.message);
    return {
      topic: topicRes.data,
      materials: matsRes.data ?? [],
      tasks: tasksRes.data ?? [],
      tests: testsRes.data ?? [],
    };
  });

const recommendSchema = z.object({
  topic_id: z.string().uuid(),
  mastery_score: z.number().min(0).max(100).optional(),
  limit: z.number().int().min(1).max(30).default(10),
});

export const getRecommendedMaterials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => recommendSchema.parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;

    let mastery = data.mastery_score;
    if (mastery == null) {
      const { data: prof } = await sb
        .from("student_profiles")
        .select("id")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (prof?.id) {
        const { data: prog } = await sb
          .from("student_topic_progress")
          .select("mastery_score")
          .eq("student_profile_id", prof.id)
          .eq("topic_id", data.topic_id)
          .maybeSingle();
        mastery = prog?.mastery_score ?? 0;
      } else {
        mastery = 0;
      }
    }

    // Strategy by mastery level
    let preferredTypes: string[];
    let maxDifficulty: number;
    if (mastery < 30) {
      preferredTypes = ["theory", "video", "textbook_paragraph", "scheme"];
      maxDifficulty = 2;
    } else if (mastery < 70) {
      preferredTypes = ["theory", "exercise_set", "article"];
      maxDifficulty = 3;
    } else {
      preferredTypes = ["exercise_set", "test", "task_solution"];
      maxDifficulty = 5;
    }

    const topicFilter = materialTopicOrFilter(data.topic_id, await getLinkedMaterialIds(sb, data.topic_id));
    const { data: mats, error } = await sb
      .from("materials")
      .select("id, title, description, material_type, source_name, source_url, video_url, difficulty, estimated_time_minutes")
      .or(topicFilter)
      .eq("status", "published")
      .eq("is_public", true)
      .in("material_type", preferredTypes)
      .lte("difficulty", maxDifficulty)
      .order("difficulty")
      .limit(data.limit);
    if (error) throw new Error(error.message);

    return { mastery, strategy: { preferredTypes, maxDifficulty }, materials: mats ?? [] };
  });

export const listSubjectsForFilter = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("subjects")
      .select("id, name, slug")
      .eq("is_public", true)
      .order("sort_order");
    if (error) throw new Error(error.message);
    return { subjects: data ?? [] };
  });

export const getMaterialDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ material_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("materials")
      .select(
        "id, title, description, material_type, content_text, source_name, source_url, video_url, file_url, image_url, difficulty, estimated_time_minutes, topic_id, subject_id, created_by, status, is_public, subjects(name), topics:topics!materials_topic_id_fkey(title)",
      )
      .eq("id", data.material_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) {
      // Historical material is not in the public catalogue. Only an RLS-visible
      // exact lesson assignment and its owner/linked teacher may open it.
      const links = await context.supabase.from("lesson_materials").select("lesson_id,user_id")
        .eq("material_id",data.material_id).limit(1);
      if (links.error) throw new Error(links.error.message);
      const link=links.data?.[0];
      if (!link) return {material:null};
      const owned = await context.supabase.from("lessons").select("user_id")
        .eq("id",link.lesson_id).maybeSingle();
      if (owned.error || !owned.data || owned.data.user_id!==link.user_id) return {material:null};
      if (owned.data.user_id!==context.userId) {
        const permission=await (context.supabase as any).rpc("can_teacher_view_lesson",{_lesson_id:link.lesson_id});
        if (permission.error || permission.data!==true) return {material:null};
      }
      const historical = await (supabaseAdmin as any).from("materials")
        .select("id,title,description,material_type,content_text,source_name,source_url,video_url,file_url,image_url,difficulty,estimated_time_minutes,topic_id,subject_id,status,is_public,revision_state,revision_events,subjects(name),topics:topics!materials_topic_id_fkey(title)")
        .eq("id",data.material_id).maybeSingle();
      if (historical.error) throw new Error(historical.error.message);
      if (!assignedRevisionVisible(historical.data,"material")) return {material:null};
      const {status:_status,is_public:_public,revision_state:_state,revision_events:_events,...material}=historical.data;
      return {material};
    }
    const isAdmin =
      row.created_by !== context.userId && !(row.status === "published" && row.is_public)
        ? await readIsAdmin(context.supabase, context.userId)
        : false;
    if (!canReadMaterial({
      viewerId: context.userId,
      createdBy: row.created_by,
      status: row.status,
      isPublic: row.is_public,
      isAdmin,
    })) return { material: null };

    const { created_by: _createdBy, status: _status, is_public: _isPublic, ...material } = row;
    return { material };
  });
