import { createFileRoute } from "@tanstack/react-router";
import { PublishedMaterialsCatalog } from "@/components/oge/published-materials-catalog";
import { PageHeader } from "@/components/oge/page-header";

export const Route = createFileRoute("/_authenticated/teacher/materials")({
  component: () => (
    <article className="pathy-teacher-page">
      <div className="pathy-teacher-section-top">
        <PageHeader title="Материалы Pathy" lead="Опубликованные учебные материалы для просмотра и поиска. Здесь можно найти опубликованные материалы по предметам и темам." />
      </div>
      <div className="pathy-teacher-panel">
        <PublishedMaterialsCatalog />
      </div>
    </article>
  ),
});
