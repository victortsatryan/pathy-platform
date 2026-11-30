import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { signOut, useAuth } from "@/hooks/use-auth";
import { PathyLogo } from "@/components/oge/logo";
import { itemQuery } from "@/lib/query/defaults";
import { studentRepo } from "@/lib/repositories/student.repository";

export type NavItem = {
  label: string;
  to: string;
  icon?: ReactNode;
};

export function RoleShell({
  items,
  accent,
}: {
  title: string;
  items: NavItem[];
  accent?: string;
}) {
  const rawPath = useRouterState({ select: (s) => s.location.pathname });
  // A lesson is a step of the learning route, so highlight «Мой маршрут» there.
  const pathname = rawPath.startsWith("/student/lesson/") ? "/student/path" : rawPath;
  const isTeacher = accent === "Преподаватель";
  const { user } = useAuth();
  const studentProfile = useQuery({
    ...itemQuery(["student-profile"], () => studentRepo.profile()),
    enabled: !isTeacher,
  });

  const p = studentProfile.data;
  const name = isTeacher
    ? "Преподаватель"
    : p?.display_name?.trim() || user?.email || "Профиль";
  const subtitle = isTeacher
    ? "кабинет"
    : p?.grade
      ? `${p.grade} класс`
      : "класс не указан";
  const initials = isTeacher
    ? "ПР"
    : (name.replace(/[^\p{L}]/gu, "").slice(0, 2) || "УЧ").toUpperCase();


  return (
    <div className="pf-shell" data-pathy-role={isTeacher ? "teacher" : "student"}>
      <a href="#pathy-role-main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-3 focus:rounded-lg focus:bg-card focus:px-4 focus:py-3 focus:text-foreground focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-ring">Перейти к содержимому</a>
      <aside className="pf-rail">
        <Link
          to={isTeacher ? "/teacher" : "/student"}
          className="pf-rail__logo"
          style={{ textDecoration: "none" }}
        >
          <PathyLogo size="sm" />
        </Link>

        <div className="flex flex-col gap-1 flex-1">
          <div className="pf-rail__section">
            {isTeacher ? "Кабинет / преподаватель" : "Маршрут / ученик"}
          </div>
          <nav className="pf-rail__nav" aria-label="Основная навигация">
            {items.map((it) => {
              const matches = (to: string) =>
                pathname === to || (to !== "/" && pathname.startsWith(to + "/"));
              // Only the most specific matching item is active (so "/student" isn't lit on "/student/path").
              const best = items
                .filter((x) => matches(x.to))
                .sort((a, b) => b.to.length - a.to.length)[0];
              const active = best?.to === it.to;
              return (
                <Link
                  key={it.to}
                  to={it.to}
                  className={cn("pf-rail__item", active && "is-active")}
                  aria-current={active ? "page" : undefined}
                >
                  <span>{it.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-3">
          <Link to={isTeacher ? "/teacher/profile" : "/student/profile"} className="pf-rail__user">
            <span className="pf-rail__user-avatar">{initials}</span>
            <span className="pf-rail__user-meta">
              <b className="truncate max-w-[140px]">{name}</b>
              <span>{subtitle}</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={async () => {
              try {
                window.localStorage.removeItem("educaite-demo-role");
              } catch {
                /* noop */
              }
              await signOut();
              window.location.href = "/auth";
            }}
            className="pf-rail__section text-left hover:text-[color:var(--pf-ink)] transition-colors"
            style={{ padding: "8px 10px 0", cursor: "pointer" }}
          >
            → выйти
          </button>
        </div>
      </aside>

      <main id="pathy-role-main" tabIndex={-1} className="pf-main">
        <Outlet />
      </main>
    </div>
  );
}
