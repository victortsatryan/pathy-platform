# Pathy · блок 8 — пароль и Google OAuth
Дата: 30 ноября 2026 г.

## Объём внедрения
- Обновлён публичный /auth на русском и английском: вход с паролем, регистрация, кнопка Google OAuth, восстановление пароля и запасной вход по email-ссылке.
- Вход и регистрация используют штатные методы Supabase Auth (signInWithPassword, signUp). OAuth запускается signInWithOAuth(provider: google).
- Существующим пользователям без пароля доступна установка пароля через resetPasswordForEmail и updateUser после проверенной recovery-сессии.
- Callback продолжает маршрутизировать по реальным ролям user_roles. Параметр intent не даёт прав; возвратные URL ограничены безопасными внутренними маршрутами.
- Сохранён старый email-link способ только для уже существующих пользователей (shouldCreateUser: false), чтобы не оставлять их без доступа.
- Добавлены тесты и адаптивные состояния Stone & Ochre.

## Неизвестные настройки Pathy Supabase
- В репозитории Pathy указан проект ref kxqjfdbmhrotgmtzjdir, но через подключённый Supabase MCP доступен только другой проект dar-os; изменения в нём не выполнялись.
- Google OAuth нельзя объявить работающим без подтверждения: Google OAuth Client ID и Secret, включённый провайдер Google в Supabase Auth, разрешённый callback Google к проекту Supabase.
- Разрешённые URL для перенаправления в Supabase Auth должны включать используемые preview и production callback URL. Не размещать OAuth secret в клиентском коде или GitHub.
- В hosted Supabase подтверждение email при регистрации обычно включено. Для регистрации сразу по паролю без письма нужно отдельно сверить и изменить Auth > Providers > Email > Confirm email (решение владельца о security компромиссе). Код честно обрабатывает случай, когда Supabase вернул user без session.

## Приёмка
- GitHub Actions: Vitest, PGlite, TanStack routes, TypeScript, build.
- tests/auth-stage8.test.ts: безопасность редиректов, доступность методов, отсутствие выдачи прав по намерению, password recovery только с user session.
- Полный вход с паролем и Google требует браузерного smoke-test под тестовой учётной записью в Lovable Preview; статическая сборка не доказывает конфигурацию Auth.
- После CI объединить с main и сверить commit SHA через Lovable; не публиковать production и не менять Supabase без проверки целевого проекта.

## Технические зависимости
- Справка Supabase: https://supabase.com/docs/guides/auth/passwords
- Google: https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- Redirect URLs: https://supabase.com/docs/guides/auth/redirect-urls
- Recovery: https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail