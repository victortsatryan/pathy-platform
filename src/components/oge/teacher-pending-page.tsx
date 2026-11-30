import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

/** Clearly marks unavailable teacher functions instead of suggesting they are active. */
export function TeacherPendingPage({
  title, description,
}: { title: string; description: string }) {
  return (
    <article className="pathy-teacher-page">
      <div className="pf-topbar"><span className="pf-crumb">Преподаватель / раздел в разработке</span></div>
      <div className="pathy-teacher-pending">
        <p className="pf-eyebrow">Функция пока недоступна</p>
        <h1>{title}</h1>
        <p>{description}</p>
        <Link to="/teacher" className="pf-btn">Вернуться на главную <ArrowRight size={16} aria-hidden /></Link>
      </div>
    </article>
  );
}
