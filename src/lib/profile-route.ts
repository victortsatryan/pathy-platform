import type { AccessSnapshot } from "@/lib/post-login-route";

/** Resolve the legacy /profile shortcut to the right role without granting access. */
export function profileDestinationForAccess(
  access: AccessSnapshot | null | undefined,
): "/teacher/profile" | "/student/profile" | "/admin/content" | "/onboarding" {
  if (!access) return "/onboarding";
  if (access.roles.includes("admin")) return "/admin/content";
  if (access.primaryRole === "teacher" || access.roles.includes("teacher")) return "/teacher/profile";
  if (access.primaryRole === "student" || access.roles.includes("student")) return "/student/profile";
  return "/onboarding";
}
