# Pathy — карта технических компонентов (сводка)

**Архитектура v0.5 утверждена владельцем 01.12.2026 (DEC-23–28). Это карта существующего кода; утверждение не подтверждает завершённый E2E или выпущенную миграцию.** Этот файл — публичная навигация по коду. Полная актуальная архитектура продукта, трёхролевые маршруты, разрывы и решения хранятся в приватном pathy-content-pipeline/main/docs/pathy/PATHY_ARCHITECTURE.md (утверждённая редакция v0.5); утверждённые решения — в PATHY_DECISIONS.md. Предыдущая корневая архитектура «Pathfinder / OGE MVP» сохранена в [истории](docs/history/pathfinder_architecture_prepathy.md).

## Физические владельцы

| Компонент | Назначение |
|---|---|
| Этот public репозиторий pathy-platform | React, TanStack Start, TypeScript server functions, маршруты, TypeScript intake и публикация, SQL/миграции, тесты |
| Private pathy-content-pipeline | Python Extractor, Git LFS corpus, CATALOG/ACTIVE_INDEX, QA и неизменные source-bound решения |
| GitHub Actions | CI и ограниченная пакетная обработка Extractor, не сервер запросов ученика |
| Lovable | Инструмент UI и текущего deployment приложения, которое также содержит серверные функции |
| Supabase (сейчас Lovable Cloud) | Единые PostgreSQL, Auth, Storage, RLS, RPC и образовательные данные |
| OpenAI API | Опциональная помощь через серверный gateway |

DEC-20: Cloud Run/Cloud Shell не штатные, GCP billing не восстанавливать. GitHub main, код Lovable editor, deployed SHA и состояние реальной БД — разные доказательства.

## Основные пользовательские сценарии (реальный код)

- Ученик: /student → цель/маршрут /student/path → опциональные /student/diagnostic, /student/calendar → **основной** /student/lesson/$lessonId → результат/аналитика; дополнительно темы, материалы, сообщество и помощник.
- Преподаватель: /teacher → /teacher/students → /teacher/students/$studentId → просмотр урока linked student, заметки и рекомендации. /teacher/lessons сейчас ошибочно ссылается на legacy /lesson/$lessonId; /teacher/plans, /diagnostic, /assistant — StubPage.
- Администратор: /admin/content/upload (источник → job → review) и /admin/import (PCS/CSV/другие адаптеры), topics/programs/objectives, materials, community и sources; публикация только после прав/редакции. /admin/routes — диагностический экран разработчика, не образовательная диагностика.
- Общие точки: /auth, /onboarding, /material/$materialId, /api/ext02-batch. Legacy /lesson/$lessonId использует oge-mvp-data и oge-lesson.functions; не удалять до проверки исторических уроков и всех ссылок.

## Авторитетные файлы и границы записи

- src/lib/learning-path.functions.ts — маршрут и календарь; src/lib/lesson.functions.ts и lesson-completion.server.ts — основной урок/попытки/результат; src/lib/diagnostic.functions.ts — основной цикл диагностики.
- src/lib/teacher.functions.ts — учитель–ученик и назначения; src/lib/community-library.functions.ts — предложения; src/lib/content-catalog.functions.ts — каталог тем и утверждение.
- src/lib/extractor/*, src/routes/api/ext02-batch.ts, src/lib/admin-book-import.functions.ts — проверка и приём извлечённых единиц; Python находится исключительно в private repo.
- src/lib/pcs/* — существующий PCS-импорт, **не** полный PCS v2 в production. Published materials, PCS и проверяемые tasks пока нельзя смешивать как одну сущность.
- src/integrations/supabase/* — DB client, Auth и RLS; src/integrations/lovable/index.ts — Lovable OAuth integration, учитывать при потенциальном переносе базы.
- supabase/migrations и drizzle/migrations **обе** содержат исторические миграции, журналы в рабочей БД раздельны. До решения единого release mechanism повторно не применять старый SQL.
- src/modules/* содержит преимущественно **исторические README-заготовки**, а не альтернативную активную реализацию. Они не определяют реальное расположение кода и не создают новые runtime modules.

## Статус и безопасность

Эта карта основана на коде main, а не на живом user E2E. Имеется подтверждённый риск раскрытия столбцов correct_answer/explanation через действующие PostgreSQL GRANT/RLS; DAT-04/06 и реальный запуск EXT-02 остаются блокерами. Любое архивирование старых oge-* runtime, миграций или workflow требует проверки всех callers и регрессии истории.

Для технических операций читать [README](README.md), [AGENTS](AGENTS.md) и пять внутренних канонических документов из приватного репозитория. Не переносить в public приватный корпус, ответы или содержимое приватных документов.
