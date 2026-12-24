import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getPublishedContentCatalog, getTopicCatalogEditor, linkMaterialToApprovedTopic } from "@/lib/content-catalog.functions";
import { Button } from "@/components/ui/button";
import { ContentRevisionEditor, EditorialTaskSearch } from "./content-revision-editor";
import { Input } from "@/components/ui/input";
import { requirePublishedCatalog, requireTopicCatalog } from "@/lib/query/published-catalog-contract";

export function PublishedMaterialsCatalog({ isAdmin = false }: { isAdmin?: boolean }) {
  const list = useServerFn(getPublishedContentCatalog);
  const topicList = useServerFn(getTopicCatalogEditor);
  const linkTopic = useServerFn(linkMaterialToApprovedTopic);
  const queryClient = useQueryClient();
  const [includeDrafts, setIncludeDrafts] = useState(false);
  const [selectedRevision, setSelectedRevision] = useState("");
  const [source, setSource] = useState("");
  const [chosenTopics, setChosenTopics] = useState<Record<string, string>>({});
  const [linkError, setLinkError] = useState("");
  const [subject, setSubject] = useState("");
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const catalog = useQuery({
    queryKey: ["catalog-subjects", "validated-v2"],
    queryFn: async () => {
      const response = await topicList();
      return requireTopicCatalog<typeof response>(response);
    },
  });
  const q = useQuery({
    queryKey: ["published-catalog", "validated-v2", subject, submittedSearch, source, includeDrafts && isAdmin, offset],
    queryFn: async () => {
      const response = await list({ data: { subject_id: subject || null, search: submittedSearch, source, include_drafts: isAdmin && includeDrafts, offset } });
      return requirePublishedCatalog<typeof response>(response);
    },
  });
  const materials = Array.isArray(q.data?.materials) ? q.data.materials : [];
  const subjects = Array.isArray(catalog.data?.subjects) ? catalog.data.subjects : [];
  const topics = Array.isArray(catalog.data?.topics) ? catalog.data.topics : [];
  const count = typeof q.data?.count === "number" ? q.data.count : null;
  const resultIsInvalid = q.isSuccess && (!Array.isArray(q.data?.materials) || count === null);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">{isAdmin && includeDrafts ? "Библиотека материалов: включая закрытые черновики" : "Опубликованные учебные материалы"}</h2>
        <p className="text-sm text-muted-foreground">
          Здесь вместе отображаются материалы из Pathy Extractor и редакционного импорта.
          Загрузка источника создаёт материалы в библиотеке, но не создаёт автоматически новые темы,
          задания ЕГЭ, ответы или уроки. Для привязки книги к темам откройте её обработку.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Фильтр по предмету" value={subject} onChange={(e) => { setSubject(e.target.value); setOffset(0); }}
          className="h-9 rounded-md border bg-background px-3 text-sm">
          <option value="">Все предметы</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {isAdmin && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeDrafts} onChange={e => { setIncludeDrafts(e.target.checked); setOffset(0); }} />Показать закрытые черновики</label>}
        {isAdmin && <Input className="max-w-xs" placeholder="Источник (Розенталь, Дощинский…)" value={source} onChange={e => { setSource(e.target.value); setOffset(0); }} />}
        <Input className="max-w-sm" placeholder="Поиск по названию" value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { setSubmittedSearch(search.trim()); setOffset(0); } }} />
        <Button variant="outline" onClick={() => { setSubmittedSearch(search.trim()); setOffset(0); }}>Найти</Button>
      </div>
      {catalog.isError && <p role="alert" className="text-sm text-destructive">Не удалось загрузить список предметов. Фильтр по предмету временно недоступен.</p>}
      {(q.isError || resultIsInvalid) && <p role="alert" className="text-sm text-destructive">Не удалось загрузить материалы. Повторите попытку позже или обновите страницу.</p>}
      {q.isPending && <p role="status" className="text-sm text-muted-foreground">Загружаем материалы…</p>}
      {linkError && <p role="alert" className="text-sm text-destructive">{linkError}</p>}
      {!q.isPending && !q.isError && !resultIsInvalid && (
        <p className="text-sm text-muted-foreground">Найдено: {count} · на странице: {materials.length}</p>
      )}
      <div className="divide-y rounded-md border">
        {!q.isError && !resultIsInvalid && materials.map((m) => (
          <div key={m.id} className="space-y-1 px-3 py-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Link to="/material/$materialId" params={{ materialId: m.id }} className="font-medium underline-offset-2 hover:underline">
                {m.title}
              </Link>
              <span className="text-xs text-muted-foreground">{m.origin}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {m.subject_name ?? "—"} · {m.topic_title ?? "Без темы"} · {m.material_type} · {m.status}{!m.is_public ? " · закрыт" : ""}
              {m.source_name ? " · " + m.source_name : ""}
            </p>
            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2 py-1">
                <span className="text-xs text-muted-foreground">{m.quality ?? "Качество не подтверждено"} · {m.license_type ?? "Права не уточнены"}</span>
                <select aria-label={"Утверждённая тема для " + m.title} className="h-8 max-w-xs rounded border bg-background px-2 text-xs"
                  value={chosenTopics[m.id] ?? ""} onChange={e => setChosenTopics(v => ({ ...v, [m.id]: e.target.value }))}>
                  <option value="">Выбрать утверждённую тему</option>
                  {topics.filter(t => t.subject_id === m.subject_id && t.is_public && t.review_status === "approved")
                    .map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>
                <Button variant="outline" size="sm" disabled={!chosenTopics[m.id]} onClick={async () => {
                  setLinkError("");
                  try {
                    await linkTopic({ data: { material_id: m.id, topic_id: chosenTopics[m.id] } });
                    await queryClient.invalidateQueries({ queryKey: ["published-catalog"] });
                  } catch (e) { setLinkError(String(e)); }
                }}>Связать с темой</Button>
                {m.status !== "published" || !m.is_public ? <span className="text-xs text-muted-foreground">Черновик не появится в уроке до отдельной проверки и публикации</span> : null}
              </div>
            )}
            {isAdmin && <Button variant="outline" size="sm" onClick={() => setSelectedRevision(v => v === m.id ? "" : m.id)}>Редакция материала</Button>}
            {isAdmin && selectedRevision === m.id && <ContentRevisionEditor key={m.id} kind="material" id={m.id} />}
            {isAdmin && m.origin === "Python Extractor" && !m.topic_id && (
              <p className="text-xs text-muted-foreground">
                Нужна тематическая привязка. <Link to="/admin/content/upload" className="underline">Открыть загрузки источников</Link>
              </p>
            )}
          </div>
        ))}
        {q.isSuccess && !resultIsInvalid && materials.length === 0 && (
          <p className="p-4 text-sm text-muted-foreground">По выбранным фильтрам материалов нет.</p>
        )}
      </div>
      {isAdmin && <EditorialTaskSearch topics={topics} />}
      {count !== null && !q.isError && !resultIsInvalid && count > 0 && (
        <div className="flex items-center gap-2">
          <Button variant="outline" disabled={offset === 0 || q.isFetching} onClick={() => setOffset(Math.max(0, offset - 50))}>Назад</Button>
          <span className="text-xs text-muted-foreground">{offset + 1}–{Math.min(offset + 50, count)}</span>
          <Button variant="outline" disabled={offset + 50 >= count || q.isFetching} onClick={() => setOffset(offset + 50)}>Далее</Button>
        </div>
      )}
    </div>
  );
}
