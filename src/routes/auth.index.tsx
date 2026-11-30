import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PathyLogo } from "@/components/oge/logo";
import { landingLanguage, landingIntent, type LandingLanguage, type LandingIntent } from "@/lib/landing-intent";

type AuthSearch = { redirect?: string; lang: LandingLanguage; intent: LandingIntent };
export const Route = createFileRoute("/auth/")({
  validateSearch: (s: Record<string, unknown>): AuthSearch => ({
    redirect: typeof s.redirect === "string" ? s.redirect : undefined,
    lang: landingLanguage(s.lang),
    intent: landingIntent(s.intent),
  }),
  component: AuthPage,
});

const words = {
  ru: {
    back:"На главную", heading:"Вход и регистрация",
    note:"Для входа используем одноразовую ссылку из письма. Пароли и Google пока не подключены.",
    label:"Электронная почта",submit:"Получить ссылку",sending:"Отправляем…",
    sent:"Проверьте почту",sentInfo:"Ссылка отправлена на",sentEnd:"Откройте письмо и перейдите по ссылке.",
    spam:"Если письма нет, проверьте папку «Спам».",resend:"Отправить ещё раз",other:"Другой адрес",
    again:"Повтор через",invalid:"Введите корректный email.",
    rate:"Слишком много попыток. Попробуйте позже.",fail:"Не удалось отправить письмо. Повторите попытку.",
    step:"Одноразовая ссылка на почту",
    roles:{student:"Ученик",teacher:"Преподаватель",admin:"Администратор"},
    hint:"Направление будет предложено после входа. Права администратора предоставляются отдельно.",
  },
  en: {
    back:"Back to home",heading:"Sign in or register",
    note:"We currently use a one-time email link. Passwords and Google sign-in are not yet available.",
    label:"Email address",submit:"Send sign-in link",sending:"Sending…",
    sent:"Check your inbox",sentInfo:"We sent a link to",sentEnd:"Open the message and follow the link.",
    spam:"Check your spam folder if you don't see the email.",resend:"Send another link",other:"Use another address",
    again:"Try again in",invalid:"Enter a valid email address.",
    rate:"Too many attempts. Please try later.",fail:"Couldn't send the email. Please try again.",
    step:"One-time email link",
    roles:{student:"Student",teacher:"Teacher",admin:"Administrator"},
    hint:"Your choice is suggested after sign-in. Administrator rights are assigned separately.",
  },
} as const;
const COOLDOWN = 60;

function AuthPage() {
  const search = Route.useSearch() as AuthSearch;
  const redirectTo = search.redirect;
  const lang = landingLanguage(search.lang);
  const intent = landingIntent(search.intent);
  const c=words[lang];
  const [email,setEmail]=useState("");
  const [status,setStatus]=useState<"idle"|"sending"|"sent"|"error">("idle");
  const [error,setError]=useState<string|null>(null);
  const [cooldown,setCooldown]=useState(0);

  useEffect(()=>{
    const prev=document.documentElement.lang;
    document.documentElement.lang=lang;
    return ()=>{document.documentElement.lang=prev;};
  },[lang]);
  useEffect(()=>{
    if(cooldown<=0)return;
    const t=setTimeout(()=>setCooldown(s=>s-1),1000);
    return ()=>clearTimeout(t);
  },[cooldown]);

  const callbackUrl=typeof window==="undefined"?undefined:(()=>{
    const url=new URL("/auth/callback",window.location.origin);
    url.searchParams.set("lang",lang);
    url.searchParams.set("intent",intent);
    if(redirectTo)url.searchParams.set("redirect",redirectTo);
    return url.toString();
  })();

  async function sendLink(value:string) {
    setStatus("sending");setError(null);
    const {error:authError}=await supabase.auth.signInWithOtp({
      email:value,
      options:{emailRedirectTo:callbackUrl},
    });
    if(authError){
      setStatus("error");
      const msg=authError.message?.toLowerCase()??"";
      setError(msg.includes("rate")||msg.includes("limit")?c.rate:c.fail);
      return;
    }
    setStatus("sent");
    setCooldown(COOLDOWN);
  }
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value=email.trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)){
      setStatus("error");setError(c.invalid);return;
    }
    await sendLink(value);
  }

  return (
    <main lang={lang} className="pathy-signin">
      <header className="pathy-signin__header">
        <Link to="/" search={{lang,role:intent}} aria-label="Pathy home"><PathyLogo size="md"/></Link>
        <Link to="/" search={{lang,role:intent}} className="pathy-signin__back"><ArrowLeft size={16} aria-hidden="true"/>{c.back}</Link>
      </header>
      <div className="pathy-signin__layout">
        <aside className="pathy-signin__aside">
          <div>
            <p className="pathy-public__eyebrow">PATHY / {lang.toUpperCase()}</p>
            <h2>{c.step}</h2>
            <p>{c.hint}</p>
          </div>
          <div className="pathy-signin__role"><span>{c.roles[intent]}</span><Mail size={19} aria-hidden="true"/></div>
        </aside>
        <section className="pathy-signin__panel" aria-labelledby="pathy-auth-title">
          {status==="sent"?(
            <>
              <div className="pathy-signin__icon"><Mail size={26} aria-hidden="true"/></div>
              <h1 id="pathy-auth-title">{c.sent}</h1>
              <p>{c.sentInfo} <strong>{email}</strong>. {c.sentEnd}</p>
              <p className="pathy-signin__hint">{c.spam}</p>
              <div className="pathy-signin__actions">
                <button type="button" disabled={cooldown>0} onClick={()=>{if(cooldown===0)void sendLink(email.trim());}}>
                  {cooldown>0?c.again+" "+cooldown+"s":c.resend}
                </button>
                <button type="button" onClick={()=>{setStatus("idle");setError(null);}}>{c.other}</button>
              </div>
              {error&&<p role="alert" className="pathy-signin__error">{error}</p>}
            </>
          ):(
            <>
              <p className="pathy-public__eyebrow">PATHY / ACCESS</p>
              <h1 id="pathy-auth-title">{c.heading}</h1>
              <p>{c.note}</p>
              <form onSubmit={submit} className="pathy-signin__form">
                <label htmlFor="email">{c.label}</label>
                <input id="email" type="email" autoComplete="email" required value={email}
                  onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"
                  aria-invalid={Boolean(error)} aria-describedby={error?"email-error":undefined} />
                {error&&<p id="email-error" role="alert" className="pathy-signin__error">{error}</p>}
                <button type="submit" disabled={status==="sending"}>
                  {status==="sending"?c.sending:c.submit}<ArrowRight size={17} aria-hidden="true"/>
                </button>
              </form>
            </>
          )}
          <div className="pathy-signin__languages" aria-label="Language">
            <Link to="/auth" search={{lang:"ru",intent,redirect:redirectTo}} aria-current={lang==="ru"?"page":undefined}>RU</Link>
            <span aria-hidden="true">/</span>
            <Link to="/auth" search={{lang:"en",intent,redirect:redirectTo}} aria-current={lang==="en"?"page":undefined}>EN</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
