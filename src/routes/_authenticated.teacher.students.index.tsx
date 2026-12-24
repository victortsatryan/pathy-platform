import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, UsersRound } from "lucide-react";

import { SectionEyebrow } from "@/components/oge/section-eyebrow";
import { EmptyState } from "@/components/ui/empty-state";
import { listMyTeacherStudents, updateLinkStatus, unlinkStudent } from "@/lib/teacher.functions";

export const Route = createFileRoute("/_authenticated/teacher/students/")({
  component: StudentsPage,
});

const FILTERS = [
  { key: "all", label: "Все" },
  { key: "active", label: "Активные" },
  { key: "attention", label: "Для проверки" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

const STATUS_LABEL: Record<string, string> = {
  active: "Активна",
  paused: "Приостановлена",
  completed: "Завершена",
  archived: "В архиве",
};

function StudentsPage() {
  const qc = useQueryClient();
  const fetchStudents = useServerFn(listMyTeacherStudents);
  const statusFn = useServerFn(updateLinkStatus);
  const unlinkFn = useServerFn(unlinkStudent);

  // One envelope contract across teacher dashboard, profile and student list.
  const query = useQuery({
    queryKey: ["teacher", "students", "envelope-v2"],
    queryFn: async () => {
      const result = await fetchStudents();
      if (!result || !Array.isArray(result.students)) {
        throw new Error("Unexpected teacher students response");
      }
      return result;
    },
  });
  const students = Array.isArray(query.data?.students) ? query.data.students : [];
  const [filter, setFilter] = useState<FilterKey>("all");

  const refresh = () => qc.invalidateQueries({ queryKey: ["teacher", "students"] });

  const statusMut = useMutation({
    mutationFn: (params: { link_id: string; status: "active" | "paused" | "archived" }) =>
      statusFn({ data: params }),
    onSuccess: () => {
      toast.success("Статус связи обновлён");
      refresh();
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Не удалось изменить статус"),
  });
  const unlinkMut = useMutation({
    mutationFn: (link_id: string) => unlinkFn({ data: { link_id } }),
    onSuccess: () => {
      toast.success("Связь с учеником удалена");
      refresh();
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Не удалось удалить связь"),
  });

  const filtered = students.filter((student) => {
    if (filter === "active") return student.status === "active";
    if (filter === "attention") return student.status === "active" && student.needs_attention;
    return true;
  });

  return (
    <article className="pathy-teacher-page">
      <header className="pathy-teacher-heading">
        <div className="pathy-teacher-heading__text">
          <p className="pf-eyebrow">Преподаватель / ученики</p>
          <h1 className="pf-h1">Мои ученики</h1>
          <p className="pf-lead">
            Здесь собраны ученики, связанные с вашим профилем. Открывайте их результаты, занятия и заметки.
          </p>
        </div>
        <div className="pathy-teacher-heading__art" aria-hidden="true" />
      </header>

      <section className="pathy-teacher-section">
        <SectionEyebrow section="Связь с учеником" mark="mustard" />
        <p className="pathy-teacher-help">
          Попросите ученика найти вас по адресу электронной почты в своём профиле.
          После добавления он появится в этом списке.
        </p>
      </section>

      <section className="pathy-teacher-section">
        <SectionEyebrow
          section="Список учеников"
          sub={!query.isPending && !query.isError ? String(students.length) : undefined}
          mark="ink"
        />
        <div className="pathy-teacher-filter" role="group" aria-label="Фильтр учеников">
          {FILTERS.map((option) => (
            <button
              type="button"
              key={option.key}
              className="pathy-teacher-filter__button"
              aria-pressed={filter === option.key}
              onClick={() => setFilter(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {query.isError || (query.isSuccess && !Array.isArray(query.data?.students)) ? (
          <div className="pathy-teacher-error" role="alert">
            Не удалось загрузить учеников.
            <button type="button" className="pathy-teacher-text-button" onClick={() => query.refetch()}>
              Повторить
            </button>
          </div>
        ) : query.isPending ? (
          <p role="status" className="pathy-teacher-hint">Загружаем список…</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<UsersRound size={23} />}
            title={filter === "all" ? "Пока нет связанных учеников" : "По этому фильтру учеников нет"}
            description={filter === "all"
              ? "Попросите ученика добавить вас по адресу электронной почты."
              : "Выберите другой фильтр, чтобы увидеть остальные связи."}
          />
        ) : (
          <ul className="pathy-teacher-students">
            {filtered.map((student) => {
              const profileId = student.student?.id ?? student.student_profile_id;
              const linkInactive = student.status === "paused" || student.status === "archived" || student.status === "completed";
              const displayName =
                student.student?.display_name?.trim() ||
                (linkInactive && !student.student
                  ? "Ученик · связь с " + (student.started_at ? new Date(student.started_at).toLocaleDateString("ru") : "неизвестной даты")
                  : null) ||
                (student.student?.grade ? "Ученик · " + student.student.grade + " класс" : "Имя не указано");
              const hasMeasurements = Boolean(student.last_active);
              return (
                <li key={student.link_id} className="pathy-teacher-students__row">
                  <div className="pathy-teacher-students__identity">
                    <span className="pathy-teacher-students__avatar" aria-hidden="true">
                      {displayName.slice(0, 1).toLocaleUpperCase("ru")}
                    </span>
                    <div className="min-w-0">
                      {profileId && !linkInactive ? (
                        <Link to="/teacher/students/$studentId" params={{ studentId: profileId }} className="pathy-teacher-students__name">
                          {displayName} <ArrowRight size={15} aria-hidden />
                        </Link>
                      ) : (
                        <span className="pathy-teacher-students__name">{displayName}</span>
                      )}
                      <p className="pathy-teacher-students__meta">
                        {linkInactive
                          ? (STATUS_LABEL[student.status ?? ""] ?? "Связь неактивна") + " — данные ученика скрыты, пока связь не активна"
                          : hasMeasurements
                          ? "Освоение тем: " + student.avg_mastery + "% · тем для внимания: " + student.weak_count
                          : "Недостаточно данных об освоении тем"}
                        {student.last_active ? " · обновлено " + new Date(student.last_active).toLocaleDateString("ru") : ""}
                      </p>
                    </div>
                  </div>
                  <div className="pathy-teacher-students__actions">
                    {student.status === "active" && student.needs_attention && (
                      <span className="pathy-teacher-attention">Для проверки</span>
                    )}
                    <label className="pathy-teacher-select-label">
                      Статус связи
                      <select
                        value={student.status === "paused" || student.status === "archived" || student.status === "completed" ? student.status : "active"}
                        disabled={statusMut.isPending}
                        onChange={(event) => statusMut.mutate({
                          link_id: student.link_id,
                          status: event.target.value as "active" | "paused" | "archived",
                        })}
                      >
                        <option value="active">{STATUS_LABEL.active}</option>
                        <option value="paused">{STATUS_LABEL.paused}</option>
                        <option value="archived">{STATUS_LABEL.archived}</option>
                        <option value="completed" disabled>{STATUS_LABEL.completed}</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className="pathy-teacher-remove"
                      disabled={unlinkMut.isPending}
                      onClick={() => {
                        if (typeof window === "undefined" || window.confirm("Удалить связь с учеником «" + displayName + "»?")) {
                          unlinkMut.mutate(student.link_id);
                        }
                      }}
                    >
                      Удалить связь
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </article>
  );
}
