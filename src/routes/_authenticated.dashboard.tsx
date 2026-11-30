import { createFileRoute, redirect } from "@tanstack/react-router";

import { getMyAccessOptional } from "@/lib/role.functions";
import { destinationForAccess } from "@/lib/post-login-route";

export const Route = createFileRoute("/_authenticated/dashboard")({
  ssr: false,
  loader: async () => {
    // Routing is decided from DB state (roles + onboarding_completed), not local state.
    let dest = "/onboarding";
    try {
      const access = await getMyAccessOptional();
      if (!access) throw new Error("no session");
      dest = destinationForAccess(access);
    } catch {
      dest = "/onboarding";
    }
    throw redirect({ to: dest as never });
  },
  component: () => null,
});

