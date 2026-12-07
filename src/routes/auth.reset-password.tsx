import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate, type SearchSchemaInput } from "@tanstack/react-router";
import { ArrowRight, KeyRound } from "lucide-react";
import { PathyLogo } from "@/components/oge/logo";
import { supabase } from "@/integrations/supabase/client";
import { landingLanguage } from "@/lib/landing-intent";

type RecoverySearch = { lang: "ru" | "en" };
export const Route = createFileRoute("/auth/reset-password")({
  ssr: false,
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): RecoverySearch => ({
    lang: landingLanguage(search.lang),
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const search=Route.useSearch() as RecoverySearch;
  const lang=landingLanguage(search.lang);
  const navigate=useNavigate();
  const [phase,setPhase]=useState<"checking"|"ready"|"unavailable"|"saving"|"done">("checking");
  const [password,setPassword]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const [error,setError]=useState<string|null>(null);
  const text=lang==="ru"?{
    heading:"Установить пароль",description:"Новый пароль будет действовать для вашего аккаунта Pathy.",
    password:"Новый пароль",confirm:"Повторите пароль",button:"Сохранить пароль",saving:"Сохраняем…",
    loading:"Проверяем ссылку…",missing:"Срок действия ссылки истёк или она уже использована. Запросите новую ссылку.",
    mismatch:"Пароли не совпадают.",length:"Не менее 8 символов.",failed:"Не удалось изменить пароль. Запросите новую ссылку или повторите попытку.",
    done:"Пароль сохранён",go:"Перейти в кабинет",back:"Вернуться ко входу"
  }:{
    heading:"Set a new password",description:"Your new password will work with your Pathy account.",
    password:"New password",confirm:"Repeat password",button:"Save password",saving:"Saving…",
    loading:"Verifying your link…",missing:"This recovery link is invalid or expired. Request another one.",
    mismatch:"Passwords do not match.",length:"Use at least 8 characters.",failed:"Couldn't update the password. Request a new link or try again.",
    done:"Password saved",go:"Go to workspace",back:"Back to sign-in"
  };
  useEffect(()=>{
    let cancelled=false;
    const check=async()=>{
      const {data,error:authError}=await supabase.auth.getUser();
      if(!cancelled)setPhase(!authError&&data.user?"ready":"unavailable");
    };
    void check().catch(()=>{if(!cancelled)setPhase("unavailable");});
    return ()=>{cancelled=true;};
  },[]);
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setError(null);
    if(password.length<8){setError(text.length);return;}
    if(password!==confirmation){setError(text.mismatch);return;}
    setPhase("saving");
    try {
      // This route grants no privileges: Supabase requires a verified recovery session.
      const {data:userData,error:authError}=await supabase.auth.getUser();
      if(authError||!userData.user){setPhase("unavailable");return;}
      const {error:updateError}=await supabase.auth.updateUser({password});
      if(updateError){setError(text.failed);setPhase("ready");return;}
      setPassword("");setConfirmation("");setPhase("done");
    } catch {setError(text.failed);setPhase("ready");}
  }
  return (
    <main className="pathy-signin pathy-signin--recovery" lang={lang}>
      <header className="pathy-signin__header"><Link to="/auth" search={{lang}}><PathyLogo size="md"/></Link></header>
      <div className="pathy-signin__recovery">
        <div className="pathy-signin__icon"><KeyRound size={25} aria-hidden="true"/></div>
        <h1>{phase==="done"?text.done:text.heading}</h1>
        {phase==="checking" ? <p role="status">{text.loading}</p>
          : phase==="unavailable" ? <p role="alert">{text.missing}</p>
          : phase==="done" ? <button className="pathy-signin__return" onClick={()=>navigate({to:"/dashboard",replace:true})}>{text.go} <ArrowRight size={16} aria-hidden="true"/></button>
          : <>
              <p>{text.description}</p>
              <form className="pathy-signin__form" onSubmit={save}>
                <label htmlFor="new-password">{text.password}</label>
                <input id="new-password" type="password" autoComplete="new-password" required minLength={8}
                  value={password} onChange={e=>setPassword(e.target.value)} />
                <label htmlFor="confirm-password">{text.confirm}</label>
                <input id="confirm-password" type="password" autoComplete="new-password" required minLength={8}
                  value={confirmation} onChange={e=>setConfirmation(e.target.value)} />
                {error&&<p role="alert" className="pathy-signin__error">{error}</p>}
                <button type="submit" disabled={phase==="saving"}>{phase==="saving"?text.saving:text.button}<ArrowRight size={16} aria-hidden="true"/></button>
              </form>
            </>}
        <Link className="pathy-signin__recovery-back" to="/auth" search={{lang,mode:"signin"}}>{text.back}</Link>
      </div>
    </main>
  );
}
