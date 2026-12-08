import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpenText, ChartNoAxesCombined, ClipboardList, UsersRound } from "lucide-react";

import { SectionEyebrow } from "@/components/oge/section-eyebrow";
import { EmptyState } from "@/components/ui/empty-state";
import { listMyTeacherStudents } from "@/lib/teacher.functions";

export const Route = createFileRoute("/_authenticated/teacher/")({
  component: TeacherDashboard,
});

type TeacherStudent = {
  link_id: string;
  student_profile_id?: string | null;
  status?: string | null;
  needs_attention?: boolean;
  last_active?: string | null;
  weak_count?: number;
  avg_mastery?: number;
  student?: {
    id?: string;
    display_name?: string | null;
    grade?: string | number | null;
  } | null;
};

const LINK_STATUS: Record<string, string> = {
  active: "Активен",
  paused: "Приостановлен",
  completed: "Завершён",
  archived: "В архиве",
};

function TeacherDashboard() {
  const fn = useServerFn(listMyTeacherStudents);
  const studentsQuery = useQuery({
    queryKey: ["teacher", "students", "envelope-v2"],
    queryFn: async () => {
      const data = await fn();
      if (!data || !Array.isArray(data.students)) throw new Error("Unexpected teacher students response");
      return data;
    },
  });

  const students = Array.isArray(studentsQuery.data?.students) ? studentsQuery.data.students : [];
  const active = students.filter((s) => s.status === "active");
  const needsReview = active.filter((s) => s.needs_attention);
  const loaded = !studentsQuery.isPending && !studentsQuery.isError;

  return (
    <article className="pathy-screen pathy-screen--teacher">
      <div className="pathy-screen__eyebrow">
        <span>Главная / преподаватель</span>
        <span>Кабинет преподавателя</span>
      </div>

      <header className="pathy-hero pathy-hero--teacher">
        <div className="pathy-hero__content">
          <p className="pathy-hero__kicker">Рабочее пространство</p>
          <h1 className="pathy-hero__title">Работа с учениками</h1>
          <p className="pathy-hero__description">
            Здесь вы можете посмотреть результаты учеников, их занятия и темы, которым стоит уделить внимание.
          </p>
          <div className="pathy-hero__actions">
            <Link to="/teacher/students" className="pf-btn">
              Мои ученики <ArrowRight size={17} aria-hidden />
            </Link>
            <Link to="/teacher/analytics" className="pf-btn pf-btn--ghost">
              Аналитика
            </Link>
          </div>
        </div>
        <span className="pathy-hero__art" aria-hidden="true" />
      </header>

      <div className="pathy-screen__summary pathy-screen__summary--teacher" aria-label="Сведения о связанных учениках">
        <div className="pathy-summary-item">
          <span className="pathy-summary-item__label">Связанных учеников</span>
          <strong className="pathy-summary-item__value">{loaded ? students.length : "—"}</strong>
        </div>
        <div className="pathy-summary-item">
          <span className="pathy-summary-item__label">Активных связей</span>
          <strong className="pathy-summary-item__value">{loaded ? active.length : "—"}</strong>
        </div>
        <div className="pathy-summary-item">
          <span className="pathy-summary-item__label">Для проверки</span>
          <strong className="pathy-summary-item__value">{loaded ? needsReview.length : "—"}</strong>
        </div>
      </div>

      <div className="pathy-screen__columns pathy-screen__columns--teacher">
        <div className="pathy-screen__primary">
          <section className="pathy-section">
            <SectionEyebrow
              section="Мои ученики"
              sub="Недавно добавленные ученики"
              mark="mustard"
              right={<Link to="/teacher/students" className="pathy-section__link">Весь список <ArrowRight size={16} aria-hidden /></Link>}
            />
            {studentsQuery.isError ? (
              <p role="alert" className="pathy-inline-error">
                Не удалось загрузить список учеников. Попробуйте открыть его ещё раз.
              </p>
            ) : studentsQuery.isPending ? (
              <p role="status" className="pathy-section__hint">Загружаем список учеников…</p>
            ) : students.length === 0 ? (
              <EmptyState
                icon={<UsersRound size={24} />}
                title="Сейчас нет связанных учеников"
                description="Попросите ученика добавить вас по адресу электронной почты в своём профиле. После этого он появится здесь."
                action={<Link to="/teacher/students" className="pf-btn pf-btn--ghost">Перейти к ученикам</Link>}
              />
            ) : (
              <ul className="pathy-teacher-list">
                {students.slice(0, 6).map((s) => {
                  const name = s.student?.display_name || "Имя не указано";
                  const studentId = s.student?.id || s.student_profile_id;
                  const inner = (
                    <>
                      <span className="pathy-teacher-list__avatar" aria-hidden="true">
                        {name === "Имя не указано" ? "У" : name.trim().slice(0, 1).toLocaleUpperCase("ru")}
                      </span>
                      <span className="pathy-teacher-list__identity">
                        <strong>{name}</strong>
                        <small>
                          {s.student?.grade ? String(s.student.grade) + " класс" : "Класс не указан"}
                          {s.last_active ? " · Есть сведения об освоении тем" : " · Пока нет сведений об освоении"}
                        </small>
                      </span>
                      <span className="pathy-teacher-list__status">
                        {s.status === "active" && s.needs_attention
                          ? "Проверить сведения"
                          : LINK_STATUS[s.status || ""] || "Статус не указан"}
                      </span>
                      <ArrowRight size={17} className="pathy-teacher-list__arrow" aria-hidden />
                    </>
                  );
                  return (
                    <li key={s.link_id}>
                      {studentId ? (
                        <Link to="/teacher/students/$studentId" params={{ studentId }} className="pathy-teacher-list__item">
                          {inner}
                        </Link>
                      ) : (
                        <div className="pathy-teacher-list__item" aria-label="Профиль ученика недоступен">{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="pathy-screen__secondary" aria-label="Инструменты преподавателя">
          <section className="pathy-side-panel pathy-side-panel--teacher">
            <div className="pathy-side-panel__head">
              <ClipboardList size={21} aria-hidden />
              <h2>Планирование и проверка</h2>
            </div>
            <p>Откройте связанный профиль, чтобы посмотреть доступные сведения и определить следующий шаг работы.</p>
            <Link to="/teacher/students" className="pathy-side-panel__link">
              К списку учеников <ArrowRight size={17} aria-hidden />
            </Link>
          </section>
          <section className="pathy-section">
            <SectionEyebrow section="Разделы" mark="ink" />
            <nav className="pathy-teacher-shortcuts" aria-label="Быстрые действия преподавателя">
              <Link to="/teacher/lessons"><BookOpenText size={18} aria-hidden /> Занятия <ArrowRight size={15} aria-hidden /></Link>
              <Link to="/teacher/analytics"><ChartNoAxesCombined size={18} aria-hidden /> Аналитика <ArrowRight size={15} aria-hidden /></Link>
              <Link to="/teacher/advisor"><ClipboardList size={18} aria-hidden /> Советник <ArrowRight size={15} aria-hidden /></Link>
            </nav>
          </section>
        </aside>
      </div>
    </article>
  );
}
