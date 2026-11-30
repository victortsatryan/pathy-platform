import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, KeyRound, Mail, ShieldCheck } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { PathyLogo } from "@/components/oge/logo";
import { landingLanguage, landingIntent, type LandingIntent, type LandingLanguage } from "@/lib/landing-intent";
import { safeAuthTarget } from "@/lib/auth-navigation";

type AuthMode = "signin" | "signup" | "reset" | "link";
type AuthSearch = { redirect?: string; lang: LandingLanguage; intent: LandingIntent; mode: AuthMode };

function parseMode(value: unknown): AuthMode {
  return value === "signup" || value === "reset" || value === "link" ? value : "signin";
}

export const Route = createFileRoute("/auth/")({
  validateSearch: (search: Record<string, unknown>): AuthSearch => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
    lang: landingLanguage(search.lang),
    intent: landingIntent(search.intent),
    mode: parseMode(search.mode),
  }),
  component: AuthPage,
});

const words = {
  ru: {
    back:"На главную", signIn:"Войти", signUp:"Регистрация", title:"Вход в Pathy", signUpTitle:"Создать аккаунт",
    description:"Используйте почту и пароль или войдите с помощью Google.",
    registerDescription:"Создайте аккаунт по электронной почте. Доступные роли назначаются отдельно после входа.",
    email:"Электронная почта", password:"Пароль", confirm:"Повторите пароль",
    enter:"Войти", create:"Зарегистрироваться", working:"Проверяем…", creating:"Создаём аккаунт…",
    google:"Войти через Google", googlePending:"Открываем Google…", separator:"или",
    emailLink:"Войти по ссылке из письма", forgot:"Забыли пароль?", resetTitle:"Восстановление пароля",
    resetDescription:"Отправим на вашу почту ссылку для установки пароля. Это подходит и для аккаунтов, ранее использовавших вход без пароля.",
    resetButton:"Отправить ссылку", linkTitle:"Вход по email-ссылке",
    linkDescription:"Старый способ входа сохранён для существующих аккаунтов.",
    linkButton:"Получить одноразовую ссылку", sendPending:"Отправляем…",
    sentTitle:"Проверьте почту", sentLink:"Если адрес существует, письмо со ссылкой отправлено. Проверьте также папку «Спам».",
    signupSent:"Заявка на регистрацию принята. Если проект требует подтверждения адреса, завершите его по ссылке из письма.",
    invalid:"Введите корректный email.", tooShort:"Пароль должен содержать не менее 8 символов.",
    mismatch:"Пароли не совпадают.", badLogin:"Не удалось войти. Проверьте email и пароль.",
    badSignup:"Не удалось создать аккаунт. Проверьте данные или попробуйте позже.",
    badGoogle:"Не удалось начать вход через Google. Проверьте, подключён ли Google в настройках авторизации Pathy.",
    badReset:"Не удалось отправить письмо. Попробуйте позже.",
    rate:"Слишком много попыток. Попробуйте позже.",
    noSession:"Сессия не создана. Попробуйте войти ещё раз.",
    role:"Направление", roles:{student:"Ученик",teacher:"Преподаватель",admin:"Администратор"},
    rights:"Выбор направления не выдаёт права доступа. Роль подтверждается системой после входа.",
    resetLink:"Установить пароль", recoveryNote:"Уже пользовались входом по ссылке? Установите пароль через восстановление.",
  },
  en: {
    back:"Back to home", signIn:"Sign in",signUp:"Register",title:"Sign in to Pathy",signUpTitle:"Create an account",
    description:"Use your email and password or continue with Google.",
    registerDescription:"Register with your email address. Access roles are assigned separately after sign-in.",
    email:"Email address",password:"Password",confirm:"Repeat password",
    enter:"Sign in",create:"Create account",working:"Signing in…",creating:"Creating account…",
    google:"Continue with Google",googlePending:"Opening Google…",separator:"or",
    emailLink:"Sign in with an email link",forgot:"Forgot password?",resetTitle:"Reset your password",
    resetDescription:"We'll send a link to set your password. This also works for existing passwordless accounts.",
    resetButton:"Send reset link",linkTitle:"Email-link sign-in",
    linkDescription:"The existing sign-in method remains available.",
    linkButton:"Send one-time link",sendPending:"Sending…",
    sentTitle:"Check your inbox",sentLink:"If the email is registered, a link has been sent. Check your spam folder too.",
    signupSent:"Your registration request was received. If email verification is required, follow the link in the message.",
    invalid:"Enter a valid email address.",tooShort:"Use at least 8 characters for your password.",
    mismatch:"Passwords do not match.",badLogin:"We couldn't sign you in. Check your email and password.",
    badSignup:"We couldn't create the account. Check your details or try later.",
    badGoogle:"Google sign-in couldn't start. Check whether the Google provider is configured for Pathy.",
    badReset:"We couldn't send the email. Try again later.",
    rate:"Too many attempts. Please try later.",
    noSession:"No session was created. Try signing in again.",
    role:"Your journey",roles:{student:"Student",teacher:"Teacher",admin:"Administrator"},
    rights:"Choosing a journey doesn't grant access. Your role is verified after sign-in.",
    resetLink:"Set a password",recoveryNote:"Previously used email-link sign-in? Set a password through account recovery.",
  },
} as const;

