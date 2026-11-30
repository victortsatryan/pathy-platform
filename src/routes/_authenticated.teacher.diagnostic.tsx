import { createFileRoute } from "@tanstack/react-router";
import { TeacherPendingPage } from "@/components/oge/teacher-pending-page";
export const Route = createFileRoute("/_authenticated/teacher/diagnostic")({
  component: () => (
    <TeacherPendingPage
      title="Диагностика учеников"
      description="Назначение диагностики преподавателем в этом разделе ещё не реализовано. Доступные результаты ученика можно посмотреть в его карточке."
    />
  ),
});
