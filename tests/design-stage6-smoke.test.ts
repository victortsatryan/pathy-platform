import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { profileDestinationForAccess } from "../src/lib/profile-route";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = (relative: string): string =>
  readFileSync(fileURLToPath(new URL("../" + relative, import.meta.url)), "utf8");
const exists = (relative: string): boolean =>
  existsSync(fileURLToPath(new URL("../" + relative, import.meta.url)));

describe("Stone & Ochre stage 6: route and visual contracts", () => {
  const student = ["index", "path", "calendar", "lessons", "analytics", "assistant", "report", "profile", "progress", "materials"];
  const teacher = ["index", "students.index", "lessons", "analytics", "advisor", "library.index", "profile", "materials", "topics"];
  const admin = ["index", "community.index", "content.index", "content.history", "content.upload", "sources", "routes"];

  it("keeps the critical routes for every role", () => {
    for (const name of student) expect(exists("src/routes/_authenticated.student." + name + ".tsx"), name).toBe(true);
    for (const name of teacher) expect(exists("src/routes/_authenticated.teacher." + name + ".tsx"), name).toBe(true);
    for (const name of admin) expect(exists("src/routes/_authenticated.admin." + name + ".tsx"), name).toBe(true);
    expect(exists("src/routes/auth.index.tsx")).toBe(true);
    expect(exists("src/routes/_authenticated.onboarding.tsx")).toBe(true);
    expect(exists("src/routes/_authenticated.student.subjects.index.tsx")).toBe(true);
    expect(exists("src/routes/_authenticated.teacher.students.$studentId.tsx")).toBe(true);
  });

  it("sends the /profile compatibility route to the right role", () => {
    const mk = (roles: Array<"student" | "teacher" | "admin">, primaryRole: "student" | "teacher" | "admin" | null) =>
      ({ roles, primaryRole, onboardingCompleted: true });
    expect(profileDestinationForAccess(mk(["student"], "student"))).toBe("/student/profile");
    expect(profileDestinationForAccess(mk(["teacher"], "teacher"))).toBe("/teacher/profile");
    expect(profileDestinationForAccess(mk(["student", "teacher"], "teacher"))).toBe("/teacher/profile");
    expect(profileDestinationForAccess(mk(["admin", "student"], "admin"))).toBe("/admin/content");
    expect(profileDestinationForAccess(null)).toBe("/onboarding");
    expect(source("src/components/oge/role-shell.tsx"))
      .toContain('to={isTeacher ? "/teacher/profile" : "/student/profile"}');
  });

  it("keeps role navigation discoverable and keyboard accessible", () => {
    const shell = source("src/components/oge/role-shell.tsx");
    expect(shell).toContain('aria-current={active ? "page" : undefined}');
    expect(shell).toContain('href="#pathy-role-main"');
    expect(shell).toContain('id="pathy-role-main"');
  });

  it("does not expose dev navigation on public 404 or production dev tools", () => {
    expect(source("src/routes/__root.tsx")).not.toContain('to="/dev/navigation"');
    expect(source("src/routes/dev.navigation.tsx")).toContain("if (!devOpen)");
    expect(source("src/routes/dev.data-health.tsx")).toContain("if (!isDevOpenAccess())");
    expect(source("src/routes/_authenticated.admin.tsx"))
      .toContain('n.to !== "/dev/navigation" || devOpen');
  });

  it("uses accepted brand and distinguishes errors from missing data", () => {
    const rootRoute = source("src/routes/__root.tsx");
    const css = source("src/styles.css");
    const app = source("src/routes/_authenticated.admin.content.index.tsx");
    const queue = source("src/routes/_authenticated.admin.community.index.tsx");
    expect(rootRoute).toContain('data-screen-style="stone-ochre"');
    expect(rootRoute).toContain("IBM+Plex+Sans");
    expect(rootRoute).not.toContain("id-preview-5f235a8b--");
    expect(css).toContain("--pathy-color-paper: #F6F2E8");
    expect(css).toContain("--pathy-color-blue: #6F8896");
    expect(css).toContain("--pathy-color-ochre: #C2A26A");
    expect(app).toContain("isError || !data");
    expect(app).toContain('counts[k] === "number"');
    expect(queue).toContain("Array.isArray(data?.candidates)");
    expect(queue).toContain('role="alert"');
  });
});