const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

function AuthPage() {
  const search = Route.useSearch() as AuthSearch;
  const navigate = useNavigate();
  const {redirect:redirectTo, mode}=search;
  const lang = landingLanguage(search.lang);
  const intent = landingIntent(search.intent);
  const c = words[lang];

  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [repeatPassword,setRepeatPassword] = useState("");
  const [pending,setPending] = useState<null | "password" | "google" | "email">(null);
  const [notice,setNotice] = useState<null | "signup" | "sent">(null);
  const [error,setError] = useState<string|null>(null);

  useEffect(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = lang;
    return () => { document.documentElement.lang = previous; };
  }, [lang]);

  useEffect(() => {
    setError(null);
    setNotice(null);
    setPending(null);
    setPassword("");
    setRepeatPassword("");
  }, [mode]);

  const callbackUrl = typeof window === "undefined" ? undefined : (() => {
    const target = new URL("/auth/callback",window.location.origin);
    target.searchParams.set("lang",lang);
    target.searchParams.set("intent",intent);
    // Never pass an unvalidated external redirect through an authentication link.
    if(redirectTo && safeAuthTarget(redirectTo) !== "/dashboard") {
      target.searchParams.set("redirect", safeAuthTarget(redirectTo));
    }
    return target.toString();
  })();

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(pending)return;
    const value=email.trim();
    setError(null);
    if(!isValidEmail(value)){setError(c.invalid);return;}
    if((mode==="signin"||mode==="signup") && password.length<8 && mode==="signup"){
      setError(c.tooShort);return;
    }
    if(mode==="signup" && password!==repeatPassword){
      setError(c.mismatch);return;
    }

    try {
      if(mode==="signin"){
        setPending("password");
        const {data,error:authError}=await supabase.auth.signInWithPassword({email:value,password});
        if(authError || !data.session){setError(c.badLogin);return;}
        await navigate({to:safeAuthTarget(redirectTo),replace:true});
      } else if(mode==="signup"){
        setPending("password");
        const {data,error:authError}=await supabase.auth.signUp({
          email:value,password,options:{emailRedirectTo:callbackUrl},
        });
        if(authError){setError(c.badSignup);return;}
        if(data.session){
          await navigate({to:"/dashboard",replace:true});
        } else {
          setNotice("signup");
        }
      } else if(mode==="reset"){
        setPending("email");
        const recoveryUrl = callbackUrl ? (() => {
          const u = new URL(callbackUrl);
          u.searchParams.set("type","recovery");
          return u.toString();
        })() : undefined;
        const {error:authError}=await supabase.auth.resetPasswordForEmail(value,{redirectTo:recoveryUrl});
        if(authError){setError(c.badReset);return;}
        setNotice("sent");
      } else {
        setPending("email");
        const {error:authError}=await supabase.auth.signInWithOtp({
          email:value,options:{emailRedirectTo:callbackUrl,shouldCreateUser:false},
        });
        if(authError){
          const msg=authError.message?.toLowerCase()??"";
          setError(msg.includes("rate")||msg.includes("limit")?c.rate:c.badReset);
          return;
        }
        setNotice("sent");
      }
    } catch {
      setError(mode==="signin"?c.badLogin:c.badReset);
    } finally {
      setPending(null);
    }
  }

  async function signInGoogle() {
    if(pending)return;
    setError(null);
    setPending("google");
    try {
      // Built-in Lovable Auth owns managed Google OAuth and syncs any returned tokens.
      const result=await lovable.auth.signInWithOAuth("google",{redirect_uri:callbackUrl});
      if(result.error){
        setError(c.badGoogle);
      } else if(!result.redirected && callbackUrl){
        // Managed OAuth can finish with tokens without a full-page provider redirect.
        // Reuse the existing callback's verified session and role-based routing.
        window.location.assign(callbackUrl);
      }
    } catch {
      setError(c.badGoogle);
    } finally {
      setPending(null);
    }
  }

  const isEmailOnly = mode==="reset" || mode==="link";
  const submitted = Boolean(notice);
  const title = mode==="signup"?c.signUpTitle:mode==="reset"?c.resetTitle:mode==="link"?c.linkTitle:c.title;

  return (
    <main lang={lang} className="pathy-signin pathy-signin--password">
      <a className="pathy-public__skip" href="#pathy-auth-main">{lang==="ru"?"К содержимому":"Skip to content"}</a>
      <header className="pathy-signin__header">
        <Link to="/" search={{lang,role:intent}} aria-label="Pathy home"><PathyLogo size="md"/></Link>
        <Link to="/" search={{lang,role:intent}} className="pathy-signin__back"><ArrowLeft size={16} aria-hidden="true"/>{c.back}</Link>
      </header>
      <div className="pathy-signin__layout">
        <aside className="pathy-signin__aside">
          <div>
            <p className="pathy-public__eyebrow">PATHY / {lang.toUpperCase()}</p>
            <h2>{title}</h2>
            <p>{c.rights}</p>
          </div>
          <div className="pathy-signin__role">
            <span>{c.role}: {c.roles[intent]}</span>
            <ShieldCheck size={20} strokeWidth={1.6} aria-hidden="true"/>
          </div>
        </aside>
        <section className="pathy-signin__panel" id="pathy-auth-main" aria-labelledby="pathy-auth-title">
          {submitted ? (
            <div role="status" className="pathy-signin__result">
              <span className="pathy-signin__icon"><Mail size={25} aria-hidden="true"/></span>
              <h1 id="pathy-auth-title">{c.sentTitle}</h1>
              <p>{notice==="signup"?c.signupSent:c.sentLink}</p>
              <p className="pathy-signin__hint">{email}</p>
              <Link to="/auth" search={{lang,intent,redirect:redirectTo,mode:"signin"}} className="pathy-signin__return">{c.signIn} <ArrowRight size={15} aria-hidden="true"/></Link>
            </div>
          ) : (
            <>
              <p className="pathy-public__eyebrow">PATHY / ACCESS</p>
              {!isEmailOnly && (
                <div className="pathy-signin__mode" role="group" aria-label={lang==="ru"?"Способ входа":"Sign-in mode"}>
                  <Link to="/auth" search={{lang,intent,redirect:redirectTo,mode:"signin"}} aria-current={mode==="signin"?"page":undefined}>{c.signIn}</Link>
                  <Link to="/auth" search={{lang,intent,redirect:redirectTo,mode:"signup"}} aria-current={mode==="signup"?"page":undefined}>{c.signUp}</Link>
                </div>
              )}
              <h1 id="pathy-auth-title">{title}</h1>
              <p>{mode==="signup"?c.registerDescription:mode==="reset"?c.resetDescription:mode==="link"?c.linkDescription:c.description}</p>
              <form className="pathy-signin__form" onSubmit={submit}>
                <label htmlFor="pathy-auth-email">{c.email}</label>
                <input id="pathy-auth-email" type="email" name="email" autoComplete="email" required
                  value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"
                  aria-invalid={Boolean(error)} />
                {!isEmailOnly && (
                  <>
                    <label htmlFor="pathy-auth-password">{c.password}</label>
                    <input id="pathy-auth-password" type="password" name="password"
                      autoComplete={mode==="signup"?"new-password":"current-password"} required
                      minLength={mode==="signup"?8:undefined}
                      value={password} onChange={e=>setPassword(e.target.value)} />
                  </>
                )}
                {mode==="signup" && (
                  <>
                    <label htmlFor="pathy-auth-confirm">{c.confirm}</label>
                    <input id="pathy-auth-confirm" type="password" name="confirm-password"
                      autoComplete="new-password" required minLength={8}
                      value={repeatPassword} onChange={e=>setRepeatPassword(e.target.value)}/>
                  </>
                )}
                {error && <p role="alert" className="pathy-signin__error">{error}</p>}
                <button type="submit" disabled={Boolean(pending)} aria-busy={Boolean(pending)}>
                  {pending ? (pending==="password"?mode==="signup"?c.creating:c.working:c.sendPending) :
                    mode==="signup"?c.create:mode==="reset"?c.resetButton:mode==="link"?c.linkButton:c.enter}
                  <ArrowRight size={18} aria-hidden="true"/>
                </button>
              </form>
              {!isEmailOnly && (
                <>
                  <div className="pathy-signin__separator"><span>{c.separator}</span></div>
                  <button type="button" disabled={Boolean(pending)} className="pathy-signin__google" onClick={()=>void signInGoogle()}>
                    <span className="pathy-signin__google-g" aria-hidden="true">G</span>
                    {pending==="google"?c.googlePending:c.google}
                  </button>
                  <p className="pathy-signin__recovery-note">{c.recoveryNote}</p>
                </>
              )}
              <nav className="pathy-signin__secondary" aria-label={lang==="ru"?"Другие способы входа":"Other sign-in options"}>
                {mode!=="reset" && <Link to="/auth" search={{lang,intent,redirect:redirectTo,mode:"reset"}}><KeyRound size={15} aria-hidden="true"/>{c.forgot}</Link>}
                {mode!=="link" && <Link to="/auth" search={{lang,intent,redirect:redirectTo,mode:"link"}}><Mail size={15} aria-hidden="true"/>{c.emailLink}</Link>}
                {isEmailOnly && <Link to="/auth" search={{lang,intent,redirect:redirectTo,mode:"signin"}}>{c.signIn}</Link>}
              </nav>
            </>
          )}
          <div className="pathy-signin__languages" aria-label="Language">
            <Link to="/auth" search={{lang:"ru",intent,redirect:redirectTo,mode}} aria-current={lang==="ru"?"page":undefined}>RU</Link>
            <span aria-hidden="true">/</span>
            <Link to="/auth" search={{lang:"en",intent,redirect:redirectTo,mode}} aria-current={lang==="en"?"page":undefined}>EN</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
