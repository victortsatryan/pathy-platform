import { createFileRoute, Link, type SearchSchemaInput } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowRight, BookOpenText, GraduationCap, ShieldCheck } from "lucide-react";
import { PathyLogo } from "@/components/oge/logo";
import { landingIntent, landingLanguage, type LandingIntent, type LandingLanguage } from "@/lib/landing-intent";

type LandingSearch = { lang: LandingLanguage; role: LandingIntent };

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): LandingSearch => ({
    lang: landingLanguage(search.lang),
    role: landingIntent(search.role),
  }),
  component: LandingPage,
});

const copy = {
  ru: {
    nav:"О платформе", signin:"Войти", cabinet:"Личный кабинет", language:"Язык",
    eyebrow:"ОБРАЗОВАТЕЛЬНАЯ ПЛАТФОРМА", title:"У каждого — свой маршрут обучения.",
    intro:"Pathy помогает выбирать, что изучать дальше. Темы, занятия и результаты — в одном месте. Преподаватель видит прогресс учеников, которые добавили его в свой профиль.",
    select:"Выберите, как будете пользоваться Pathy",
    selectHint:"Выберите, как будете пользоваться Pathy. Доступ администратора предоставляется отдельно.",
    roles:{
      student:{tag:"Учусь",title:"Ученик",text:"Предметы, занятия, календарь, карта тем и результаты обучения."},
      teacher:{tag:"Преподаю",title:"Преподаватель",text:"Ученики, занятия, результаты и учебные материалы."},
      admin:{tag:"Управляю",title:"Администратор",text:"Редакция контента, публикация и каталоги. Доступ назначается отдельно."},
    },
    continue:"Продолжить",adminContinue:"Войти с правами администратора",
    note:"Для входа и регистрации используется электронная почта.",
    how:"Как начать обучение",
    steps:[
      {n:"01",title:"Определите цель",text:"Выберите предмет и направление обучения."},
      {n:"02",title:"Начните с темы",text:"Диагностика помогает уточнить маршрут, но не обязательна."},
      {n:"03",title:"Следите за результатом",text:"Следите за пройденными занятиями и результатами в кабинете."},
    ],
    footer:"Pathy — обучение по собственному маршруту.",
    scope:"Набор материалов зависит от учебной программы.",
  },
  en: {
    nav:"About Pathy",signin:"Sign in",cabinet:"My workspace",language:"Language",
    eyebrow:"LEARNING PLATFORM",title:"Your own path through learning.",
    intro:"Pathy helps you decide what to study next. Topics, lessons and results are in one place. Teachers can follow the progress of students who have added them.",
    select:"Choose how you'll use Pathy",
    selectHint:"Choose how you’ll use Pathy. Administrator access is assigned separately.",
    roles:{
      student:{tag:"I'm learning",title:"Student",text:"Subjects, lessons, calendar, topic map and learning results."},
      teacher:{tag:"I'm teaching",title:"Teacher",text:"Students, lessons, results and learning materials."},
      admin:{tag:"I manage content",title:"Administrator",text:"Content review, publishing and catalogs. Assigned access only."},
    },
    continue:"Continue",adminContinue:"Sign in with administrator access",
    note:"Sign in or register using your email.",
    how:"Getting started",
    steps:[
      {n:"01",title:"Set a goal",text:"Choose a subject and direction for your learning."},
      {n:"02",title:"Start with a topic",text:"A diagnostic can help refine your path, but it's optional."},
      {n:"03",title:"See your progress",text:"Your topics and lessons stay in your workspace."},
    ],
    footer:"Pathy — learning on your own path.",
    scope:"Available materials depend on your learning programme.",
  },
} as const;
const roles:LandingIntent[]=["student","teacher","admin"];
const icons={student:BookOpenText,teacher:GraduationCap,admin:ShieldCheck};

