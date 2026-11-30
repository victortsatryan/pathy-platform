/**
 * One-way allowlist for destinations returned from public auth forms.
 * A query parameter is not an authorization claim; protected routes
 * still use RoleGate and Supabase user_roles checks.
 */
export function safeAuthTarget(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") ||
      value.startsWith("//") || value.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(value)) return "/dashboard";
  try {
    const url = new URL(value,"https://pathy.invalid");
    if (url.origin !== "https://pathy.invalid") return "/dashboard";
    if (!/^\/(?:dashboard|student|teacher|admin|onboarding|profile)(?:\/|$)/.test(url.pathname)) {
      return "/dashboard";
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return "/dashboard";
  }
}
