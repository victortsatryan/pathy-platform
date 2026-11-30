/** Visual journey choice, never an authorization grant. */
export type LandingLanguage = "ru" | "en";
export type LandingIntent = "student" | "teacher" | "admin";
export const landingLanguage = (v: unknown): LandingLanguage => v === "en" ? "en" : "ru";
export const landingIntent = (v: unknown): LandingIntent =>
  v === "teacher" || v === "admin" ? v : "student";
export const onboardingIntent = (v: unknown): "student" | "teacher" | null =>
  v === "student" || v === "teacher" ? v : null;
