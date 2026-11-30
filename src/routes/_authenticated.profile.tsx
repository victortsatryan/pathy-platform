import { createFileRoute, redirect } from "@tanstack/react-router";
import { getMyAccessOptional } from "@/lib/role.functions";
import { profileDestinationForAccess } from "@/lib/profile-route";

// The compatibility URL /profile must respect the signed-in user's role.
export const Route = createFileRoute("/_authenticated/profile")({
  ssr: false,
  loader: async () => {
    const access = await getMyAccessOptional().catch(() => null);
    throw redirect({ to: profileDestinationForAccess(access) });
  },
  component: () => null,
});
