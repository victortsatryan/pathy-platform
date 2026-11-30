import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen } from "lucide-react";
import { PageHeader } from "@/components/oge/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { listMyStudentSubjects } from "@/lib/student-profile.functions";
import { getSubjectAnalytics } from "@/lib/analytics.functions";
import { requireArrayResponse } from "@/lib/query/require-array-response";

export const Route = createFileRoute("/_authenticated/student/subjects/")({ component: SubjectsList });

type StudentSubjectRow = {
  id: string;
  subject?: { id?: string; name?: string; exam_type?: string } | null;
  program?: { title?: string } | null;
  goal?: string | null;
};
type SubjectStatistics = { subject_id: string; topics_total: number; avg_mastery: number; weak_topics?: unknown[] };

function SubjectsList() {
  const fetchSubjects = useServerFn(listMyStudentSubjects);
  const fetchAnalytics = useServerFn(getSubjectAnalytics);
  const subjects = useQuery({
    queryKey: ["my-subjects", "validated-v2"],
    queryFn: async () =>
      requireArrayResponse<StudentSubjectRow>(await fetchSubjects(), "student subjects"),
  });
  const analytics = useQuery({
    queryKey: ["subject-analytics", "validated-v2"],
    queryFn: async () =>
      requireArrayResponse<SubjectStatistics>(await fetchAnalytics(), "subject analytics"),
  });
  // Guard render too: cached or unexpected values must never crash this page.
  const rows = Array.isArray(subjects.data) ? subjects.data : [];
  const analyticsRows = Array.isArray(analytics.data) ? analytics.data : [];
  const stats = new Map<string, SubjectStatistics>(
    analyticsRows
      .filter((item): item is SubjectStatistics =>
        item !== null &&
        typeof item === "object" &&
        typeof item.subject_id === "string",
      )
      .map((item) => [item.subject_id, item]),
  );

  return (
    <article className="pathy-student-content">
      <div className="pf-topbar">
        <span className="pf-crumb">Обучение / предметы</span>
        {subjects.isSuccess && <span className="pf-crumb">Предметов: {rows.length}</span>}
      </div>
      <PageHeader
        title="Мои предметы"
        lead="Откройте предмет, чтобы выбрать тему и посмотреть доступные материалы. Изучать темы можно и без диагностики."
      />
      {subjects.isError || (subjects.isSuccess && !Array.isArray(subjects.data)) ? (
        <p role="alert" className="pathy-student-error">Не удалось загрузить предметы. Обновите страницу или попробуйте позже.</p>
      ) : subjects.isPending ? (
        <p role="status" className="pathy-student-muted">Загружаем предметы…</p>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={24} />}
          title="Предметы пока не выбраны"
          description="Вы можете выбрать предмет при настройке обучения. Диагностика для этого не обязательна."
          action={<Link to="/onboarding" className="pf-btn pf-btn--ghost">Настроить обучение</Link>}
        />
      ) : (
        <div className="pathy-student-list">
          {analytics.isError && (
            <p role="status" className="pathy-student-error">Статистика по предметам временно недоступна. Список предметов можно открыть.</p>
          )}
          {rows.map((s) => {
            const stat = s.subject?.id ? stats.get(s.subject.id) : undefined;
            const hasMeasurements = !analytics.isError && !analytics.isPending && !!stat && stat.topics_total > 0;
            const subjectId = s.subject?.id;
            const content = (
              <>
                <span>
                  <span className="pathy-student-list__meta">{s.program?.title || s.subject?.exam_type || "Предмет"}</span>
                  <strong className="pathy-student-subject-name">{s.subject?.name || "Название не указано"}</strong>
                  {s.goal && <span className="pathy-student-list__meta">Цель: {s.goal}</span>}
                </span>
                <span className="pathy-student-subject-facts">
                  <span><small>Освоение</small><strong>{analytics.isError || (analytics.isSuccess && !Array.isArray(analytics.data)) ? "Недоступно" : analytics.isPending ? "Загрузка…" : hasMeasurements ? stat.avg_mastery + "%" : "Нет данных"}</strong></span>
                  <span><small>Изученных тем</small><strong>{analytics.isError || (analytics.isSuccess && !Array.isArray(analytics.data)) ? "—" : analytics.isPending ? "…" : stat ? stat.topics_total : "—"}</strong></span>
                </span>
                <ArrowRight className="pathy-student-list__arrow" size={18} aria-hidden />
              </>
            );
            return subjectId ? (
              <Link key={s.id} to="/student/subjects/$subjectId" params={{ subjectId }} className="pathy-student-subject-row">
                {content}
              </Link>
            ) : (
              <div key={s.id} className="pathy-student-subject-row" aria-label="Предмет без доступной страницы">{content}</div>
            );
          })}
        </div>
      )}
    </article>
  );
}
