import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { safeAuthTarget } from "../src/lib/auth-navigation";

const file=(path:string)=>fileURLToPath(new URL("../"+path,import.meta.url));
const source=(path:string)=>readFileSync(file(path),"utf8");

describe("Auth-08 password and OAuth flow contracts",()=>{
  it("only returns signed-in users to known protected routes",()=>{
    expect(safeAuthTarget("/student/subjects")).toBe("/student/subjects");
    expect(safeAuthTarget("/teacher/analytics?tab=1")).toBe("/teacher/analytics?tab=1");
    expect(safeAuthTarget("/dashboard")).toBe("/dashboard");
    for(const input of [
      undefined,null,"https://phishing.test","//phishing.test","/\\phishing.test",
      "/auth/callback","/api/admin","/","/somewhere","/\nstudent",
    ]){
      expect(safeAuthTarget(input)).toBe("/dashboard");
    }
  });
  it("implements password login, signup, and Google OAuth with no automatic role grant",()=>{
    const auth=source("src/routes/auth.index.tsx");
    expect(auth).toContain("supabase.auth.signInWithPassword");
    expect(auth).toContain("supabase.auth.signUp");
    expect(auth).toContain('lovable.auth.signInWithOAuth("google"');
    expect(auth).toContain("redirect_uri:callbackUrl");
    expect(auth).toContain("window.location.assign(callbackUrl)");
    expect(auth).not.toContain("supabase.auth.signInWithOAuth");
    expect(auth).toContain("supabase.auth.resetPasswordForEmail");
    expect(auth).toContain("supabase.auth.signInWithOtp");
    expect(auth).not.toContain("setMyRole");
    expect(auth).not.toContain("service_role");
  });
  it("keeps legacy email-link sign-in restricted to existing accounts",()=>{
    const auth=source("src/routes/auth.index.tsx");
    expect(auth).toContain("shouldCreateUser:false");
  });
  it("handles password recovery only after an authenticated callback",()=>{
    expect(existsSync(file("src/routes/auth.reset-password.tsx"))).toBe(true);
    const reset=source("src/routes/auth.reset-password.tsx");
    const callback=source("src/routes/auth.callback.tsx");
    expect(reset).toContain('createFileRoute("/auth/reset-password")');
    expect(reset).toContain("supabase.auth.getUser");
    expect(reset).toContain("supabase.auth.updateUser");
    expect(callback).toContain('recovery: search.type === "recovery"');
    expect(callback).toContain('to: "/auth/reset-password"');
    expect(callback).toContain("safeAuthTarget(redirectTo)");
  });
  it("preserves existing access controls and onboarding",()=>{
    expect(source("src/routes/_authenticated.tsx")).toContain("supabase.auth.getUser()");
    expect(source("src/routes/_authenticated.onboarding.tsx")).toContain("setMyRole");
    expect(source("src/lib/role.functions.ts")).toContain('from("user_roles")');
  });
});
