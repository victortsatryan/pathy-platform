import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { pcsGetLearningObjective, pcsEditorialTransition } from "@/lib/pcs/pcs.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/admin/content/objectives/$loId")({
  component: LoCard,
});

function LoCard() {
  const { loId } = Route.useParams();
  const fn = useServerFn(pcsGetLearningObjective);
  const [note, setNote] = useState("");
  const editorial = useServerFn(pcsEditorialTransition);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["pcs-lo", loId],
    queryFn: () => fn({ data: { id: loId } }),
  });

  const change = useMutation({
    mutationFn: (next: "draft" | "review" | "approved" | "published" | "deprecated") => {
      if (!data?.knowledge) throw new Error("PCS не найден");
      return editorial({ data: { id: loId, expected: data.knowledge, next, note } });
    },
    onSuccess: async () => { setNote(""); await refetch(); },
  });

  if (isLoading) return <div className="text-sm text-muted-foreground">Загрузка…</div>;
  if (!data) return <div className="text-sm">Не найдено</div>;
  const { lo, knowledge, examples, patterns, sources, diagnostic } = data;

  if (knowledge) return (
    <Card>
      <CardHeader><CardTitle>{knowledge.knowledge.question}</CardTitle>
        <p className="text-sm text-muted-foreground">{knowledge.metadata.id} · PCS 2.0 · {knowledge.metadata.status} · v{knowledge.metadata.version}</p>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        {([["Объяснение", knowledge.knowledge.intuition], ["Правило", knowledge.knowledge.rule], ["Почему", knowledge.knowledge.why], ["Самопроверка", knowledge.knowledge.self_check]] as const).map(([label, value]) => (
          <section key={label}><h3 className="font-medium">{label}</h3><p className="whitespace-pre-wrap">{value}</p></section>
        ))}
        {([["Правильные примеры", knowledge.examples.correct], ["Ошибочные примеры", knowledge.examples.incorrect], ["Контрпримеры", knowledge.examples.counter_examples]] as const).map(([label, items]) => (
          <section key={label}><h3 className="font-medium">{label}</h3>
            {items.map(e => <div key={e.id} className="mt-2 border rounded p-2"><b>{e.statement}</b><p>{e.explanation}</p></div>)}
          </section>
        ))}
        <section><h3 className="font-medium">Типичные ошибки</h3>
          {knowledge.typical_mistakes.mistakes.map(m => <div key={m.id} className="mt-2"><b>{m.description}</b><p>{m.reason}</p><p>{m.how_to_avoid}</p></div>)}
        </section>
        <section><h3 className="font-medium">Связи</h3>
          <p>Предпосылки: {knowledge.relations.prerequisites.join(", ") || "—"}</p>
          <p>Связанные: {knowledge.relations.related.join(", ") || "—"}</p>
          <p>Следующие: {knowledge.relations.next.join(", ") || "—"}</p>
        </section>
        <section className="space-y-3 border-t pt-4">
          <h3 className="font-medium">Редакционная проверка</h3>
          {knowledge.metadata.status === "review" && <>
            <label htmlFor="pcs-rights">Подтвердите проверку текста, примеров и основание использования</label>
            <textarea id="pcs-rights" className="w-full rounded border p-2" value={note} onChange={e => setNote(e.target.value)} maxLength={4000} placeholder="Авторский материал или конкретное разрешение; результат проверки" />
          </>}
          {knowledge.metadata.status === "approved" && <p>Публикация возможна только после разрешения всех связей PCS.</p>}
          <div className="flex flex-wrap gap-2">
            {knowledge.metadata.status === "draft" && <button className="rounded border px-3 py-2" disabled={change.isPending} onClick={() => change.mutate("review")}>На проверку</button>}
            {knowledge.metadata.status === "review" && <>
              <button className="rounded border px-3 py-2" disabled={change.isPending} onClick={() => change.mutate("draft")}>Вернуть в черновик</button>
              <button className="rounded border px-3 py-2" disabled={change.isPending || !note.trim()} onClick={() => change.mutate("approved")}>Утвердить</button>
            </>}
            {knowledge.metadata.status === "approved" && <button className="rounded border px-3 py-2" disabled={change.isPending} onClick={() => change.mutate("published")}>Опубликовать</button>}
            {knowledge.metadata.status === "published" && <button className="rounded border px-3 py-2" disabled={change.isPending} onClick={() => change.mutate("deprecated")}>Снять с публикации</button>}
          </div>
          {change.isError && <p role="alert" className="text-destructive">{change.error.message}</p>}
          {Array.isArray(lo.pcs_editorial) && lo.pcs_editorial.length > 0 && <details>
            <summary>История редакционных решений</summary>
            {lo.pcs_editorial.map((event: any, i: number) => <p key={i}>{event.from} → {event.to} · {event.at}{event.note ? " · " + event.note : ""}</p>)}
          </details>}
        </section>
        <section><h3 className="font-medium">Источники</h3>
          {knowledge.references.map((r, i) => <p key={i}>{r.title}{r.year ? " · " + r.year : ""}{r.url ? " · " + r.url : ""}</p>)}
        </section>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <CardTitle>{lo.title}</CardTitle>
            <Badge variant="outline">{lo.status}</Badge>
            <Badge variant="secondary">v{lo.version}</Badge>
          </div>
          {lo.pcs_key && <p className="text-xs text-muted-foreground">{lo.pcs_key} · PCS {lo.pcs_version}</p>}
        </CardHeader>
        <CardContent className="space-y-4">
          {lo.description && <p className="text-sm">{lo.description}</p>}
          {lo.theory && (
            <section>
              <h3 className="font-medium mb-1">Теория</h3>
              <pre className="whitespace-pre-wrap text-sm bg-muted rounded p-3">{lo.theory}</pre>
            </section>
          )}
          {lo.algorithm && (
            <section>
              <h3 className="font-medium mb-1">Алгоритм</h3>
              <pre className="whitespace-pre-wrap text-sm bg-muted rounded p-3">{lo.algorithm}</pre>
            </section>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Примеры ({examples.length})</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {examples.length === 0 && <p className="text-sm text-muted-foreground">Нет примеров</p>}
          {examples.map((e: any) => (
            <div key={e.id} className="border rounded p-3 text-sm">
              {e.title && <div className="font-medium mb-1">{e.title}</div>}
              <div><b>Условие:</b> {e.statement}</div>
              {e.solution && <div className="mt-1"><b>Решение:</b> {e.solution}</div>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Task Patterns ({patterns.length})</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {patterns.length === 0 && <p className="text-sm text-muted-foreground">Нет шаблонов</p>}
          {patterns.map((p: any) => (
            <div key={p.id} className="border rounded p-3 text-sm space-y-1">
              {p.pattern_key && <div className="text-xs text-muted-foreground">{p.pattern_key}</div>}
              <div><b>Шаблон:</b> {p.statement_template}</div>
              <div className="text-xs">Сложность: {p.difficulty}</div>
              {p.answer_schema && (
                <details><summary className="text-xs cursor-pointer">answer_schema</summary>
                  <pre className="text-xs bg-muted p-2 rounded">{JSON.stringify(p.answer_schema, null, 2)}</pre>
                </details>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Источники ({sources.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {sources.length === 0 && <p className="text-sm text-muted-foreground">Нет источников</p>}
          {sources.map((s: any) => (
            <div key={s.id} className="text-sm">
              • <b>{s.name}</b>{s.url && (<> — <a href={s.url} target="_blank" rel="noreferrer" className="text-primary underline">{s.url}</a></>)}
              {s.citation && <div className="text-xs text-muted-foreground pl-3">{s.citation}</div>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Диагностика</CardTitle></CardHeader>
        <CardContent className="text-sm">
          {diagnostic ? (
            <div className="space-y-1">
              <div>Минимум заданий: <b>{diagnostic.min_tasks}</b></div>
              <div>Порог освоения: <b>{diagnostic.mastery_threshold}%</b></div>
              {diagnostic.difficulty_curve && (
                <pre className="text-xs bg-muted p-2 rounded">{JSON.stringify(diagnostic.difficulty_curve, null, 2)}</pre>
              )}
            </div>
          ) : <p className="text-muted-foreground">Не настроена</p>}
        </CardContent>
      </Card>
    </div>
  );
}
