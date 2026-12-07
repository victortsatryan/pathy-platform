import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { SectionEyebrow } from "@/components/oge/section-eyebrow";
import { PathyLogo } from "@/components/oge/logo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useAuth } from "@/hooks/use-auth";
import {
  addStudentSubject,
  updateMyStudentProfile,
} from "@/lib/student-profile.functions";
import {
  findTeacherByEmail,
  linkMyTeacher,
  listMyTeachers,
  unlinkMyTeacher,
} from "@/lib/teacher.functions";
import {
  EMPTY_PROFILE_ANALYTICS,
  type StudentProfile,
  type Subject,
  type SubjectProgram,
} from "@/lib/models/schemas";
import { itemQuery, listQuery } from "@/lib/query/defaults";
import { studentRepo } from "@/lib/repositories/student.repository";

export const Route = createFileRoute("/_authenticated/student/profile")({
  component: StudentProfilePage,
});

const STATUS_LABEL: Record<string, string> = {
  not_started: "не начато",
  weak: "слабая",
  learning: "в работе",
  stable: "стабильно",
  mastered: "освоено",
  needs_review: "на повторение",
};

const MISTAKE_LABEL: Record<string, string> = {
  concept_gap: "пробел в понятии",
  careless_error: "невнимательность",
  calculation_error: "ошибка вычислений",
  grammar_error: "грамматика",
  misread_task: "неверно понял условие",
  no_strategy: "нет стратегии",
  vocabulary_gap: "лексика",
  memory_gap: "память",
  other: "другое",
};

