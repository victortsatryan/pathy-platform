import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { communityRepo } from "@/lib/repositories/community.repository";

export const Route = createFileRoute("/_authenticated/admin/community/")({
  component: AdminCommunityQueue,
});

const STATUS_TABS = [
  { value: "all", label: "Все" },
  { value: "submitted", label: "На проверке" },
  { value: "in_review", label: "В работе" },
  { value: "approved", label: "Одобрены" },
  { value: "published", label: "Опубликованы" },
  { value: "rejected", label: "Отклонены" },
];

const STATUS_LABEL: Record<string, string> = {
  draft: "Черновик",
  submitted: "На проверке",
  in_review: "В работе",
  approved: "Одобрен",
  published: "Опубликован",
  rejected: "Отклонён",
};

function AdminCommunityQueue() {
  const [status, setStatus] = useState<string>("submitted");
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["admin-candidates", status],
    queryFn: () => communityRepo.adminQueue(status as Parameters<typeof communityRepo.adminQueue>[0]),
  });

  const rows = Array.isArray(data?.candidates) ? data.candidates : [];
  const counts = data?.counts && typeof data.counts === "object" ? data.counts : {};

  return (
    <section className="pathy-admin-community">
      <div className="mb-6">
        <p className="pf-eyebrow mb-2">Редакция / сообщество</p>
        <h2 className="text-2xl font-medium">Материалы пользователей</h2>
        <p className="text-sm mt-1" style={{ color: "var(--pf-muted)" }}>
          Проверьте предложенный материал. Если он подходит, свяжите его с утверждённой учебной структурой.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 mb-6 pb-3" role="group" aria-label="Статус материалов" style={{ borderBottom: "1px solid var(--pf-line-strong)" }}>
        {STATUS_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-pressed={status === t.value}
            onClick={() => setStatus(t.value)}
            className="pathy-admin-community__filter text-[13px] font-medium"
            style={{
              color: status === t.value ? "var(--pf-ink)" : "var(--pf-muted)",
            }}
          >
            {t.label} {counts[t.value] != null ? `· ${counts[t.value]}` : ""}
          </button>
        ))}
      </div>

      {isError || (data && !Array.isArray(data.candidates)) ? (
        <div role="alert" className="pathy-admin-data-error">
          Не удалось загрузить очередь модерации.
          <button type="button" className="underline underline-offset-4" onClick={() => refetch()}>Повторить</button>
        </div>
      ) : isPending ? (
        <p role="status" className="text-sm" style={{ color: "var(--pf-muted)" }}>Загружаем материалы…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--pf-muted)" }}>Материалов нет.</p>
      ) : (
        <ul className="grid gap-0" style={{ borderTop: "1px solid var(--pf-line-strong)" }}>
          {rows.map((r) => (
            <li key={r.id} style={{ borderBottom: "1px solid var(--pf-line-strong)" }}>
              <Link
                to="/admin/community/$id"
                params={{ id: r.id }}
                className="pathy-admin-community__row grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_155px_145px_120px] gap-2 lg:gap-4 items-baseline py-4 px-2 rounded-md hover:bg-[color:var(--pathy-accent-cool-soft)]"
              >
                <div>
                  <div className="text-[16px] font-medium">{r.title}</div>
                  <div className="text-xs mt-1" style={{ color: "var(--pf-muted)" }}>
                    {r.author?.display_name ?? "—"}
                    {r.subjects?.name ? ` · ${r.subjects.name}` : ""}
                    {r.topics?.title ? ` · ${r.topics.title}` : ""}
                  </div>
                </div>
                <div className="text-xs" style={{ color: "var(--pf-muted)" }}>
                  {r.content_kind} · {r.material_type ?? "—"}
                </div>
                <div className="text-xs" style={{ color: "var(--pf-muted)" }}>
                  {r.submitted_at ? new Date(r.submitted_at).toLocaleDateString("ru") : r.created_at ? new Date(r.created_at).toLocaleDateString("ru") : "—"}
                </div>
                <div className="text-xs font-mono uppercase tracking-wider">
                  {STATUS_LABEL[r.status] ?? r.status}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
