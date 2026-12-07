import { type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { Button } from "@/components/ui/button";
import { isDevOpenAccess } from "@/lib/admin-access";
import { getMyAccessOptional, type UserRole } from "@/lib/role.functions";

type Props = {
  required: UserRole;
  /** Extra roles allowed for this specific screen (e.g. teacher viewing a student's lesson). */
  alsoAllow?: UserRole[];
  children: ReactNode;
};

// Enforces role-based access in production. In dev/preview it is intentionally
// open so contributors can test any role without an admin grant.
export function RoleGate({ required, alsoAllow, children }: Props) {
  const devOpen = isDevOpenAccess();
  const fetchAccess = useServerFn(getMyAccessOptional);
  const q = useQuery({
    queryKey: ["my-access"],
    // Even in dev-open we still fetch so headers/user info can be surfaced,
    // but we don't block on failures: 401 becomes null, never a thrown Response.
    queryFn: async () => {
      try {
        return await fetchAccess();
      } catch {
        return null;
      }
    },
    retry: 0,
    staleTime: 30_000,
  });

  if (devOpen) return <>{children}</>;

  if (q.isLoading) {
    return <div className="p-8 text-sm text-muted-foreground">Проверяем доступ…</div>;
  }

  if (q.isError || !q.data) {
    return (
      <ErrorScreen
        title="Не удалось проверить доступ"
        message="Попробуйте перезагрузить страницу или войти заново."
        primary={{ label: "Войти заново", to: "/auth" }}
      />
    );
  }

  const { primaryRole, roles } = q.data;

  if (!primaryRole) {
    return (
      <ErrorScreen
        title="Нужно завершить регистрацию"
        message="Настройка аккаунта ещё не завершена. Выберите, как будете пользоваться Pathy."
        primary={{ label: "Продолжить настройку", to: "/onboarding" }}
      />
    );
  }

  const allowed = roles.includes(required) ||
    roles.includes("admin") ||
    (alsoAllow ?? []).some((r) => roles.includes(r));
  if (!allowed) {
    return (
      <ErrorScreen
        title="Нет доступа к разделу"
        message={`Раздел доступен только пользователям с ролью «${required}».`}
        primary={{ label: "На главную", to: "/" }}
      />
    );
  }

  return <>{children}</>;
}

function ErrorScreen({
  title,
  message,
  primary,
}: {
  title: string;
  message: string;
  primary: { label: string; to: string };
}) {
  return (
    <div className="container max-w-2xl py-16 text-center space-y-3">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{message}</p>
      <div className="pt-2">
        <Button asChild variant="outline" size="sm">
          <Link to={primary.to as any}>{primary.label}</Link>
        </Button>
      </div>
    </div>
  );
}
