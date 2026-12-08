import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { landingLanguage, landingIntent, onboardingIntent } from "../src/lib/landing-intent";

const root = (path: string) => fileURLToPath(new URL("../" + path, import.meta.url));
const source = (path: string) => readFileSync(root(path), "utf8");

describe("Stage 7 · public bilingual entry", () => {
  it("normalizes RU/EN and visitor intent without assigning a role", () => {
    expect(landingLanguage("en")).toBe("en");
    expect(landingLanguage("xx")).toBe("ru");
    expect(landingIntent("teacher")).toBe("teacher");
    expect(landingIntent("admin")).toBe("admin");
    expect(landingIntent("untrusted")).toBe("student");
    expect(onboardingIntent("admin")).toBe(null);
    expect(onboardingIntent("teacher")).toBe("teacher");
  });
  it("has one public root route and a protected dashboard alias", () => {
    expect(existsSync(root("src/routes/index.tsx"))).toBe(true);
    expect(existsSync(root("src/routes/_authenticated.index.tsx"))).toBe(false);
    expect(source("src/routes/index.tsx")).toContain('createFileRoute("/")');
    expect(source("src/routes/_authenticated.dashboard.tsx")).toContain('createFileRoute("/_authenticated/dashboard")');
  });
  it("exposes factual role choices in Russian and English", () => {
    const landing = source("src/routes/index.tsx");
    expect(landing).toContain("У каждого — свой маршрут обучения.");
    expect(landing).toContain("Your own path through learning.");
    expect(landing).toContain('"student","teacher","admin"');
    expect(landing).toContain('to="/auth"');
    expect(landing).toContain("Доступ администратора предоставляется отдельно.");
  });
  it("preserves email OTP and callback authorization", () => {
    const auth = source("src/routes/auth.index.tsx");
    expect(auth).toContain("supabase.auth.signInWithOtp");
    expect(auth).toContain("/auth/callback");
    expect(auth).toContain("supabase.auth.signInWithPassword");
    expect(auth).toContain("supabase.auth.signInWithOAuth");
    expect(auth).toContain("supabase.auth.signUp");
    expect(source("src/routes/auth.callback.tsx")).toContain("access.roles.length === 0 && intent");
    expect(source("src/routes/_authenticated.onboarding.tsx")).toContain("suggestedRole");
    expect(source("src/routes/_authenticated.tsx")).toContain("supabase.auth.getUser()");
  });
});
