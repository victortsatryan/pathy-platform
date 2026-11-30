import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/oge/page-header";

export const Route = createFileRoute("/_authenticated/student/progress")({
  component: ProgressOverview,
});

function ProgressOverview() {
  return (
    <article className="pathy-student-content">
      <PageHeader title="Мой прогресс" lead="Данные освоения тем, занятия и рекомендации собраны в аналитике обучения." />
      <div className="pathy-student-note">
        <p>Сведения о прогрессе доступны в аналитике. При отсутствии измерений здесь не показываются фиктивные проценты.</p>
        <Link to="/student/analytics" className="pf-btn">
          Открыть аналитику <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </article>
  );
}
