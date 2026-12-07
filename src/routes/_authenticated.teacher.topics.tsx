import { createFileRoute } from "@tanstack/react-router";
import { TopicCatalogEditor } from "@/components/oge/topic-catalog-editor";
import { PageHeader } from "@/components/oge/page-header";

export const Route = createFileRoute("/_authenticated/teacher/topics")({
  component: () => (
    <article className="pathy-teacher-page">
      <div className="pathy-teacher-section-top">
        <PageHeader title="Темы учебной программы" lead="Каталог тем и разделов, используемых в обучении. Здесь можно посмотреть темы и разделы учебной программы." />
      </div>
      <div className="pathy-teacher-panel">
        <TopicCatalogEditor />
      </div>
    </article>
  ),
});
