import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpenText } from "lucide-react";
import { PageHeader } from "@/components/oge/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import type { CalendarEvent } from "@/lib/models/schemas";
import { listQuery } from "@/lib/query/defaults";
import { learningPathRepo } from "@/lib/repositories/learning-path.repository";

export const Route = createFileRoute("/_authenticated/student/lessons")({ component: LessonsList });

const STATUS_LABEL: Record<string, string> = {
  planned: "Запланировано",
  in_progress: "В работе",
  completed: "Завершено",
  skipped: "Пропущено",
  cancelled: "Отменено",
  rescheduled: "Перенесено",
};

function LessonsList() {
  const q = useQuery(listQuery<CalendarEvent>(["student-lessons"], () => learningPathRepo.calendarEvents()));
  const lessons = q.data.flatMap((event) =>
    event.event_type === "lesson" && event.lesson_id ? [{ ...event, lesson_id: event.lesson_id }] : [],
  );
  return (
    <article className="pathy-student-content">
      <div className="pf-topbar">
        <span className="pf-crumb">Обучение / занятия</span>
        <Link to="/student/path" className="pathy-student-utility">Мой маршрут <ArrowRight size={15} className="inline" aria-hidden /></Link>
      </div>
      <PageHeader title="Занятия" lead="Здесь доступны занятия из вашего календаря. Вы можете выбрать любое из них." />
      {q.isError ? (
        <p className="pathy-student-error" role="alert">Не удалось загрузить занятия. Попробуйте ещё раз.</p>
      ) : q.isFetching && q.data.length === 0 ? (
        <p className="pathy-student-muted" role="status">Загружаем занятия…</p>
      ) : lessons.length === 0 ? (
        <EmptyState
          icon={<BookOpenText size={24} />}
          title="Занятий пока нет"
          description="Можно выбрать предмет и начать изучение темы или сформировать учебный маршрут."
          action={<Link to="/student/path" className="pf-btn pf-btn--ghost">Открыть маршрут</Link>}
        />
      ) : (
        <ul className="pathy-student-list">
          {lessons.map((lesson) => (
            <li key={lesson.id}>
              <Link to="/student/lesson/$lessonId" params={{ lessonId: lesson.lesson_id }} className="pathy-student-list__row">
                <div>
                  <p className="pathy-student-list__meta">{lesson.event_date || "Дата не указана"} · {lesson.subjects?.name || "Занятие"}</p>
                  <strong>{lesson.title || lesson.topics?.title || "Учебное занятие"}</strong>
                  {lesson.topics?.title && <p className="pathy-student-list__meta">{lesson.topics.title}</p>}
                </div>
                <span className="pathy-student-status">{STATUS_LABEL[lesson.status] || lesson.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
