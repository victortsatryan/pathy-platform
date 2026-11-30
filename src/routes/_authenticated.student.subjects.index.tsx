import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen } from "lucide-react";
import { PageHeader } from "@/components/oge/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { listMyStudentSubjects } from "@/lib/student-profile.functions";
import { getSubjectAnalytics } from "@/lib/analytics.functions";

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
  const subjects = useQuery({ queryKey: ["my-subjects"], queryFn: () => fetchSubjects() });
  const analytics = useQuery({ queryKey: ["subject-analytics"], queryFn: () => fetchAnalytics() });
  const rows = (subjects.data ?? []) as StudentSubjectRow[];
  const stats = new Map<string, SubjectStatistics>(
    ((analytics.data ?? []) as SubjectStatistics[]).map((s) => [s.subject_id, s]),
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
      {subjects.isError ? (
        <p role="alert" className="pathy-student-error">Не удалось загрузить предметы.</p>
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
                  <span><small>Освоение</small><strong>{analytics.isError ? "Недоступно" : analytics.isPending ? "Загрузка…" : hasMeasurements ? stat.avg_mastery + "%" : "Нет данных"}</strong></span>
                  <span><small>Изученных тем</small><strong>{analytics.isError ? "—" : analytics.isPending ? "…" : stat ? stat.topics_total : "—"}</strong></span>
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
