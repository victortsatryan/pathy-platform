import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, type SearchSchemaInput } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { getMyAccessOptional } from "@/lib/role.functions";
import { destinationForAccess } from "@/lib/post-login-route";
import { landingLanguage, onboardingIntent } from "@/lib/landing-intent";
import { safeAuthTarget } from "@/lib/auth-navigation";

type CallbackSearch = { redirect?: string; lang: "ru" | "en"; intent: "student" | "teacher" | null; recovery: boolean };

export const Route = createFileRoute("/auth/callback")({
  ssr: false,
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): CallbackSearch => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
    lang: landingLanguage(search.lang),
    intent: onboardingIntent(search.intent),
    recovery: search.type === "recovery",
  }),
  component: AuthCallback,
});

function AuthCallback() {
  const { redirect: redirectTo, lang, intent, recovery } = Route.useSearch();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      try {
        // supabase-js auto-parses the hash on load; also handle ?code= (PKCE).
        const url = new URL(window.location.href);
        const code = url.searchParams.get("code");
        const providerError = url.searchParams.get("error");
        if (providerError) throw new Error("oauth-provider");
        if (code) {
          const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exErr) throw exErr;
        }

        // Wait for a session (up to ~2s).
        let session = (await supabase.auth.getSession()).data.session;
        for (let i = 0; !session && i < 10; i++) {
          await new Promise((r) => setTimeout(r, 200));
          session = (await supabase.auth.getSession()).data.session;
        }
        if (!session) throw new Error("no-session");

        // Verify user is real (revalidates against Auth server).
        const { data: userRes, error: userErr } = await supabase.auth.getUser();
        if (userErr || !userRes.user) throw userErr ?? new Error("no-user");

        if (cancelled) return;

        // Password recovery does not enter a cabinet before its verified session sets a password.
        if (recovery) {
          navigate({ to: "/auth/reset-password", search: { lang }, replace: true });
          return;
        }

        // If the callback carried an explicit safe redirect, honor it.
        if (redirectTo && safeAuthTarget(redirectTo) !== "/dashboard") {
          navigate({ to: safeAuthTarget(redirectTo), replace: true });
          return;
        }

        // Otherwise route by role.
        try {
          const access = await getMyAccessOptional();
          if (!access) throw new Error("no session");
          if (access.roles.length === 0 && intent) {
            navigate({ to: "/onboarding", search: { intent }, replace: true });
            return;
          }
          const dest = destinationForAccess(access);
          navigate({ to: dest, replace: true });
        } catch {
          // If role lookup fails, default to onboarding — user is signed in.
          navigate({ to: "/onboarding", search: { intent }, replace: true });
        }
      } catch (e: unknown) {
        if (cancelled) return;
        const msg = (e as { message?: string })?.message ?? "";
        setError(explainError(msg, lang));
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [navigate, redirectTo, intent, recovery, lang]);

  return (
    <main
      className="min-h-screen flex items-center justify-center px-6"
      style={{ background: "var(--pf-paper)" }}
    >
      <div className="max-w-md text-center space-y-4">
        {error ? (
          <>
            <h1 className="pf-h2">{lang === "ru" ? "Не удалось войти" : "Sign-in failed"}</h1>
            <p className="text-sm text-destructive">{error}</p>
            <button
              className="text-sm underline"
              onClick={() => navigate({ to: "/auth", search: { lang, intent: intent ?? "student" }, replace: true })}
            >
              {lang === "ru" ? "Вернуться ко входу" : "Back to sign-in"}
            </button>
          </>
        ) : (
          <p className="pf-lead">{lang === "ru" ? "Проверяем вход…" : "Checking your session…"}</p>
        )}
      </div>
    </main>
  );
}

function explainError(msg: string, lang: "ru" | "en"): string {
  if (lang === "en") {
    if (msg.toLowerCase().includes("oauth-provider")) return "Google sign-in was not completed. Check your provider settings or try another method.";
    if (msg.toLowerCase().includes("no-session") || msg.toLowerCase().includes("no-user")) return "The sign-in link is invalid or has expired. Try again.";
    return "We could not complete sign-in. Please try again.";
  }
  const m = msg.toLowerCase();
  if (m.includes("oauth-provider")) return "Вход через Google не завершён. Проверьте настройки провайдера или выберите другой способ.";
  if (m.includes("no-session") || m.includes("no-user")) {
    return "Ссылка не сработала или уже была использована. Попробуйте войти ещё раз.";
  }
  if (m.includes("expired")) return "Ссылка устарела. Запросите новую.";
  if (m.includes("network") || m.includes("fetch")) {
    return "Нет связи с сервером. Проверьте интернет и попробуйте снова.";
  }
  return "Не удалось завершить вход. Попробуйте отправить ссылку ещё раз.";
}
