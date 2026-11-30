import { Outlet, Link, createRootRouteWithContext, HeadContent, Scripts } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";

import appCss from "../styles.css?url";
import { APP_NAME, APP_TAGLINE, APP_DESCRIPTION } from "@/lib/brand";

// Map internal TanStack route IDs (with `_authenticated` layout segment)
// to their real public URLs. Users sometimes copy these from Lovable's
// route selector — redirect them instead of showing a 404.
function mapInternalToPublic(path: string): string | null {
  if (!path.includes("/_authenticated")) return null;
  const stripped = path.replace(/\/_authenticated/g, "");
  return stripped === "" ? "/" : stripped;
}

function NotFoundComponent() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const target = mapInternalToPublic(window.location.pathname);
    if (target && target !== window.location.pathname) {
      window.location.replace(target + window.location.search + window.location.hash);
    }
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Страница не найдена</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Возможно, ссылка устарела или страница была перемещена.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            На главную
          </Link>
          <Link
            to="/dev/navigation"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Dev Navigation
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#F6F2E8" },
      { title: `${APP_NAME} — ${APP_TAGLINE}` },
      { name: "description", content: APP_DESCRIPTION },
      { name: "author", content: APP_NAME },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: APP_NAME },
      { property: "og:title", content: `${APP_NAME} — ${APP_TAGLINE}` },
      { property: "og:description", content: APP_DESCRIPTION },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: `${APP_NAME} — ${APP_TAGLINE}` },
      { name: "twitter:description", content: APP_DESCRIPTION },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/77aa4795-ccaf-4737-be5c-dc0e21339643/id-preview-5f235a8b--6be1e37b-2ce0-4f75-8d64-751227ba3518.lovable.app-1777058603657.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/77aa4795-ccaf-4737-be5c-dc0e21339643/id-preview-5f235a8b--6be1e37b-2ce0-4f75-8d64-751227ba3518.lovable.app-1777058603657.png" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/brand/pathy-mark.svg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap",
      },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-screen-style="stone-ochre" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
    </QueryClientProvider>
  );
}
