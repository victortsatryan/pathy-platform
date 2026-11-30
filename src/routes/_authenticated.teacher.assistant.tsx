import { createFileRoute } from "@tanstack/react-router";
import { TeacherPendingPage } from "@/components/oge/teacher-pending-page";
export const Route = createFileRoute("/_authenticated/teacher/assistant")({
  component: () => (
    <TeacherPendingPage
      title="Помощник преподавателя"
      description="Отдельный помощник пока не запущен. Для просмотра рекомендаций по связанным ученикам используйте действующий раздел «Советник»."
    />
  ),
});
