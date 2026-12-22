import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, CalendarDays, Compass, RefreshCw } from "lucide-react";

import { SectionEyebrow } from "@/components/oge/section-eyebrow";
import { EmptyState } from "@/components/ui/empty-state";
import {
  generateLearningPath,
  generateCalendarFromLearningPath,
} from "@/lib/learning-path.functions";
import { buildLessonFromPathItem } from "@/lib/lesson.functions";
import type { LearningPathItem } from "@/lib/models/schemas";
import { listQuery } from "@/lib/query/defaults";
import { learningPathRepo } from "@/lib/repositories/learning-path.repository";
import { choosePrimaryLearningPath, isStandaloneTopicPath } from "@/lib/learning-path-kind";

export const Route = createFileRoute("/_authenticated/student/path")({
  component: PathPage,
});

const PRIORITY_LABEL: Record<number, string> = {
  4: "В первую очередь",
  3: "Важная тема",
  2: "В плановом порядке",
  1: "Можно позже",
};

function stepCountLabel(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  const suffix =
    lastTwo >= 11 && lastTwo <= 14 ? "шагов"
      : last === 1 ? "шаг"
      : last >= 2 && last <= 4 ? "шага"
      : "шагов";
  return String(count) + " " + suffix;
}

function stageStatus(item: LearningPathItem, nextId?: string) {
  if (item.lessons?.status === "completed") return "Завершён";
  if (item.id === nextId) return "Следующий шаг";
  return "В маршруте";
}

function PathPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const genPath = useServerFn(generateLearningPath);
  const genCal = useServerFn(generateCalendarFromLearningPath);
  const buildLesson = useServerFn(buildLessonFromPathItem);

  const list = useQuery(listQuery(["learning-paths"], () => learningPathRepo.paths()));
  const paths = list.data ?? [];
  const primary = choosePrimaryLearningPath(paths);
  const singleTopics = paths.filter(isStandaloneTopicPath);
  const previousMainPaths = paths.filter(
    (path) => !isStandaloneTopicPath(path) && path.id !== primary?.id,
  );
  // A topic lesson is never silently promoted to the main route.
  const selected = paths.find((path) => path.id === selectedPathId) ?? primary;
  const activeId = selected?.id;
  const viewingStandalone = !!selected && isStandaloneTopicPath(selected);
  const viewingArchived = selected?.status === "archived";
  const hasActivePrimary = primary?.status === "active";

  const detail = useQuery({
    queryKey: ["learning-path", activeId],
    queryFn: () => learningPathRepo.detail(activeId!),
    enabled: !!activeId,
  });

  const generate = useMutation({
    mutationFn: () => genPath({ data: { weeks: 4 } }),
    onSuccess: (res) => {
      if ((res as { ok?: boolean } | null)?.ok) {
        setSelectedPathId(null);
        void queryClient.invalidateQueries({ queryKey: ["learning-paths"] });
        router.invalidate();
      }
    },
  });

  const buildCalendar = useMutation({
    mutationFn: () => genCal({ data: { path_id: activeId! } }),
    onSuccess: () => router.invalidate(),
  });

  const openLesson = useMutation({
    mutationFn: (itemId: string) => buildLesson({ data: { path_item_id: itemId } }),
    onSuccess: (res) => {
      const lessonId = (res as { lesson_id?: string } | null)?.lesson_id;
      if (lessonId)
        router.navigate({
          to: "/student/lesson/$lessonId",
          params: { lessonId },
        });
    },
  });

  const generated = generate.data as { ok?: boolean; message?: string } | undefined;
  const generateNotice =
    generated && !generated.ok
      ? (generated.message ?? "Маршрут не удалось сформировать.")
      : generate.error
        ? (generate.error as Error).message
        : null;

  const items = detail.data?.items ?? [];
  const nextItem = items.find((it) => it.lessons?.status !== "completed");

  return (
    <article className="pathy-screen pathy-screen--path">
      <div className="pathy-screen__eyebrow">
        <span>Обучение / маршрут</span>
        <Link to="/student/calendar" className="pathy-section__link">
          Календарь <ArrowRight size={15} aria-hidden />
        </Link>
      </div>

      <header className="pathy-hero pathy-hero--path">
        <div className="pathy-hero__content">
          <p className="pathy-hero__kicker">Ваш план обучения</p>
          <h1 className="pathy-hero__title">Мой маршрут</h1>
          <p className="pathy-hero__description">
            Здесь собраны доступные шаги обучения. Вы можете продолжить с ближайшего или выбрать другую тему.
          </p>
          <div className="pathy-hero__actions">
            <Link to="/student/subjects" className="pf-btn pf-btn--ghost">
              Мои предметы <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        </div>
        <span className="pathy-hero__art" aria-hidden="true" />
      </header>

      <section className="pathy-route-actions" aria-label="Действия с маршрутом">
        <div className="pathy-route-actions__heading">
          <Compass size={22} aria-hidden />
          <div>
            <h2>Ваш маршрут</h2>
            <p>Порядок действий можно пересматривать. Диагностика не обязательна для каждого сценария.</p>
          </div>
        </div>
        <div className="pathy-route-actions__buttons">
          <button
            type="button"
            onClick={() => generate.mutate()}
            disabled={generate.isPending}
            className={hasActivePrimary ? "pf-btn pf-btn--ghost" : "pf-btn"}
          >
            {generate.isPending ? "Составляем…" : hasActivePrimary ? "Обновить маршрут" : "Составить маршрут"}
            {!generate.isPending && <RefreshCw size={16} aria-hidden />}
          </button>
          {activeId && !viewingArchived && nextItem && (
            <button
              type="button"
              onClick={() => openLesson.mutate(nextItem.id)}
              disabled={openLesson.isPending}
              className="pf-btn"
            >
              {openLesson.isPending ? "Открываем…" : "Продолжить"}
              {!openLesson.isPending && <ArrowRight size={17} aria-hidden />}
            </button>
          )}
          {activeId && !viewingStandalone && !viewingArchived && !nextItem && (
            <button
              type="button"
              onClick={() => buildCalendar.mutate()}
              disabled={buildCalendar.isPending}
              className="pf-btn pf-btn--ghost"
            >
              {buildCalendar.isPending ? "Формируем…" : "Добавить занятия в календарь"}
              <CalendarDays size={16} aria-hidden />
            </button>
          )}
          {primary && selected?.id !== primary.id && (
            <button type="button" className="pf-btn pf-btn--ghost"
              onClick={() => setSelectedPathId(null)}>
              К основному маршруту
            </button>
          )}
        </div>
      </section>

      {generateNotice && <p role="alert" className="pathy-inline-error">{generateNotice}</p>}
      {openLesson.error && (
        <p role="alert" className="pathy-inline-error">
          Не удалось открыть занятие. Попробуйте ещё раз.
        </p>
      )}
      {buildCalendar.error && (
        <p role="alert" className="pathy-inline-error">
          Не удалось сформировать календарь. Попробуйте ещё раз.
        </p>
      )}

      {singleTopics.length > 0 && (
        <section className="pathy-section pathy-section--route" aria-label="Отдельные темы">
          <SectionEyebrow section="Отдельные темы" mark="mustard"
            sub={stepCountLabel(singleTopics.length)} />
          <div className="flex flex-wrap gap-2">
            {singleTopics.map((path) => (
              <button key={path.id} type="button"
                className="pf-btn pf-btn--ghost"
                aria-pressed={selected?.id === path.id}
                onClick={() => setSelectedPathId(path.id)}>
                {path.title && !/^Маршрут на \d+ нед\.$/.test(path.title)
                  ? path.title : "Самостоятельная тема"}
              </button>
            ))}
          </div>
        </section>
      )}
      {previousMainPaths.length > 0 && (
        <section className="pathy-section pathy-section--route" aria-label="Предыдущие маршруты">
          <SectionEyebrow section="Предыдущие маршруты" mark="mustard" />
          <div className="flex flex-wrap gap-2">
            {previousMainPaths.map((path) => (
              <button key={path.id} type="button"
                className="pf-btn pf-btn--ghost"
                aria-pressed={selected?.id === path.id}
                onClick={() => setSelectedPathId(path.id)}>
                {path.title || "Маршрут"}{path.status === "archived" ? " · архив" : ""}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="pathy-section pathy-section--route">
        <SectionEyebrow
          section={viewingStandalone ? (detail.data?.path?.title || "Отдельная тема") : (detail.data?.path?.title || "Шаги маршрута")}
          mark="mustard"
          sub={detail.data ? stepCountLabel(items.length) : undefined}
          right={
            detail.data?.path?.start_date || detail.data?.path?.end_date ? (
              <span className="pathy-section__hint">
                {detail.data.path.start_date ?? "—"} — {detail.data.path.end_date ?? "—"}
              </span>
            ) : null
          }
        />

        {list.isError ? (
          <p role="alert" className="pathy-inline-error">Не удалось загрузить маршрут.</p>
        ) : list.isFetching && !activeId ? (
          <p role="status" className="pathy-section__hint">Загружаем маршрут…</p>
        ) : !activeId ? (
          <EmptyState
            icon={<Compass size={25} />}
            title="Маршрут пока не создан"
            description="Можно сформировать маршрут или сначала выбрать предмет. Диагностика — один из возможных способов начать."
            action={<Link to="/student/subjects" className="pf-btn pf-btn--ghost">Выбрать предмет</Link>}
          />
        ) : detail.isError ? (
          <p role="alert" className="pathy-inline-error">
            Не удалось загрузить шаги маршрута. Попробуйте обновить страницу.
          </p>
        ) : detail.isFetching && !detail.data ? (
          <p role="status" className="pathy-section__hint">Загружаем шаги маршрута…</p>
        ) : items.length === 0 ? (
          <EmptyState
            title="В маршруте пока нет шагов"
            description="Попробуйте пересобрать маршрут или выберите тему для самостоятельного изучения."
          />
        ) : (
          <ol className={items.length > 1 ? "pathy-route-list" : "pathy-route-list pathy-route-list--single"}>
            {items.map((it, index) => {
              const isNext = nextItem?.id === it.id;
              const isDone = it.lessons?.status === "completed";
              return (
                <li
                  key={it.id}
                  className={[
                    "pathy-route-item",
                    isNext ? "pathy-route-item--next" : "",
                    isDone ? "pathy-route-item--done" : "",
                    it.priority >= 4 ? "pathy-route-item--priority" : "",
                  ].filter(Boolean).join(" ")}
                >
                  <div className="pathy-route-item__marker">
                    <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="pathy-route-item__body">
                    <div className="pathy-route-item__meta">
                      <span>{it.subjects?.name || "Учебный шаг"}</span>
                      <span aria-hidden="true">·</span>
                      <span>{stageStatus(it, nextItem?.id)}</span>
                      {it.priority >= 3 && (
                        <span className="pathy-route-item__priority">
                          {PRIORITY_LABEL[it.priority] || "Важная тема"}
                        </span>
                      )}
                    </div>
                    <h3 className="pathy-route-item__title">{it.title}</h3>
                    {it.description && <p className="pathy-route-item__description">{it.description}</p>}
                    <button
                      type="button"
                      className="pathy-route-item__action"
                      onClick={() => openLesson.mutate(it.id)}
                      disabled={openLesson.isPending}
                    >
                      Открыть занятие <ArrowRight size={15} aria-hidden />
                    </button>
                  </div>
                  {it.planned_date && (
                    <time className="pathy-route-item__date" dateTime={it.planned_date}>
                      {it.planned_date}
                    </time>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </article>
  );
}
