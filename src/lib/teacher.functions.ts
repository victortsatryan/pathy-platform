import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const uuid = z.string().uuid();

async function ensureTeacherProfile(sb: any, userId: string) {
  const { data, error } = await sb
    .from("teacher_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (data) return data;
  const { data: created, error: cErr } = await sb
    .from("teacher_profiles")
    .insert({ user_id: userId })
    .select("*")
    .single();
  if (cErr) throw cErr;
  return created;
}

async function assertLink(sb: any, teacherId: string, studentProfileId: string) {
  const { data, error } = await sb
    .from("teacher_student_links")
    .select("id, status")
    .eq("teacher_profile_id", teacherId)
    .eq("student_profile_id", studentProfileId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("No link to this student");
  return data;
}

async function logActivity(sb: any, teacherId: string, payload: {
  student_profile_id?: string | null;
  action_type: string;
  entity_type?: string;
  entity_id?: string;
  metadata?: Record<string, unknown>;
}) {
  await sb.from("teacher_activity_log").insert({
    teacher_profile_id: teacherId,
    student_profile_id: payload.student_profile_id ?? null,
    action_type: payload.action_type,
    entity_type: payload.entity_type ?? null,
    entity_id: payload.entity_id ?? null,
    metadata: payload.metadata ?? {},
  });
}

// ---------- Profile ----------
export const getMyTeacherProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return ensureTeacherProfile(context.supabase, context.userId);
  });

export const updateMyTeacherProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      display_name: z.string().max(120).nullable().optional(),
      specialization: z.string().max(200).nullable().optional(),
      bio: z.string().max(2000).nullable().optional(),
      timezone: z.string().max(80).nullable().optional(),
      language: z.string().max(10).optional(),
      subjects: z.array(z.string().max(80)).max(20).optional(),
      experience_years: z.number().int().min(0).max(80).nullable().optional(),
    }).parse(i),
  )
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    const { data: row, error } = await sb
      .from("teacher_profiles")
      .update(data)
      .eq("id", tp.id)
      .select("*")
      .single();
    if (error) throw error;
    return row;
  });

// ---------- Unlink (teacher side) ----------
export const unlinkStudent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ link_id: uuid }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    const { error } = await sb
      .from("teacher_student_links")
      .delete()
      .eq("id", data.link_id)
      .eq("teacher_profile_id", tp.id);
    if (error) throw error;
    return { ok: true };
  });

// ---------- Student side: my teachers ----------
async function myStudentProfileId(sb: any, userId: string): Promise<string> {
  const { data, error } = await sb
    .from("student_profiles")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Профиль ученика ещё не создан");
  return data.id as string;
}

export const findTeacherByEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ email: z.string().trim().email().max(200) }).parse(i),
  )
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const { data: rows, error } = await sb.rpc("find_teacher_by_email", {
      _email: data.email,
    });
    if (error) throw error;
    const teacher = Array.isArray(rows) ? rows[0] : rows;
    if (!teacher) throw new Error("Преподаватель с такой почтой не найден");
    return {
      teacher_profile_id: teacher.teacher_profile_id as string,
      display_name: (teacher.display_name as string | null) ?? null,
      specialization: (teacher.specialization as string | null) ?? null,
    };
  });

export const linkMyTeacher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ teacher_profile_id: uuid }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const spId = await myStudentProfileId(sb, context.userId);
    const { data: row, error } = await sb
      .from("teacher_student_links")
      .upsert(
        {
          teacher_profile_id: data.teacher_profile_id,
          student_profile_id: spId,
          status: "active",
        },
        { onConflict: "teacher_profile_id,student_profile_id" },
      )
      .select("id")
      .maybeSingle();
    if (error) throw error;
    return { ok: true, link_id: row?.id ?? null };
  });

