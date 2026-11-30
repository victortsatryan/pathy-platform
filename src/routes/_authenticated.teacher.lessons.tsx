import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, BookOpenText } from "lucide-react";

import { listTeacherLessons } from "@/lib/teacher.functions";
import { PageHeader } from "@/components/oge/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/_authenticated/teacher/lessons")({
  component: LessonsPage,
});

const FILTERS = [
  { value: "all", label: "Все" },
  { value: "upcoming", label: "Ближайшие" },
  { value: "completed", label: "Завершённые" },
  { value: "missed", label: "Пропущенные" },
] as const;
type LessonFilter = (typeof FILTERS)[number]["value"];

function LessonsPage() {
  const fn = useServerFn(listTeacherLessons);
  const query = useQuery({
    queryKey: ["teacher", "lessons", "validated"],
    queryFn: async () => {
      const result = await fn();
      if (!result || !Array.isArray(result.lessons)) {
        throw new Error("Unexpected teacher lessons response");
      }
      return result;
    },
  });
  const [filter, setFilter] = useState<LessonFilter>("all");
  const rows = Array.isArray(query.data?.lessons) ? query.data.lessons : [];
  const lessons = rows.filter((lesson) => {
    if (filter === "upcoming") return lesson.status === "planned" || lesson.status === "scheduled";
    if (filter === "completed") return lesson.status === "completed";
    if (filter === "missed") return lesson.status === "missed" || lesson.status === "skipped";
    return true;
  });
  const statusLabel: Record<string, string> = {
    planned: "Запланировано",
    scheduled: "Запланировано",
    completed: "Завершено",
    missed: "Пропущено",
    skipped: "Пропущено",
    in_progress: "В работе",
    cancelled: "Отменено",
  };

  return (
    <article className="pathy-teacher-page">
      <div className="pathy-teacher-section-top"><PageHeader title="Занятия" lead="Занятия связанных учеников: даты, темы и результаты, если они доступны." /></div>
      <div className="pathy-teacher-filter" role="group" aria-label="Фильтр занятий">
        {FILTERS.map((option) => (
          <button type="button" key={option.value} aria-pressed={filter === option.value}
            className="pathy-teacher-filter__button" onClick={() => setFilter(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
      {query.isError || (query.isSuccess && !Array.isArray(query.data?.lessons)) ? (
        <div className="pathy-teacher-error" role="alert">
          Не удалось загрузить занятия.
          <button type="button" className="pathy-teacher-text-button" onClick={() => query.refetch()}>Повторить</button>
        </div>
      ) : query.isPending ? (
        <p role="status" className="pathy-teacher-hint">Загружаем занятия…</p>
      ) : lessons.length === 0 ? (
        <EmptyState icon={<BookOpenText size={23} />}
          title={filter === "all" ? "Занятий пока нет" : "Нет занятий по выбранному фильтру"}
          description="Занятия появятся здесь, когда они будут созданы для связанных учеников." />
      ) : (
        <ul className="pathy-teacher-lesson-list">
          {lessons.map((lesson) => (
            <li key={lesson.id}>
              <Link to="/teacher/students/$studentId" params={{ studentId: lesson.student_profile_id }} className="pathy-teacher-lesson-row">
                <div className="min-w-0">
                  <p className="pathy-teacher-row-caption">
                    {lesson.lesson_date ?? "Без даты"} · {lesson.student_name ?? "Ученик"} · {lesson.subject?.name ?? "Предмет не указан"}
                  </p>
                  <strong>{lesson.title ?? lesson.topic?.title ?? "Занятие"}</strong>
                  {lesson.topic?.title && <small>Тема: {lesson.topic.title}</small>}
                </div>
                <div className="pathy-teacher-lesson-row__meta">
                  {lesson.score_percent != null && <span className="pathy-teacher-score">{lesson.score_percent}%</span>}
                  <span className="pathy-teacher-status">{statusLabel[lesson.status ?? ""] ?? lesson.status ?? "Статус не указан"}</span>
                  <span className="pathy-teacher-hint">К ученику</span><ArrowRight size={18} aria-hidden />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