function StudentProfilePage() {
  const qc = useQueryClient();
  const addSubject = useServerFn(addStudentSubject);

  const profile = useQuery(itemQuery(["student-profile"], () => studentRepo.profile()));
  const mySubjects = useQuery(listQuery(["student-subjects"], () => studentRepo.subjects()));
  const catalog = useQuery(listQuery(["subjects-catalog"], () => studentRepo.subjectCatalog()));
  const analytics = useQuery({
    queryKey: ["student-analytics"],
    queryFn: () => studentRepo.profileAnalytics(),
    initialData: EMPTY_PROFILE_ANALYTICS,
    initialDataUpdatedAt: 0,
  });
  const weak = useQuery(listQuery(["student-weak"], () => studentRepo.weakTopics()));
  const mistakes = useQuery(listQuery(["student-mistakes"], () => studentRepo.recentMistakes()));

  const taken = new Set(mySubjects.data.map((s) => s.subject?.id));
  const available = catalog.data.filter((s) => !taken.has(s.id));

  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const firstSubjectId = selectedSubjectId ?? mySubjects.data[0]?.subject?.id ?? null;

  const topicProgress = useQuery({
    ...listQuery(["topic-progress-real", firstSubjectId], () =>
      studentRepo.topicProgress(firstSubjectId!),
    ),
    enabled: !!firstSubjectId,
  });

  const addMut = useMutation({
    mutationFn: (data: {
      subject_id: string;
      program_id?: string | null;
      goal?: string;
      target_score?: string;
    }) => addSubject({ data }),
    onSuccess: () => {
      toast.success("Предмет добавлен");
      qc.invalidateQueries({ queryKey: ["student-subjects"] });
      qc.invalidateQueries({ queryKey: ["student-analytics"] });
      qc.invalidateQueries({ queryKey: ["topic-progress-real"] });
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Не удалось добавить"),
  });

  const p = profile.data;
  const displayName = p?.display_name?.trim() || "";
  const { user } = useAuth();
  const primary = mySubjects.data[0] ?? null;
  const primaryProgram = primary?.program?.title ?? primary?.subject?.name ?? null;
  const primaryExam = primary?.program?.exam_type ?? primary?.subject?.exam_type ?? null;

  return (
    <main className="min-h-screen" style={{ background: "var(--pf-paper)" }}>
      <div className="max-w-5xl mx-auto px-10 py-14 pf-rise pathy-student-content">
        <div className="pf-section-eyebrow">
          <span className="pf-section-eyebrow__label inline-flex items-center gap-3">
            <PathyLogo size="sm" />
            <span>/ профиль · ученик</span>
          </span>
        </div>

        <header className="mt-10 mb-14 max-w-3xl">
          <p className="pf-eyebrow mb-3">
            Мой профиль{p?.grade ? ` · ${p.grade} класс` : ""}
          </p>
          <h1 className="pf-h1" style={{ maxWidth: "18ch" }}>
            {displayName || user?.email || "Профиль ученика"}
          </h1>
          <span
            aria-hidden
            className="block mt-4"
            style={{ width: 56, height: 2, background: "var(--pathy-color-ochre)" }}
          />
          <p className="pf-lead mt-6">
            {p?.learning_goal ||
              "Здесь собраны ваши цели, выбранные предметы и доступные сведения об обучении."}
          </p>
        </header>

        {/* Паспорт ученика */}
        <section className="mb-16">
          <SectionEyebrow
            section="О вас"
            sub="данные профиля"
            right={<ProfileEditDialog profile={p ?? null} />}
          />
          <dl className="mt-6 border-t border-[color:var(--pf-line-strong)]">
            <Field label="имя" value={displayName || "—"} />
            <Field label="почта" value={user?.email ?? "—"} />
            <Field label="класс" value={p?.grade ? `${p.grade} класс` : "—"} />
            <Field
              label="система"
              value={p?.education_system === "ru_school" ? "Российская школа" : p?.education_system ?? "—"}
            />
            <Field label="экзамен" value={p?.target_exam ?? primaryExam ?? "—"} />
            <Field label="программа" value={primaryProgram ?? "—"} />
            <Field label="цель" value={p?.learning_goal ?? "—"} />
            <Field label="целевой балл" value={p?.target_score ?? "—"} />
            <Field
              label="дата цели"
              value={
                p?.target_date
                  ? new Date(p.target_date).toLocaleDateString("ru-RU")
                  : "—"
              }
            />
            <Field label="время в неделю" value={p?.available_time ?? "—"} />
            <Field label="ID профиля" value={p?.id ?? "—"} />
          </dl>
        </section>

        {/* Преподаватель */}
        <TeacherLinkSection />

        {/* Сводка */}
        <section className="mb-16">
          <SectionEyebrow section="сводка" sub="ключевые числа" />
          <dl className="mt-6 grid sm:grid-cols-4 gap-0 border-t border-[color:var(--pf-line-strong)]">
            <Metric label="предметов" value={mySubjects.isError ? "—" : mySubjects.data.length} />
            <Metric label="тем для внимания" value={analytics.isError ? "—" : analytics.data?.bySubject?.length ? analytics.data.weakCount : "Нет данных"} accent />
            <Metric label="на повторение" value={analytics.isError ? "—" : analytics.data?.bySubject?.length ? analytics.data.reviewCount : "Нет данных"} />
            <Metric label="ошибок" value={analytics.isError ? "—" : analytics.data?.bySubject?.length ? analytics.data.mistakesCount : "Нет данных"} />
          </dl>
        </section>

        {/* Предметы */}
        <section className="mb-16">
          <SectionEyebrow
            section="мои предметы"
            sub="Предметы и программы"
            right={
              <AddSubjectDialog
                available={available}
                loading={addMut.isPending}
                onAdd={(payload) => addMut.mutateAsync(payload)}
              />
            }
          />
          {mySubjects.isLoading ? (
            <p className="mt-6 text-sm text-[color:var(--pf-muted)]">Загрузка…</p>
          ) : mySubjects.data.length === 0 ? (
            <p className="mt-6 text-sm text-[color:var(--pf-muted)]">
              Пока ни одного предмета. Нажмите «Добавить предмет», чтобы начать
              формировать маршрут.
            </p>
          ) : (
            <ul className="mt-6 border-t border-[color:var(--pf-line-strong)]">
              {mySubjects.data.map((ss) => {
                const stat = analytics.data.bySubject.find(
                  (b) => b.subject_id === ss.subject?.id,
                );
                const active = firstSubjectId === ss.subject?.id;
                return (
                  <li
                    key={ss.id}
                    className="border-b border-[color:var(--pf-line)]"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSubjectId(ss.subject?.id ?? null)}
                      className={`pathy-student-profile-subject w-full text-left items-center gap-6 py-5 px-2 transition-colors hover:bg-[color:var(--pathy-accent-cool-soft)] ${
                        active ? "bg-[color:color-mix(in_oklab,var(--pf-mustard)_10%,transparent)]" : ""
                      }`}
                    >
                      <span
                        aria-hidden
                        className="h-2 w-2 rounded-full"
                        style={{
                          background: active
                            ? "var(--pf-mustard)"
                            : "var(--pf-line-strong)",
                        }}
                      />
                      <div>
                        <p className="pf-eyebrow mb-1">
                          {ss.program?.title
                            ? "программа"
                            : ss.subject?.exam_type ?? "предмет"}
                        </p>
                        <h3 className="pf-h3">{ss.subject?.name}</h3>
                        {ss.goal && (
                          <p className="text-[13px] text-[color:var(--pf-muted)] mt-1">
                            Цель: {ss.goal}
                          </p>
                        )}
                      </div>
                      <div>
                        <div className="pf-bar">
                          <div
                            className="pf-bar__fill"
                            style={{ width: `${stat?.totalTopics ? stat.avg : 0}%` }}
                          />
                        </div>
                        <div className="flex justify-between font-mono text-[11px] text-[color:var(--pf-muted)] mt-1">
                          <span>{stat?.totalTopics ? stat.avg + "%" : "Недостаточно данных"}</span>
                          <span>
                            {stat?.totalTopics ? "Для внимания " + stat.weakCount + " · тем " + stat.totalTopics : "Нет измерений"}
                          </span>
                        </div>
                      </div>
                      <Link
                        to="/student/subjects/$subjectId"
                        params={{ subjectId: ss.subject?.id ?? "" }}
                        className="justify-self-end text-[12px] font-mono underline underline-offset-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        открыть карту тем →
                      </Link>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Темы */}
        {firstSubjectId && (
          <section className="mb-16">
            <SectionEyebrow section="карта тем" sub="темы программы и уровень освоения" />
            <p className="mt-3 text-[13px] text-[color:var(--pf-muted)]">
              Все темы выбранной программы и ваш текущий уровень по каждой. Обновляется после диагностики и занятий.
            </p>
            {topicProgress.isLoading ? (
              <p className="mt-6 text-sm text-[color:var(--pf-muted)]">Загрузка…</p>
            ) : topicProgress.data.length === 0 ? (
              <p className="mt-6 text-sm text-[color:var(--pf-muted)]">
                Темы для этого предмета ещё не загружены.
              </p>
            ) : (
              <ul className="mt-6 border-t border-[color:var(--pf-line-strong)]">
                {topicProgress.data.map((row) => (
                  <li
                    key={row.id}
                    className="pathy-student-profile-topic-row items-center gap-6 py-3 border-b border-[color:var(--pathy-border)]"
                  >
                    <span className="text-[14px]">{row.topic?.title}</span>
                    <span className="font-mono text-[13px] text-right">
                      {row.mastery_score}%
                    </span>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[color:var(--pf-muted)] text-right">
                      {STATUS_LABEL[row.status] ?? row.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Слабые темы */}
        <section className="mb-16">
          <SectionEyebrow section="внимание" sub="Темы для повторения" mark="cinnabar" />
          {weak.data.length === 0 ? (
            <p className="mt-6 text-sm text-[color:var(--pf-muted)]">
              Для рекомендаций по темам пока недостаточно результатов. Можно начать с любого занятия или пройти диагностику.
            </p>
          ) : (
            <ul className="mt-6 border-t border-[color:var(--pf-line-strong)]">
              {weak.data.map((w) => (
                <li
                  key={w.id}
                  className="grid grid-cols-[16px,1fr,200px,80px] items-center gap-4 py-3 border-b border-[color:var(--pf-line)]"
                >
                  <span
                    aria-hidden
                    className="h-2 w-2 rounded-full"
                    style={{ background: "var(--pf-cinnabar)" }}
                  />
                  <span className="text-[14px] font-medium">{w.topic?.title}</span>
                  <span className="text-[12px] text-[color:var(--pf-muted)]">
                    {w.subject?.name}
                  </span>
                  <span className="text-right font-mono text-[12px]">
                    {w.mastery_score}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Ошибки */}
        <section className="mb-16">
          <SectionEyebrow section="журнал" sub="последние ошибки" />
          {mistakes.data.length === 0 ? (
            <p className="mt-6 text-sm text-[color:var(--pf-muted)]">
              Пока пусто. Ошибки будут появляться по мере выполнения заданий.
            </p>
          ) : (
            <ul className="mt-6 border-t border-[color:var(--pf-line-strong)]">
              {mistakes.data.map((m) => (
                <li
                  key={m.id}
                  className="grid grid-cols-[160px,1fr,120px] gap-4 py-3 border-b border-[color:var(--pf-line)]"
                >
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[color:var(--pf-muted)]">
                    {MISTAKE_LABEL[m.mistake_type] ?? m.mistake_type}
                  </span>
                  <span className="text-[14px]">
                    {m.mistake_description || m.topic?.title || "—"}
                  </span>
                  <span className="font-mono text-[11px] text-[color:var(--pf-muted)] text-right">
                    {new Date(m.created_at).toLocaleDateString("ru-RU")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Быстрые действия */}
        <section>
          <SectionEyebrow section="быстрые действия" />
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link to="/student/diagnostic">Пройти диагностику</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/student/calendar">Открыть календарь</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/student/analytics">Аналитика</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/student/assistant">Спросить помощника Pathy</Link>
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="pathy-student-profile-field gap-6 py-3 border-b border-[color:var(--pathy-border)]">
      <dt className="pf-eyebrow">{label}</dt>
      <dd className="text-[14px]">{value}</dd>
    </div>
  );
}

function Metric({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent?: boolean;
}) {
  return (
    <div className="px-5 py-6 border-b border-r border-[color:var(--pf-line)] last:border-r-0">
      <dt className="pf-eyebrow mb-2">{label}</dt>
      <dd
        className="font-mono text-3xl"
        style={accent ? { color: "var(--pathy-color-blue-deep)" } : undefined}
      >
        {value}
      </dd>
    </div>
  );
}

function AddSubjectDialog({
  available,
  onAdd,
  loading,
}: {
  available: Subject[];
  onAdd: (data: {
    subject_id: string;
    program_id?: string | null;
    goal?: string;
    target_score?: string;
  }) => Promise<unknown>;
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [subjectId, setSubjectId] = useState<string>("");
  const [programId, setProgramId] = useState<string>("none");
  const [goal, setGoal] = useState("");
  const [targetScore, setTargetScore] = useState("");
  const [filter, setFilter] = useState("");

  const programs = useQuery({
    ...listQuery(["subject-programs", subjectId], () => studentRepo.programs(subjectId)),
    enabled: !!subjectId,
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return available;
    return available.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.category?.toLowerCase().includes(q) ||
        s.exam_type?.toLowerCase().includes(q),
    );
  }, [available, filter]);

  const handle = async () => {
    if (!subjectId) return;
    await onAdd({
      subject_id: subjectId,
      program_id: programId !== "none" ? programId : null,
      goal: goal || undefined,
      target_score: targetScore || undefined,
    });
    setOpen(false);
    setSubjectId("");
    setProgramId("none");
    setGoal("");
    setTargetScore("");
    setFilter("");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="h-4 w-4 mr-1" /> Добавить
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Добавить предмет</DialogTitle>
          <DialogDescription>
            Выберите предмет и, при желании, программу подготовки. Карта прогресса
            по темам будет создана автоматически.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label>Поиск по предметам</Label>
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Например, математика, английский, история"
            />
          </div>
          <div className="grid gap-2">
            <Label>Предмет</Label>
            <Select
              value={subjectId}
              onValueChange={(v) => {
                setSubjectId(v);
                setProgramId("none");
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Выберите предмет…" />
              </SelectTrigger>
              <SelectContent>
                {filtered.length === 0 ? (
                  <div className="px-3 py-2 text-sm text-muted-foreground">
                    Ничего не найдено.
                  </div>
                ) : (
                  filtered.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                      {s.exam_type ? ` · ${s.exam_type}` : ""}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
          {subjectId && (programs.data ?? []).length > 0 && (
            <div className="grid gap-2">
              <Label>Программа (опционально)</Label>
              <Select value={programId} onValueChange={setProgramId}>
                <SelectTrigger>
                  <SelectValue placeholder="Без программы" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Без программы</SelectItem>
                  {programs.data.map((p: SubjectProgram) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid gap-2">
            <Label>Цель (опционально)</Label>
            <Input
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Например, улучшить оценку по математике"
            />
          </div>
          <div className="grid gap-2">
            <Label>Целевой балл (опционально)</Label>
            <Input
              value={targetScore}
              onChange={(e) => setTargetScore(e.target.value)}
              placeholder="90"
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handle} disabled={!subjectId || loading}>
            {loading ? "Добавляем…" : "Добавить"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const TIME_OPTIONS = [
  "15–20 минут в день",
  "30–40 минут в день",
  "Около часа в день",
  "1–2 часа в день",
  "Несколько раз в неделю",
];

/** Редактирование базовых полей профиля: имя, класс, цель, время. */
function ProfileEditDialog({ profile }: { profile: StudentProfile | null }) {
  const qc = useQueryClient();
  const updateFn = useServerFn(updateMyStudentProfile);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("");
  const [goal, setGoal] = useState("");
  const [score, setScore] = useState("");
  const [time, setTime] = useState("");

  const reset = () => {
    setName(profile?.display_name ?? "");
    setGrade(profile?.grade ?? "");
    setGoal(profile?.learning_goal ?? "");
    setScore(profile?.target_score ?? "");
    setTime(profile?.available_time ?? "");
  };

  const mut = useMutation({
    mutationFn: () =>
      updateFn({
        data: {
          display_name: name.trim() || null,
          grade: grade.trim() || null,
          learning_goal: goal.trim() || null,
          target_score: score.trim() || null,
          available_time: time.trim() || null,
        },
      }),
    onSuccess: () => {
      toast.success("Профиль обновлён");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["student-profile"] });
      qc.invalidateQueries({ queryKey: ["my-student-profile"] });
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Не удалось сохранить"),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) reset();
        setOpen(v);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Редактировать
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Редактировать профиль</DialogTitle>
          <DialogDescription>
            Эти данные используются для подбора маршрута и видны вашему преподавателю.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="pf-name">Имя</Label>
            <Input
              id="pf-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Как к вам обращаться"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pf-grade">Класс</Label>
            <Input
              id="pf-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              placeholder="11"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pf-goal">Цель</Label>
            <Input
              id="pf-goal"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Подготовиться к ЕГЭ"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pf-score">Целевой балл</Label>
            <Input
              id="pf-score"
              value={score}
              onChange={(e) => setScore(e.target.value)}
              placeholder="90"
            />
          </div>
          <div className="grid gap-2">
            <Label>Время на занятия</Label>
            <Select value={time} onValueChange={setTime}>
              <SelectTrigger>
                <SelectValue placeholder="Выберите режим…" />
              </SelectTrigger>
              <SelectContent>
                {TIME_OPTIONS.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={() => mut.mutate()}
            disabled={mut.isPending || name.trim().length < 2}
          >
            {mut.isPending ? "Сохраняем…" : "Сохранить"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** MVP-связь с преподавателем: поиск по почте, привязка и отвязка. */
function TeacherLinkSection() {
  const qc = useQueryClient();
  const listFn = useServerFn(listMyTeachers);
  const findFn = useServerFn(findTeacherByEmail);
  const linkFn = useServerFn(linkMyTeacher);
  const unlinkFn = useServerFn(unlinkMyTeacher);

  const [email, setEmail] = useState("");

  const teachers = useQuery({
    queryKey: ["my-teachers"],
    queryFn: async () => {
      const res = (await listFn()) as { teachers?: unknown } | null;
      const list = Array.isArray(res?.teachers) ? res!.teachers : [];
      return list as {
        link_id: string;
        status: string;
        display_name: string | null;
        specialization: string | null;
      }[];
    },
  });

  const addMut = useMutation({
    mutationFn: async () => {
      const found = await findFn({ data: { email: email.trim() } });
      await linkFn({ data: { teacher_profile_id: found.teacher_profile_id } });
      return found;
    },
    onSuccess: (found) => {
      setEmail("");
      toast.success(`Преподаватель ${found.display_name ?? ""} добавлен`.trim());
      qc.invalidateQueries({ queryKey: ["my-teachers"] });
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Не удалось добавить преподавателя"),
  });

  const removeMut = useMutation({
    mutationFn: (link_id: string) => unlinkFn({ data: { link_id } }),
    onSuccess: () => {
      toast.success("Связь удалена");
      qc.invalidateQueries({ queryKey: ["my-teachers"] });
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Не удалось удалить связь"),
  });

  const rows = teachers.data ?? [];

  return (
    <section className="mb-16">
      <SectionEyebrow section="преподаватель" sub="совместная работа" />
      {teachers.isLoading ? (
        <p className="mt-6 text-sm text-[color:var(--pf-muted)]">Загрузка…</p>
      ) : rows.length === 0 ? (
        <p className="mt-6 text-sm text-[color:var(--pf-muted)]">
          Преподаватель пока не добавлен. Найдите его по адресу электронной почты
          и добавьте в свой профиль. После этого он сможет видеть доступные ему результаты.
        </p>
      ) : (
        <ul className="mt-6 border-t border-[color:var(--pf-line-strong)]">
          {rows.map((t) => (
            <li
              key={t.link_id}
              className="grid grid-cols-[1fr,auto,auto] items-center gap-4 py-4 border-b border-[color:var(--pf-line)]"
            >
              <div>
                <div className="text-[15px] font-medium">
                  {t.display_name?.trim() || "Преподаватель"}
                </div>
                {t.specialization && (
                  <div className="text-[12px] text-[color:var(--pf-muted)] mt-1">
                    {t.specialization}
                  </div>
                )}
              </div>
              <span className="font-mono text-[11px] uppercase tracking-widest text-[color:var(--pf-muted)]">
                {({ active: "Активна", paused: "Приостановлена", completed: "Завершена", archived: "В архиве" } as Record<string, string>)[t.status ?? ""] ?? "Статус не указан"}
              </span>
              <button
                type="button"
                className="font-mono text-[11px] uppercase tracking-widest"
                style={{ color: "var(--pf-cinnabar)" }}
                disabled={removeMut.isPending}
                onClick={() => removeMut.mutate(t.link_id)}
              >
                Удалить
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 grid grid-cols-[1fr,auto] gap-4 items-end max-w-xl">
        <div className="grid gap-2">
          <Label htmlFor="teacher-email">Почта преподавателя</Label>
          <Input
            id="teacher-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teacher@example.com"
          />
        </div>
        <Button
          variant="outline"
          disabled={!email.includes("@") || addMut.isPending}
          onClick={() => addMut.mutate()}
        >
          {addMut.isPending ? "Ищем…" : "Добавить"}
        </Button>
      </div>
    </section>
  );
}