export const listMyTeachers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as any;
    const { data: sp } = await sb
      .from("student_profiles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!sp) return { teachers: [] };
    const { data, error } = await sb
      .from("teacher_student_links")
      .select("id, status, started_at, teacher:teacher_profiles(id, display_name, specialization)")
      .eq("student_profile_id", sp.id);
    if (error) throw error;
    return {
      teachers: (data ?? []).map((l: any) => ({
        link_id: l.id,
        status: l.status ?? "active",
        started_at: l.started_at ?? null,
        display_name: l.teacher?.display_name ?? null,
        specialization: l.teacher?.specialization ?? null,
      })),
    };
  });

export const unlinkMyTeacher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ link_id: uuid }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const spId = await myStudentProfileId(sb, context.userId);
    const { error } = await sb
      .from("teacher_student_links")
      .delete()
      .eq("id", data.link_id)
      .eq("student_profile_id", spId);
    if (error) throw error;
    return { ok: true };
  });

// ---------- Lessons (all linked students) ----------
export const listTeacherLessons = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    const { data: links } = await sb
      .from("teacher_student_links")
      .select("student_profile_id, student_profiles:student_profile_id(id, display_name)")
      .eq("teacher_profile_id", tp.id);
    const ids = (links ?? []).map((l: any) => l.student_profile_id);
    if (ids.length === 0) return { lessons: [] };
    const nameMap = new Map((links ?? []).map((l: any) => [l.student_profile_id, l.student_profiles?.display_name ?? "—"]));
    const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
    const { data: lessons } = await a
      .from("lessons")
      .select("id, title, lesson_date, status, subject_id, topic_id, student_profile_id, subject:subjects(name), topic:topics(title), lesson_results(score_percent)")
      .in("student_profile_id", ids)
      .order("lesson_date", { ascending: false })
      .limit(100);
    return {
      lessons: (lessons ?? []).map((l: any) => ({
        ...l,
        student_name: nameMap.get(l.student_profile_id) ?? "—",
        score_percent: l.lesson_results?.[0]?.score_percent ?? null,
      })),
    };
  });

// ---------- Analytics ----------
export const getTeacherAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    const { data: links } = await sb
      .from("teacher_student_links")
      .select("student_profile_id, student_profiles:student_profile_id(id, display_name)")
      .eq("teacher_profile_id", tp.id);
    const ids = (links ?? []).map((l: any) => l.student_profile_id);
    const nameMap = new Map((links ?? []).map((l: any) => [l.student_profile_id, l.student_profiles?.display_name ?? "—"]));
    if (ids.length === 0) return { total_students: 0, measured_students: 0, avg_mastery: 0, weak_topics_total: 0, mistakes_total: 0, lessons_completed: 0, needs_attention: [], top_weak: [] };
    const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
    const [{ data: prog }, { data: mistakes }, { data: lessons }] = await Promise.all([
      a.from("student_topic_progress").select("student_profile_id, mastery_score, status, updated_at, topic:topics(id, title, subject_id, subject:subjects(name))").in("student_profile_id", ids),
      a.from("student_mistakes").select("id").in("student_profile_id", ids),
      a.from("lessons").select("id, status").in("student_profile_id", ids),
    ]);
    const perStudent = new Map<string, { sum: number; n: number; weak: number; last: string | null }>();
    for (const p of prog ?? []) {
      const cur = perStudent.get(p.student_profile_id) ?? { sum: 0, n: 0, weak: 0, last: null };
      cur.sum += p.mastery_score ?? 0;
      cur.n += 1;
      if ((p.mastery_score ?? 0) < 40 || p.status === "weak" || p.status === "needs_review") cur.weak += 1;
      if (!cur.last || (p.updated_at && p.updated_at > cur.last)) cur.last = p.updated_at;
      perStudent.set(p.student_profile_id, cur);
    }
    const totals = { sum: 0, n: 0 };
    const needs: any[] = [];
    for (const [sid, s] of perStudent) {
      const avg = s.n ? s.sum / s.n : 0;
      totals.sum += avg; totals.n += 1;
      const stale = !s.last || new Date(s.last).getTime() < Date.now() - 7 * 86400_000;
      if (avg < 40 || s.weak >= 3 || stale) {
        needs.push({ student_profile_id: sid, name: nameMap.get(sid), avg: Math.round(avg), weak: s.weak, last: s.last, reasons: [avg < 40 && "низкий прогресс", s.weak >= 3 && "много слабых тем", stale && "нет активности >7 дней"].filter(Boolean) });
      }
    }
    const perTopic = new Map<string, { title: string; subject: string; scores: number[]; students: Set<string> }>();
    for (const p of prog ?? []) {
      if ((p.mastery_score ?? 100) >= 60) continue;
      const t: any = p.topic;
      if (!t) continue;
      const cur = perTopic.get(t.id) ?? { title: t.title, subject: t.subject?.name ?? "—", scores: [] as number[], students: new Set<string>() };
      cur.scores.push(p.mastery_score ?? 0);
      cur.students.add(p.student_profile_id);
      perTopic.set(t.id, cur);
    }
    const top_weak = Array.from(perTopic.entries())
      .map(([id, v]) => ({ id, title: v.title, subject: v.subject, students: v.students.size, avg: Math.round(v.scores.reduce((a, b) => a + b, 0) / v.scores.length) }))
      .sort((a, b) => b.students - a.students || a.avg - b.avg)
      .slice(0, 10);
    return {
      total_students: ids.length,
      measured_students: totals.n,
      avg_mastery: totals.n ? Math.round(totals.sum / totals.n) : 0,
      weak_topics_total: Array.from(perStudent.values()).reduce((s, x) => s + x.weak, 0),
      mistakes_total: (mistakes ?? []).length,
      lessons_completed: (lessons ?? []).filter((l: any) => l.status === "completed").length,
      needs_attention: needs.sort((a, b) => a.avg - b.avg).slice(0, 10),
      top_weak,
    };
  });

