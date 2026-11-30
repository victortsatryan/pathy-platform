import { createFileRoute } from "@tanstack/react-router";
import { TeacherPendingPage } from "@/components/oge/teacher-pending-page";
export const Route = createFileRoute("/_authenticated/teacher/plans")({
  component: () => (
    <TeacherPendingPage
      title="Индивидуальные планы"
      description="Конструктор индивидуальных планов здесь пока не доступен. Существующие маршруты учеников можно просмотреть в их карточках."
    />
  ),
});
