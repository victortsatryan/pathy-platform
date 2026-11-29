import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, Compass, BookOpenText } from "lucide-react";

import { SectionEyebrow } from "@/components/oge/section-eyebrow";
import { SectionBoundary } from "@/components/section-boundary";
import { EmptyState } from "@/components/ui/empty-state";
import { analyticsRepo } from "@/lib/repositories/analytics.repository";
import { learningPathRepo } from "@/lib/repositories/learning-path.repository";
import { itemQuery, listQuery } from "@/lib/query/defaults";
import { EMPTY_STUDENT_OVERVIEW } from "@/lib/models/schemas";

export const Route = createFileRoute("/_authenticated/student/")({
  component: StudentHome,
});

function StudentHome() {
  const today = new Date().toISOString().slice(0, 10);
  const horizon = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString().slice(0, 10);

  const overview = useQuery(itemQuery(["hub", "overview"], () => analyticsRepo.overview()));
  const weak = useQuery(listQuery(["hub", "weak"], () => analyticsRepo.weakTopics(3)));
  const recs = useQuery(listQuery(["hub", "recs"], () => analyticsRepo.recommendations()));
  const events = useQuery(
    listQuery(["hub", "events", today, horizon], () =>
      learningPathRepo.calendarEvents({ from: today, to: horizon }),
    ),
  );

  const o = overview.data ?? EMPTY_STUDENT_OVERVIEW;
  const next = events.data.find(
    (e) => e.status !== "completed" && e.status !== "cancelled",
  ) ?? null;
  const measuredTopics = o.mastered_topics + o.learning_topics + o.weak_topics;
  const hasProgressEvidence = measuredTopics > 0 || o.lessons_count > 0 || o.diagnostics_count > 0;
  const dateLabel = new Date().toLocaleDateString("ru", {
    day: "numeric",
    month: "long",
    weekday: "long",
  });

  return (
    <article className="pathy-screen pathy-screen--student">
      <div className="pathy-screen__eyebrow">
        <span>Главная / ученик</span>
        <time>{dateLabel}</time>
      </div>

      <header className="pathy-hero pathy-hero--student">
        <div className="pathy-hero__content">
          <p className="pathy-hero__kicker">Ваше учебное пространство</p>
          <h1 className="pathy-hero__title">Следующий шаг — за вами</h1>
          <p className="pathy-hero__description">
            Выберите, с чего продолжить: откройте маршрут, изучите тему или посмотрите ближайшее занятие.
          </p>
          <div className="pathy-hero__actions">
            <Link to="/student/path" className="pf-btn">
              Мой маршрут <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link to="/student/subjects" className="pf-btn pf-btn--ghost">
              Выбрать предмет
            </Link>
          </div>
        </div>
        <span className="pathy-hero__art" aria-hidden="true" />
      </header>

      <div className="pathy-screen__summary" aria-label="Учебные сведения">
        <div className="pathy-summary-item">
          <span className="pathy-summary-item__label">Учебные темы</span>
          <strong className="pathy-summary-item__value">
            {overview.isError ? "Недоступно" : overview.isFetching && !overview.data ? "Загрузка…" : o.total_topics > 0 ? o.total_topics : "Пока нет данных"}
          </strong>
        </div>
        <div className="pathy-summary-item">
          <span className="pathy-summary-item__label">Завершённые занятия</span>
          <strong className="pathy-summary-item__value">
            {overview.isError ? "Недоступно" : overview.isFetching && !overview.data ? "Загрузка…" : o.lessons_count}
          </strong>
        </div>
        <div className="pathy-summary-item">
          <span className="pathy-summary-item__label">Освоение тем</span>
          <strong className="pathy-summary-item__value">
            {overview.isError ? "Недоступно" : overview.isFetching && !overview.data ? "Загрузка…" : measuredTopics > 0 && o.total_topics > 0 ? o.avg_mastery + "%" : "Недостаточно данных"}
          </strong>
        </div>
      </div>

      <div className="pathy-screen__columns">
        <div className="pathy-screen__primary">
          <section className="pathy-section">
            <SectionEyebrow section="Ближайший шаг" mark="mustard" />
            <SectionBoundary name="Ближайшее занятие">
              {events.isError ? (
                <p role="alert" className="pathy-inline-error">
                  Не удалось загрузить расписание. Попробуйте открыть календарь.
                </p>
              ) : events.isFetching && events.data.length === 0 ? (
                <p className="pathy-section__hint" role="status">Загружаем ближайшие занятия…</p>
              ) : next ? (
                <div className="pathy-next-card">
                  <div className="pathy-next-card__date">
                    <CalendarDays size={19} aria-hidden />
                    <span>
                      {next.event_date
                        ? new Date(next.event_date + "T12:00:00").toLocaleDateString("ru", { day: "numeric", month: "short" })
                        : "Дата не указана"}
                    </span>
                  </div>
                  <div className="pathy-next-card__content">
                    <p className="pathy-next-card__meta">
                      {next.subjects?.name ?? (next.event_type === "diagnostic" ? "Диагностика" : "Занятие")}
                    </p>
                    <h2 className="pathy-next-card__title">
                      {next.title ?? next.topics?.title ?? "Ближайшее занятие"}
                    </h2>
                    <p className="pathy-next-card__footnote">
                      {next.event_type === "diagnostic" ? "Диагностика — по вашему выбору" : "Из вашего календаря"}
                    </p>
                  </div>
                  {next.lesson_id ? (
                    <Link to="/student/lesson/$lessonId" params={{ lessonId: next.lesson_id }} className="pf-btn">
                      Открыть <ArrowRight size={17} aria-hidden />
                    </Link>
                  ) : next.diagnostic_session_id ? (
                    <Link to="/student/diagnostic/$sessionId" params={{ sessionId: next.diagnostic_session_id }} className="pf-btn">
                      Открыть <ArrowRight size={17} aria-hidden />
                    </Link>
                  ) : (
                    <Link to="/student/calendar" className="pf-btn pf-btn--ghost">
                      Календарь <ArrowRight size={17} aria-hidden />
                    </Link>
                  )}
                </div>
              ) : (
                <EmptyState
                  icon={<CalendarDays size={22} />}
                  title="Ближайших занятий пока нет"
                  description="Вы можете продолжить обучение из маршрута или выбрать предмет. Диагностика необязательна."
                  action={
                    <Link to="/student/path" className="pf-btn pf-btn--ghost">
                      Перейти к маршруту <ArrowRight size={16} aria-hidden />
                    </Link>
                  }
                />
              )}
            </SectionBoundary>
          </section>

          <section className="pathy-section">
            <SectionEyebrow
              section="Темы для внимания"
              mark="ultra"
              right={<Link to="/student/analytics" className="pathy-section__link">Аналитика <ArrowRight size={15} aria-hidden /></Link>}
            />
            <SectionBoundary name="Темы для внимания">
              {weak.isError ? (
                <p role="alert" className="pathy-inline-error">Не удалось загрузить сведения о темах.</p>
              ) : weak.isFetching && weak.data.length === 0 ? (
                <p className="pathy-section__hint" role="status">Проверяем доступные сведения…</p>
              ) : weak.data.length === 0 ? (
                <EmptyState
                  title={hasProgressEvidence ? "Тем для повторения сейчас не показано" : "Пока недостаточно данных"}
                  description={hasProgressEvidence
                    ? "Это не означает, что все темы освоены. Следующие рекомендации появятся по мере работы."
                    : "После занятий или диагностики здесь появятся темы, к которым стоит вернуться."}
                />
              ) : (
                <ul className="pathy-link-list">
                  {weak.data.map((z) => (
                    <li key={z.topic_id}>
                      <Link to="/student/topics/$topicId" params={{ topicId: z.topic_id }} className="pathy-link-list__item">
                        <div>
                          <p className="pathy-link-list__meta">{z.subject_title}</p>
                          <span className="pathy-link-list__title">{z.topic_title}</span>
                        </div>
                        <ArrowRight className="pathy-link-list__arrow" size={18} aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </SectionBoundary>
          </section>
        </div>

        <aside className="pathy-screen__secondary" aria-label="Дополнительные действия">
          <section className="pathy-side-panel">
            <div className="pathy-side-panel__head">
              <Compass size={21} aria-hidden />
              <h2>Учиться своим способом</h2>
            </div>
            <p>Вы можете менять последовательность действий и возвращаться к темам. Маршрут помогает ориентироваться, а не ограничивает выбор.</p>
            <Link to="/student/path" className="pathy-side-panel__link">
              Открыть маршрут <ArrowRight size={17} aria-hidden />
            </Link>
          </section>
          <section className="pathy-section">
            <SectionEyebrow section="Рекомендации" mark="ink" />
            <SectionBoundary name="Рекомендации">
              {recs.isError ? (
                <p role="alert" className="pathy-inline-error">Не удалось загрузить рекомендации.</p>
              ) : recs.isFetching && recs.data.length === 0 ? (
                <p className="pathy-section__hint" role="status">Загружаем рекомендации…</p>
              ) : recs.data.length === 0 ? (
                <p className="pathy-section__hint">Рекомендаций пока нет. Можно начать с интересующей вас темы.</p>
              ) : (
                <ol className="pathy-recommendations">
                  {recs.data.slice(0, 4).map((s, i) => (
                    <li key={s.topic_id + "-" + s.kind}>
                      <Link to="/student/topics/$topicId" params={{ topicId: s.topic_id }} className="pathy-recommendations__item">
                        <span className="pathy-recommendations__number">{String(i + 1).padStart(2, "0")}</span>
                        <span>
                          <strong>{s.topic_title}</strong>
                          <small>{s.subject_title}{s.reason ? " · " + s.reason : ""}</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </SectionBoundary>
          </section>
          <div className="pathy-side-link">
            <BookOpenText size={19} aria-hidden />
            <Link to="/student/library">Учебная библиотека <ArrowRight size={16} aria-hidden /></Link>
          </div>
        </aside>
      </div>
    </article>
  );
}