// ---------- Students ----------
export const listMyTeacherStudents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    const { data: links, error } = await sb
      .from("teacher_student_links")
      .select("id, status, started_at, ended_at, student_profile_id, student_profiles:student_profile_id(id, display_name, grade, learning_goal, target_exam)")
      .eq("teacher_profile_id", tp.id)
      .order("created_at", { ascending: false });
    if (error) throw error;

    const studentIds = (links ?? [])
      .map((l: any) => l.student_profile_id)
      .filter((id: unknown): id is string => typeof id === "string" && id.length > 0);
    if (studentIds.length === 0) return { teacher: tp, students: [] };

    // The embedded profile is RLS-scoped (active links only), so hydrate names
    // for every linked student regardless of link status.
    const profileMap = new Map<string, any>();
    {
      const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
      const { data: profiles } = await a
        .from("student_profiles")
        .select("id, display_name, grade, learning_goal, target_exam")
        .in("id", studentIds);
      for (const p of (profiles ?? []) as any[]) profileMap.set(p.id, p);
    }


    const { data: progress } = await sb
      .from("student_topic_progress")
      .select("student_profile_id, mastery_score, status, updated_at")
      .in("student_profile_id", studentIds);

    const map = new Map<string, { avg: number; weak: number; lastActive: string | null; count: number }>();
    for (const p of progress ?? []) {
      const cur = map.get(p.student_profile_id) ?? { avg: 0, weak: 0, lastActive: null, count: 0 };
      cur.avg += p.mastery_score ?? 0;
      cur.count += 1;
      if (p.status === "weak" || p.status === "needs_review" || (p.mastery_score ?? 0) < 40) cur.weak += 1;
      if (!cur.lastActive || (p.updated_at && p.updated_at > cur.lastActive)) cur.lastActive = p.updated_at;
      map.set(p.student_profile_id, cur);
    }

    const students = (links ?? []).map((l: any) => {
      const s = map.get(l.student_profile_id);
      const profile = l.student_profiles ?? profileMap.get(l.student_profile_id) ?? null;
      return {
        link_id: l.id,
        status: l.status,
        started_at: l.started_at,
        student: profile ? { ...profile, id: profile.id ?? l.student_profile_id } : null,
        student_profile_id: l.student_profile_id ?? null,
        avg_mastery: s && s.count ? Math.round(s.avg / s.count) : 0,
        weak_count: s?.weak ?? 0,
        last_active: s?.lastActive ?? null,
        needs_attention:
          (s && s.count && s.avg / s.count < 40) ||
          (s?.weak ?? 0) >= 3 ||
          !s?.lastActive ||
          (s?.lastActive && new Date(s.lastActive).getTime() < Date.now() - 7 * 86400_000),
      };
    });
    return { teacher: tp, students };
  });

