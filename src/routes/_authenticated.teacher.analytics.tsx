import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChartNoAxesCombined } from "lucide-react";

import { getTeacherAnalytics } from "@/lib/teacher.functions";
import { PageHeader } from "@/components/oge/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/_authenticated/teacher/analytics")({
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const fn = useServerFn(getTeacherAnalytics);
  const query = useQuery({
    queryKey: ["teacher", "analytics"],
    queryFn: () => fn(),
    retry: 1,
  });
  const a = query.data;
  // Explicit count from the existing progress aggregation. 0% is not proof of missing data.
  const hasMeasuredTopics = Boolean(a?.measured_students && a.measured_students > 0);
  const attention = Array.isArray(a?.needs_attention) ? a.needs_attention : [];
  const topics = Array.isArray(a?.top_weak) ? a.top_weak : [];

  return (
    <article className="pathy-teacher-page">
      <div className="pathy-teacher-section-top">
        <PageHeader title="Аналитика преподавателя" lead="Сводные сведения о связанных учениках. Показатели рассчитываются по доступным результатам обучения." />
      </div>
      {query.isError ? (
        <div role="alert" className="pathy-teacher-error">
          Не удалось загрузить аналитику.
          <button type="button" className="pathy-teacher-text-button" onClick={() => query.refetch()}>Повторить</button>
        </div>
      ) : query.isPending ? (
        <p role="status" className="pathy-teacher-hint">Загружаем аналитику…</p>
      ) : !a || !Array.isArray(a.needs_attention) || !Array.isArray(a.top_weak) ? (
        <p role="alert" className="pathy-teacher-error">Не удалось показать аналитику. Попробуйте ещё раз.</p>
      ) : a.total_students === 0 ? (
        <EmptyState icon={<ChartNoAxesCombined size={24} />}
          title="Нет связанных учеников"
          description="После добавления учеников здесь появятся данные по занятиям и освоению тем."
          action={<Link to="/teacher/students" className="pf-btn">К списку учеников <ArrowRight size={16} aria-hidden /></Link>} />
      ) : (
        <>
          <dl className="pathy-teacher-metrics">
            <div><dt>Учеников</dt><dd>{a.total_students}</dd></div>
            <div><dt>Средний результат по темам</dt><dd>{hasMeasuredTopics ? a.avg_mastery + "%" : "Нет измерений"}</dd></div>
            <div><dt>Тем для внимания</dt><dd>{a.weak_topics_total}</dd></div>
            <div><dt>Ошибок</dt><dd>{a.mistakes_total}</dd></div>
            <div><dt>Завершено занятий</dt><dd>{a.lessons_completed}</dd></div>
          </dl>
          <div className="pathy-teacher-columns">
            <section className="pathy-teacher-panel">
              <h2>Требуют внимания</h2>
              {attention.length === 0 ? (
                <p className="pathy-teacher-hint">Записей для проверки по текущим правилам пока нет.</p>
              ) : (
                <ul className="pathy-teacher-compact-list">
                  {attention.map((student) => (
                    <li key={student.student_profile_id}>
                      <Link to="/teacher/students/$studentId" params={{ studentId: student.student_profile_id }}>
                        {student.name ?? "Ученик"} <ArrowRight size={15} aria-hidden />
                      </Link>
                      <p>{student.reasons.join(" · ")} · тем для внимания: {student.weak}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="pathy-teacher-panel">
              <h2>Темы для повторения</h2>
              {topics.length === 0 ? (
                <p className="pathy-teacher-hint">
                  {hasMeasuredTopics ? "Тем для повторения в текущем списке нет." : "Пока недостаточно данных о темах."}
                </p>
              ) : (
                <ul className="pathy-teacher-compact-list">
                  {topics.map((topic) => (
                    <li key={topic.id}>
                      <strong>{topic.title}</strong>
                      <p>{topic.subject} · учеников: {topic.students} · среднее освоение: {topic.avg}%</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </article>
  );
}
