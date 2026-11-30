import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LogOut } from "lucide-react";

import { amIAdmin } from "@/lib/admin-materials.functions";
import { isDevOpenAccess, getAccessMode } from "@/lib/admin-access";
import { useAuth, signOut } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminLayout,
});

const NAV = [
  { label: "Редактор контента", to: "/admin/content" },
  { label: "CSV / PCS", to: "/admin/import" },
  { label: "Новый материал", to: "/admin/new" },
  { label: "Все материалы", to: "/admin/content/materials" },
  { label: "Сообщество", to: "/admin/community" },
  { label: "Справочник источников", to: "/admin/sources" },
  { label: "Диагностика", to: "/admin/routes" },
  { label: "Dev nav", to: "/dev/navigation" },
] as const;

function AdminLayout() {
  const check = useServerFn(amIAdmin);
  const { user, loading: authLoading } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ["am-i-admin"],
    retry: false,
    enabled: Boolean(user),
    queryFn: async () => {
      try {
        return await check();
      } catch {
        // 401/403 (нет сессии или нет прав) — не роняем страницу
        return { isAdmin: false } as { isAdmin: boolean };
      }
    },
  });

  const devOpen = isDevOpenAccess();
  const mode = getAccessMode();

  if (authLoading || (Boolean(user) && isLoading))

    return (
      <div className="pf-reader-wide py-16 text-sm" style={{ color: "var(--pf-muted)" }}>
        Загрузка…
      </div>
    );

  const isAdmin = Boolean(data?.isAdmin);
  if (!devOpen && !isAdmin) {
    return (
      <div className="pf-reader py-24 text-center space-y-6 pf-rise">
        <p className="pf-eyebrow">403</p>
        <h1 className="pf-h1">Доступ запрещён</h1>
        <p className="pf-lead mx-auto">
          Раздел доступен только пользователям с ролью <code>admin</code>.
        </p>
        <Link to="/" className="pf-btn pf-btn--ghost inline-flex">
          На главную
        </Link>
      </div>
    );
  }

  return (
    <main className="pf-reader-wide pf-rise pathy-admin-workspace" data-pathy-role="admin" style={{ paddingBlock: "40px 80px" }}>
      <div className="pf-section-eyebrow">
        <span className="pf-section-eyebrow__label">
          <b>Админ-панель</b> / Pathy
        </span>
        <span className="pf-section-eyebrow__label">
          {mode === "dev-open" ? "preview · открытый доступ" : "рабочий режим · admin"}
        </span>
      </div>

      <header className="mb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="pf-eyebrow mb-3">содержимое платформы</p>
          <h1 className="pf-h1">Редакция</h1>
        </div>
        {user ? (
          <button
            onClick={async () => {
              try { window.localStorage.removeItem("educaite-demo-role"); } catch { /* noop */ }
              await signOut();
              window.location.href = "/auth";
            }}
            className="pf-btn pf-btn--ghost"
          >
            <LogOut className="h-4 w-4" /> Выйти
          </button>
        ) : (
          <Link className="pf-btn pf-btn--ghost" to="/auth">
            Войти как администратор
          </Link>
        )}
      </header>

      {/* Навигация редакции; инструменты разработчика только в preview. */}
      <nav
        className="pathy-admin-navigation flex flex-wrap gap-x-6 gap-y-2 mb-6 pb-3"
        aria-label="Навигация администратора"
        style={{ borderBottom: "1px solid var(--pf-line-strong)" }}
      >
        {NAV.filter((n) => n.to !== "/dev/navigation" || devOpen).map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="text-[13px] font-medium hover:text-[color:var(--pf-ink)]"
            style={{ color: "var(--pf-muted)" }}
            activeProps={{ style: { color: "var(--pf-ink)" } }}
          >
            {n.label}
          </Link>
        ))}
      </nav>

      {/* Режим доступа — узкая полоса, не карточка */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 mb-10 font-mono text-[11px] uppercase tracking-widest"
        style={{
          borderLeft: `2px solid ${
            mode === "dev-open" ? "var(--pf-mustard)" : "var(--pf-forest)"
          }`,
          background: "color-mix(in oklab, var(--pf-line) 30%, var(--pf-paper))",
          color: "var(--pf-muted)",
        }}
      >
        <span>
          режим: {mode === "dev-open" ? "dev / preview" : "production"}
        </span>
        <span>
          user: {user?.email ?? "—"} · role: {isAdmin ? "admin" : "guest"}
        </span>
      </div>

      <Outlet />
    </main>
  );
}