export const linkStudent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ student_profile_id: uuid }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    {
      const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
      const { data: exists } = await a
        .from("student_profiles")
        .select("id")
        .eq("id", data.student_profile_id)
        .maybeSingle();
      if (!exists) throw new Error("Ученик с таким ID профиля не найден");
    }
    const { data: row, error } = await sb
      .from("teacher_student_links")
      .upsert(
        { teacher_profile_id: tp.id, student_profile_id: data.student_profile_id, status: "active" },
        { onConflict: "teacher_profile_id,student_profile_id" },
      )
      .select("*")
      .single();
    if (error) throw error;
    await logActivity(sb, tp.id, {
      student_profile_id: data.student_profile_id,
      action_type: "link_student",
      entity_type: "teacher_student_links",
      entity_id: row.id,
    });
    return row;
  });

export const updateLinkStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ link_id: uuid, status: z.enum(["active", "paused", "completed", "archived"]) }).parse(i),
  )
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const { data: row, error } = await sb
      .from("teacher_student_links")
      .update({ status: data.status, ended_at: data.status === "active" ? null : new Date().toISOString().slice(0, 10) })
      .eq("id", data.link_id)
      .select("*")
      .single();
    if (error) throw error;
    return row;
  });

// ---------- Student detail ----------
export const getTeacherStudentDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ student_profile_id: uuid }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    await assertLink(sb, tp.id, data.student_profile_id);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const a = supabaseAdmin;
    const [profileRes, subjectsRes, progressRes, mistakesRes, pathsRes, lessonsRes, notesRes, assignmentsRes] =
      await Promise.all([
        a.from("student_profiles").select("*").eq("id", data.student_profile_id).maybeSingle(),
        a.from("student_subjects").select("*, subject:subjects(id, name)").eq("student_profile_id", data.student_profile_id),
        a.from("student_topic_progress")
          .select("topic_id, mastery_score, status, mistakes_count, updated_at, topic:topics(id, title, subject_id)")
          .eq("student_profile_id", data.student_profile_id)
          .order("mastery_score", { ascending: true })
          .limit(20),
        a.from("student_mistakes").select("*").eq("student_profile_id", data.student_profile_id).order("created_at", { ascending: false }).limit(15),
        a.from("learning_paths").select("*").eq("student_profile_id", data.student_profile_id).order("created_at", { ascending: false }),
        a.from("lessons").select("id, title, lesson_date, status, topic_id").eq("student_profile_id", data.student_profile_id).order("lesson_date", { ascending: true }).limit(20),
        sb.from("teacher_notes").select("*").eq("teacher_profile_id", tp.id).eq("student_profile_id", data.student_profile_id).order("created_at", { ascending: false }),
        sb.from("teacher_assignments").select("*").eq("teacher_profile_id", tp.id).eq("student_profile_id", data.student_profile_id).order("created_at", { ascending: false }),
      ]);

    return {
      teacher: tp,
      profile: profileRes.data,
      subjects: subjectsRes.data ?? [],
      progress: progressRes.data ?? [],
      mistakes: mistakesRes.data ?? [],
      paths: pathsRes.data ?? [],
      lessons: lessonsRes.data ?? [],
      notes: notesRes.data ?? [],
      assignments: assignmentsRes.data ?? [],
    };
  });