function LandingPage() {
  const search = Route.useSearch() as LandingSearch;
  const lang = landingLanguage(search.lang);
  const role = landingIntent(search.role);
  const c=copy[lang];
  useEffect(()=>{
    const previous=document.documentElement.lang;
    document.documentElement.lang=lang;
    return ()=>{document.documentElement.lang=previous;};
  },[lang]);
  return (
    <main lang={lang} className="pathy-public">
      <a className="pathy-public__skip" href="#pathy-welcome">{lang==="ru"?"К содержимому":"Skip to content"}</a>
      <header className="pathy-public__header">
        <Link to="/" search={{lang,role}} className="pathy-public__logo" aria-label={lang === "ru" ? "На главную Pathy" : "Pathy home"}><PathyLogo size="md" /></Link>
        <nav aria-label={lang==="ru"?"Основная навигация":"Main navigation"} className="pathy-public__nav">
          <div className="pathy-public__lang" role="group" aria-label={c.language}>
            <Link to="/" search={{lang:"ru",role}} aria-current={lang==="ru"?"page":undefined}>RU</Link>
            <Link to="/" search={{lang:"en",role}} aria-current={lang==="en"?"page":undefined}>EN</Link>
          </div>
          <a href="#about" className="pathy-public__about">{c.nav}</a>
          <Link to="/dashboard" className="pathy-public__cabinet">{c.cabinet}</Link>
          <Link to="/auth" search={{lang,intent:role}} className="pathy-public__sign-in">{c.signin}</Link>
        </nav>
      </header>
      <div id="pathy-welcome" className="pathy-public__container">
        <section className="pathy-public__hero">
          <div className="pathy-public__hero-copy">
            <p className="pathy-public__eyebrow">{c.eyebrow}</p>
            <h1>{c.title}</h1>
            <p className="pathy-public__lead">{c.intro}</p>
            <a href="#roles" className="pathy-public__anchor">{c.select} <ArrowRight size={17} aria-hidden="true"/></a>
          </div>
          <div aria-hidden="true" className="pathy-public__hero-art" />
        </section>
        <section id="roles" className="pathy-public__roles" aria-labelledby="pathy-roles-title">
          <div className="pathy-public__section-heading">
            <div><p className="pathy-public__eyebrow">01 / PATHY</p><h2 id="pathy-roles-title">{c.select}</h2></div>
            <p>{c.selectHint}</p>
          </div>
          <div className="pathy-public__role-grid">
            {roles.map((item,index)=>{
              const Icon=icons[item];
              const r=c.roles[item];
              return (
                <Link key={item} to="/" search={{lang,role:item}}
                  className={"pathy-public__role"+(role===item?" is-selected":"")}
                  aria-current={role===item?"true":undefined}>
                  <span className="pathy-public__role-top"><span>0{index+1}</span><Icon size={24} strokeWidth={1.4} aria-hidden="true"/></span>
                  <span className="pathy-public__role-tag">{r.tag}</span>
                  <strong>{r.title}</strong>
                  <span className="pathy-public__role-text">{r.text}</span>
                  <ArrowRight size={18} className="pathy-public__role-arrow" aria-hidden="true"/>
                </Link>
              );
            })}
          </div>
          <div className="pathy-public__cta-row">
            <Link to="/auth" search={{lang,intent:role}} className="pathy-public__cta">
              {role==="admin"?c.adminContinue:c.continue}<ArrowRight size={18} aria-hidden="true"/>
            </Link>
            <p>{c.note}</p>
          </div>
        </section>
        <section id="about" className="pathy-public__how">
          <div className="pathy-public__section-heading"><div><p className="pathy-public__eyebrow">02 / PATHY</p><h2>{c.how}</h2></div></div>
          <ol className="pathy-public__steps">{c.steps.map((step)=>(
            <li key={step.n}><span>{step.n}</span><h3>{step.title}</h3><p>{step.text}</p></li>
          ))}</ol>
        </section>
      </div>
      <footer className="pathy-public__footer">
        <span>© {new Date().getFullYear()} Pathy</span><span>{c.footer}</span><span>{c.scope}</span>
      </footer>
    </main>
  );
}
