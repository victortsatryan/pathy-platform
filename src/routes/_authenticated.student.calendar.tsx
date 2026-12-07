import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/oge/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import type { CalendarEvent } from "@/lib/models/schemas";
import { listQuery } from "@/lib/query/defaults";
import { learningPathRepo } from "@/lib/repositories/learning-path.repository";

export const Route = createFileRoute("/_authenticated/student/calendar")({ component: CalendarRoute });

const STATUS_LABEL: Record<string, string> = {
  planned: "Запланировано",
  in_progress: "В работе",
  completed: "Завершено",
  skipped: "Пропущено",
  rescheduled: "Перенесено",
  cancelled: "Отменено",
};
const EVENT_LABEL: Record<string, string> = {
  diagnostic: "Диагностика",
  lesson: "Занятие",
  review: "Повторение",
};

function CalendarRoute() {
  const q = useQuery(listQuery<CalendarEvent>(["calendar-events"], () => learningPathRepo.calendarEvents()));
  const grouped = q.data.reduce<Record<string, CalendarEvent[]>>((acc, event) => {
    (acc[event.event_date] ??= []).push(event);
    return acc;
  }, {});
  const dates = Object.keys(grouped).sort();
  const today = new Date().toLocaleDateString("sv-SE");

  return (
    <article className="pathy-student-content">
      <div className="pf-topbar">
        <span className="pf-crumb">Обучение / календарь</span>
        <Link to="/student/path" className="pathy-student-utility">Мой маршрут <ArrowRight size={15} className="inline" aria-hidden /></Link>
      </div>
      <PageHeader title="Календарь" lead="Здесь собраны запланированные занятия и другие учебные события. Здесь собраны запланированные занятия и другие учебные события." />
      {q.isError ? (
        <p className="pathy-student-error" role="alert">Не удалось загрузить календарь. Попробуйте обновить страницу.</p>
      ) : q.isFetching && !q.data.length ? (
        <p className="pathy-student-muted" role="status">Загружаем события…</p>
      ) : dates.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={24} />}
          title="В календаре пока нет событий"
          description="Можно открыть маршрут или самостоятельно выбрать тему. Диагностика не обязательна."
          action={<Link to="/student/path" className="pf-btn pf-btn--ghost">К учебному маршруту</Link>}
        />
      ) : (
        <div className="pathy-student-calendar">
          {dates.map((date) => (
            <section key={date} className="pathy-student-calendar__day">
              <div className="pathy-student-calendar__date">
                <span>{date === today ? "Сегодня" : new Date(date + "T12:00:00").toLocaleDateString("ru", { weekday: "long" })}</span>
                <strong>{new Date(date + "T12:00:00").toLocaleDateString("ru", { day: "numeric", month: "long" })}</strong>
              </div>
              <ul className="pathy-student-calendar__events">
                {grouped[date].map((event) => (
                  <li key={event.id}>
                    <CalendarEventRow event={event} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </article>
  );
}

function CalendarEventRow({ event }: { event: CalendarEvent }) {
  const inner = (
    <>
      <span className="pathy-student-calendar__time">{event.start_time?.slice(0, 5) || "—"}</span>
      <span className="pathy-student-calendar__description">
        <strong>{event.title || event.topics?.title || EVENT_LABEL[event.event_type] || "Учебное событие"}</strong>
        <small>{EVENT_LABEL[event.event_type] || event.event_type}{event.subjects?.name ? " · " + event.subjects.name : ""}</small>
      </span>
      <span className="pathy-student-status">{STATUS_LABEL[event.status] || event.status}</span>
    </>
  );
  if (event.lesson_id) {
    return <Link to="/student/lesson/$lessonId" params={{ lessonId: event.lesson_id }} className="pathy-student-calendar__event">{inner}</Link>;
  }
  if (event.diagnostic_session_id) {
    return <Link to="/student/diagnostic/$sessionId" params={{ sessionId: event.diagnostic_session_id }} className="pathy-student-calendar__event">{inner}</Link>;
  }
  return <div className="pathy-student-calendar__event">{inner}</div>;
}
