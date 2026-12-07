import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { pcsDashboardCounts } from "@/lib/pcs/pcs.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/admin/content/")({
  component: Dashboard,
});

const LABELS: Record<string, string> = {
  subject_programs: "Программ",
  subjects: "Предметов",
  sections: "Разделов",
  topics: "Тем",
  learning_objectives: "Learning Objectives",
  materials: "Материалов",
  task_patterns: "Task Patterns",
  content_imports: "Импортов",
};

function Dashboard() {
  const fn = useServerFn(pcsDashboardCounts);
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["pcs-counts"], queryFn: () => fn() });

  if (isPending) return <div role="status" className="text-sm text-muted-foreground">Загружаем сведения о контенте…</div>;
  if (isError || !data || !data.counts || typeof data.counts !== "object" || Array.isArray(data.counts)) {
    return (
      <div role="alert" className="pathy-admin-data-error">
        Не удалось загрузить статистику редакции.
        <button type="button" onClick={() => refetch()} className="underline underline-offset-4">Повторить</button>
      </div>
    );
  }
  const counts = data.counts;

  return (
    <div className="space-y-6">
      <div className="text-sm text-muted-foreground space-y-1">
        <p><b>Загрузка источника</b> — Загрузка и разбор PDF/DOCX. Материалы, требующие проверки, попадают на редакционное рассмотрение.</p>
        <p><b>Материалы Pathy</b> — все опубликованные материалы, включая извлечённые из книг.</p>
        <p><b>Управление темами</b> — создание учебных тем независимо от ЕГЭ и ОГЭ.</p>
        <p><b>Дерево программ</b> — иерархия разделов, тем и учебных целей; <b>CSV / PCS импорт</b> — отдельная загрузка структурированных данных.</p>
        <p><b>Результаты обучения (Learning Objectives)</b> — что ученик должен освоить, а не сами упражнения.</p>
        <p><b>Журнал CSV / PCS</b> — история структурированных импортов, отдельно от загрузок учебников.</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Object.entries(LABELS).map(([k, label]) => (
          <Card key={k}>
            <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{label}</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-semibold">{typeof counts[k] === "number" ? counts[k] : "—"}</div></CardContent>
          </Card>
        ))}
      </div>
      {data?.lastImport && (
        <Card>
          <CardHeader><CardTitle>Последний импорт</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-1">
            <div><b>Файл:</b> {data.lastImport.filename ?? "—"}</div>
            <div><b>Дата:</b> {new Date(data.lastImport.imported_at).toLocaleString("ru-RU")}</div>
            <div><b>Статус:</b> {data.lastImport.status}</div>
            <div><b>Создано / обновлено / ошибок:</b> {data.lastImport.rows_created} / {data.lastImport.rows_updated} / {data.lastImport.rows_failed}</div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