// ---------- Notes ----------
export const createTeacherNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      student_profile_id: uuid,
      subject_id: uuid.nullable().optional(),
      topic_id: uuid.nullable().optional(),
      note_type: z.enum(["observation", "lesson", "diagnostic", "recommendation", "parent_note", "other"]).default("observation"),
      content: z.string().min(1).max(5000),
    }).parse(i),
  )
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    await assertLink(sb, tp.id, data.student_profile_id);
    const { data: row, error } = await sb
      .from("teacher_notes")
      .insert({ ...data, teacher_profile_id: tp.id })
      .select("*")
      .single();
    if (error) throw error;
    await logActivity(sb, tp.id, {
      student_profile_id: data.student_profile_id,
      action_type: "create_note",
      entity_type: "teacher_notes",
      entity_id: row.id,
    });
    return row;
  });

// ---------- Assignments ----------
export const createAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      student_profile_id: uuid,
      title: z.string().min(1).max(200),
      comment: z.string().max(2000).optional().nullable(),
      material_id: uuid.nullable().optional(),
      task_id: uuid.nullable().optional(),
      lesson_id: uuid.nullable().optional(),
      due_date: z.string().nullable().optional(),
    }).parse(i),
  )
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    await assertLink(sb, tp.id, data.student_profile_id);
    const { data: row, error } = await sb
      .from("teacher_assignments")
      .insert({ ...data, teacher_profile_id: tp.id })
      .select("*")
      .single();
    if (error) throw error;
    await logActivity(sb, tp.id, {
      student_profile_id: data.student_profile_id,
      action_type: "create_assignment",
      entity_type: "teacher_assignments",
      entity_id: row.id,
    });
    return row;
  });

// ---------- AI suggestions (rule-based stub; can later call AI gateway) ----------
export const analyseStudent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ student_profile_id: uuid }).parse(i))
  .handler(async ({ context, data }) => {
    const sb = context.supabase as any;
    const tp = await ensureTeacherProfile(sb, context.userId);
    await assertLink(sb, tp.id, data.student_profile_id);
    const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");

    const [{ data: progress }, { data: mistakes }] = await Promise.all([
      a.from("student_topic_progress").select("mastery_score, status, mistakes_count, topic:topics(title)").eq("student_profile_id", data.student_profile_id),
      a.from("student_mistakes").select("mistake_type").eq("student_profile_id", data.student_profile_id),
    ]);

    const weak = (progress ?? []).filter((p: any) => (p.mastery_score ?? 0) < 50).sort((x: any, y: any) => x.mastery_score - y.mastery_score).slice(0, 5);
    const avg = (progress ?? []).length
      ? Math.round((progress ?? []).reduce((s: number, p: any) => s + (p.mastery_score ?? 0), 0) / (progress ?? []).length)
      : 0;
    const mistakeTypes = new Map<string, number>();
    for (const m of mistakes ?? []) mistakeTypes.set(m.mistake_type ?? "unknown", (mistakeTypes.get(m.mistake_type ?? "unknown") ?? 0) + 1);

    const summary = {
      avg_mastery: avg,
      weak_topics: weak.map((w: any) => ({ title: w.topic?.title, mastery: w.mastery_score })),
      top_mistakes: Array.from(mistakeTypes.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([type, count]) => ({ type, count })),
      blockers:
        avg < 40
          ? "Базовый уровень низкий — нужна работа над фундаментом."
          : weak.length >= 3
          ? "Несколько слабых тем — рекомендуется блок повторения."
          : "Общий прогресс стабильный, продолжайте текущий маршрут.",
      next_actions: weak.length
        ? weak.slice(0, 3).map((w: any) => `Назначить занятие по теме «${w.topic?.title}»`)
        : ["Запустить диагностику для уточнения зон роста"],
    };

    const { data: row, error } = await sb.from("teacher_ai_suggestions").insert({
      teacher_profile_id: tp.id,
      student_profile_id: data.student_profile_id,
      scenario: "analyse_student",
      input: {},
      output: summary,
      status: "suggested",
    }).select("*").single();
    if (error) throw error;
    return row;
  });
