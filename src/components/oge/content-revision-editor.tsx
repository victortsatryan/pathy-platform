import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { findEditorialTasks, getEditorialRevision, transitionEditorialRevision } from "@/lib/content-catalog.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type State = "draft" | "review" | "approved" | "published" | "deprecated" | "archived";
const labels: Record<State, string> = {
  draft: "Черновик", review: "На проверке", approved: "Утверждён",
  published: "Опубликован", deprecated: "Снят с публикации", archived: "Архив",
};
const nextStates: Partial<Record<State, { next: State; label: string }[]>> = {
  draft: [{ next: "review", label: "Передать на проверку" }],
  review: [{ next: "approved", label: "Утвердить" }, { next: "draft", label: "Вернуть в черновик" }],
  approved: [{ next: "published", label: "Опубликовать" }],
  published: [{ next: "deprecated", label: "Снять с публикации" }],
  deprecated: [{ next: "archived", label: "Архивировать" }],
};
const renderValue = (v: unknown) => typeof v === "string" ? v : JSON.stringify(v, null, 2) ?? "—";

export function ContentRevisionEditor({ kind, id }: { kind: "material" | "task"; id: string }) {
  const read = useServerFn(getEditorialRevision);
  const transition = useServerFn(transitionEditorialRevision);
  const client = useQueryClient();
  const [rights, setRights] = useState("");
  const [keyReviewed, setKeyReviewed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const q = useQuery({
    queryKey: ["admin-content-revision", kind, id],
    queryFn: () => read({ data: { kind, id } }),
    gcTime: 0, retry: false, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const row = q.data;
  const refresh = async () => {
    setRights(""); setKeyReviewed(false); setError("");
    await q.refetch();
  };
  const move = async (next: State) => {
    if (!row || pending || q.isFetching || q.isError) return;
    setPending(true); setError("");
    try {
      await transition({ data: {
        kind, id, expected: row.state, fingerprint: row.fingerprint, next,
        rights: ["approved", "deprecated"].includes(next) ? rights.trim() : "",
        keyReviewed: kind === "task" && next === "approved" && keyReviewed,
      } });
      setRights(""); setKeyReviewed(false);
      await Promise.all([
        q.refetch(),
        client.invalidateQueries({ queryKey: ["published-catalog"] }),
        client.invalidateQueries({ queryKey: ["admin-editorial-tasks"] }),
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setPending(false); }
  };
  if (q.isPending) return <p role="status">Загружаем редакцию…</p>;
  if (q.isError || !row) return <div role="alert">Не удалось загрузить редакцию. <Button size="sm" variant="outline" onClick={refresh}>Повторить</Button></div>;
  const approval = row.state === "review";
  const withdrawal = row.state === "published";
  return <div className="space-y-3 rounded-md border p-3 text-sm">
    <div className="flex flex-wrap items-center gap-2">
      <strong>{row.title || row.taskKey}</strong>
      <span>{labels[row.state]} · v{row.version ?? "—"}</span>
      <Button size="sm" variant="outline" disabled={pending || q.isFetching} onClick={refresh}>Обновить редакцию</Button>
    </div>
    {row.taskKey && <p className="text-xs text-muted-foreground">{row.taskKey}</p>}
    <div className="whitespace-pre-wrap break-words max-h-96 overflow-auto">{row.text || "Текст не указан"}</div>
    {kind === "task" && <div className="space-y-1 border-t pt-2">
      <p>Тип ответа: {row.answerType ?? "—"}</p>
      {row.options != null && <p className="whitespace-pre-wrap">Варианты: {renderValue(row.options)}</p>}
      <p className="whitespace-pre-wrap">Ключ ответа: {renderValue(row.answer)}</p>
      {row.explanation && <p className="whitespace-pre-wrap">Объяснение: {row.explanation}</p>}
    </div>}
    <div className="text-xs text-muted-foreground space-y-1">
      <p>Источник: {row.source ?? "Не указан"} {row.sourceUrl ?? ""}</p>
      {row.license && <p>Лицензия: {row.license}</p>}
      {row.licenseNote && <p>{row.licenseNote}</p>}
    </div>
    {(approval || withdrawal) && <label className="block space-y-1">
      <span>{approval ? "Основание права на публикацию" : "Причина снятия с публикации"}</span>
      <textarea className="w-full rounded-md border bg-background p-2" rows={3} maxLength={3800}
        value={rights} disabled={pending} onChange={e => setRights(e.target.value)} />
    </label>}
    {approval && kind === "task" && <label className="flex items-center gap-2">
      <input type="checkbox" checked={keyReviewed} disabled={pending} onChange={e => setKeyReviewed(e.target.checked)} />
      Я проверил ключ ответа и объяснение
    </label>}
    {error && <p role="alert" className="text-destructive">{error}. Обновите редакцию перед повторной проверкой.</p>}
    <div className="flex flex-wrap gap-2">
      {(nextStates[row.state] ?? []).map(action => <Button key={action.next} size="sm" variant="outline"
        disabled={pending || q.isFetching || !!error ||
          (["approved", "deprecated"].includes(action.next) && !rights.trim()) ||
          (kind === "task" && action.next === "approved" && !keyReviewed)}
        onClick={() => move(action.next)}>{action.label}</Button>)}
    </div>
    <details>
      <summary>История редакции ({row.events.length})</summary>
      <ul className="space-y-2 pt-2">{row.events.map((event, i) => <li key={i} className="text-xs">
        {event.from} → {event.to} · {event.at}{event.actor ? " · " + event.actor : ""}
        {event.note && <p className="whitespace-pre-wrap">{event.note}</p>}
      </li>)}</ul>
    </details>
  </div>;
}

export function EditorialTaskSearch({ topics }: { topics: { id: string; title: string }[] }) {
  const search = useServerFn(findEditorialTasks);
  const [key, setKey] = useState("");
  const [topic, setTopic] = useState("");
  const [objective, setObjective] = useState("");
  const [filter, setFilter] = useState<{ key: string; topic_id: string | null; objective_id: string | null } | null>(null);
  const [selected, setSelected] = useState("");
  const q = useQuery({
    queryKey: ["admin-editorial-tasks", filter],
    queryFn: () => search({ data: filter! }),
    enabled: filter !== null, retry: false, gcTime: 0,
  });
  return <div className="space-y-2 rounded-md border p-3">
    <h3 className="font-medium">Редакция заданий</h3>
    <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); setSelected(""); setFilter({ key: key.trim(), topic_id: topic || null, objective_id: objective.trim() || null }); }}>
      <Input className="max-w-xs" placeholder="Ключ задания или его начало" aria-label="Ключ задания" value={key} onChange={e => setKey(e.target.value)} />
      <select aria-label="Тема задания" className="h-9 max-w-xs rounded-md border bg-background px-2 text-sm" value={topic} onChange={e => setTopic(e.target.value)}>
        <option value="">Все темы</option>{topics.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
      </select>
      <Input className="max-w-xs" placeholder="ID учебной цели (необязательно)" aria-label="ID учебной цели" value={objective} onChange={e => setObjective(e.target.value)} />
      <Button variant="outline" type="submit" disabled={!key.trim() && !topic && !objective.trim()}>Найти задания</Button>
    </form>
    {filter && q.isPending && <p role="status">Загружаем задания…</p>}
    {q.isError && <p role="alert" className="text-destructive">{q.error instanceof Error ? q.error.message : "Не удалось загрузить задания"}</p>}
    {q.data && <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Найдено: {q.data.tasks.length}{q.data.tasks.length === 50 ? " (уточните фильтр)" : ""}</p>
      {q.data.tasks.map(t => <div key={t.id} className="space-y-2">
        <Button variant="outline" size="sm" className="h-auto whitespace-normal text-left" onClick={() => setSelected(v => v === t.id ? "" : t.id)}>
          {t.key} · {t.title ?? "Без названия"} · {labels[t.state]}
        </Button>
        {selected === t.id && <ContentRevisionEditor key={t.id} kind="task" id={t.id} />}
      </div>)}
    </div>}
  </div>;
}
