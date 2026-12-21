#!/usr/bin/env python3
"""Read-only preflight for one repository migration; never repairs or applies SQL."""
from __future__ import annotations
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

HISTORICAL = frozenset(("20261104120000", "20261107180000", "20261107230000", "20261107233000", "20261108002000", "20261108004000", "20261108005000", "20261108005500", "20261118060054"))
REQUIRED_COLUMNS = frozenset(("tasks.id", "tasks.correct_answer", "tasks.explanation", "tasks.is_published", "lessons.id", "lessons.user_id", "lessons.status", "lesson_tasks.lesson_id", "lesson_tasks.task_id", "lesson_results.lesson_id", "task_attempts.lesson_id", "task_attempts.task_id", "task_attempts.correct_answer", "student_topic_progress.student_profile_id", "student_topic_progress.topic_id", "diagnostic_sessions.id", "diagnostic_answers.diagnostic_session_id"))
PILOT_TARGET = '20261208070057'
PILOT_JOURNAL_COUNT = 51
PILOT_JOURNAL_MD5 = '57b6bf05622fe885f715bc56fe910e4d'
RLS_TABLES = frozenset(('tasks', 'lessons', 'lesson_tasks', 'task_attempts', 'student_topic_progress'))
SQL = r"""BEGIN TRANSACTION READ ONLY;
SELECT json_build_object(
 'readonly', current_setting('transaction_read_only'),
 'journal', COALESCE((SELECT json_agg(version::text ORDER BY version::text) FROM supabase_migrations.schema_migrations), '[]'::json),
 'columns', COALESCE((SELECT json_agg(c.relname || '.' || a.attname ORDER BY c.relname,a.attname) FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid=a.attrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('tasks','lessons','lesson_tasks','lesson_results','task_attempts','student_topic_progress','diagnostic_sessions','diagnostic_answers') AND a.attnum>0 AND NOT a.attisdropped), '[]'::json),
 'rls', COALESCE((SELECT json_object_agg(c.relname,c.relrowsecurity) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('tasks','lessons','lesson_tasks','task_attempts','student_topic_progress')), '{}'::json),
 'policies', COALESCE((SELECT json_object_agg(tablename,n) FROM (SELECT tablename,count(*) AS n FROM pg_catalog.pg_policies WHERE schemaname='public' AND cmd IN ('SELECT','ALL') AND tablename IN ('tasks','lessons','lesson_tasks','task_attempts','student_topic_progress') GROUP BY tablename) p), '{}'::json),
 'has_role', EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='has_role'),
 'auth_uid', EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='auth' AND p.proname='uid'),
 'path_item_column', EXISTS(SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid='public.lessons'::regclass AND attname='learning_path_item_id' AND attnum>0 AND NOT attisdropped),
 'full_lesson_visibility', NOT pg_catalog.row_security_active('public.lessons'::regclass),
 'duplicate_path_items', EXISTS(SELECT 1 FROM public.lessons WHERE learning_path_item_id IS NOT NULL GROUP BY learning_path_item_id HAVING count(*)>1),
 'lesson_unique_index', (to_regclass('public.lessons_one_per_path_item') IS NOT NULL) OR EXISTS(SELECT 1 FROM pg_catalog.pg_index i WHERE i.indrelid='public.lessons'::regclass AND i.indisunique AND (SELECT attnum FROM pg_catalog.pg_attribute WHERE attrelid='public.lessons'::regclass AND attname='learning_path_item_id')=ANY(i.indkey)),
 'authenticated_lesson_insert', has_table_privilege('authenticated','public.lessons','INSERT') OR has_any_column_privilege('authenticated','public.lessons','INSERT'),
 'client_answer_access', EXISTS(SELECT 1 FROM (VALUES ('anon'),('authenticated')) AS r(role_name) WHERE
   CASE WHEN EXISTS(SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid='public.tasks'::regclass AND attname='correct_answer' AND attnum>0 AND NOT attisdropped) THEN has_column_privilege(r.role_name,'public.tasks','correct_answer','SELECT') ELSE false END OR
   CASE WHEN EXISTS(SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid='public.tasks'::regclass AND attname='explanation' AND attnum>0 AND NOT attisdropped) THEN has_column_privilege(r.role_name,'public.tasks','explanation','SELECT') ELSE false END OR
   CASE WHEN EXISTS(SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid='public.task_attempts'::regclass AND attname='correct_answer' AND attnum>0 AND NOT attisdropped) THEN has_column_privilege(r.role_name,'public.task_attempts','correct_answer','SELECT') ELSE false END)
)::text;
COMMIT;"""

class GateError(Exception):
    pass


def repository_versions(directory: Path) -> list[str]:
    if not directory.is_dir():
        raise GateError('Каталог миграций недоступен')
    paths = sorted(directory.glob('*.sql'))
    if not paths:
        raise GateError('В репозитории нет миграций')
    versions = []
    for path in paths:
        match = re.fullmatch(r'(\d{14})_.+\.sql', path.name)
        if not match:
            raise GateError(f'Недопустимое имя файла: {path.name}')
        versions.append(match.group(1))
    if len(versions) != len(set(versions)):
        raise GateError('В репозитории есть повторяющиеся версии миграций')
    return sorted(versions)


def evaluate(repo: list[str], snapshot: dict, target: str) -> str:
    if snapshot.get('readonly') != 'on':
        raise GateError('Снимок получен вне транзакции READ ONLY')
    journal = snapshot.get('journal')
    columns = snapshot.get('columns')
    if not isinstance(journal, list) or any(not isinstance(v, str) or not re.fullmatch(r'\d{14}', v) for v in journal):
        raise GateError('Некорректные версии в журнале')
    if len(set(journal)) != len(journal):
        raise GateError('Повторяющиеся версии в журнале')
    if not isinstance(columns, list) or any(not isinstance(c, str) for c in columns):
        raise GateError('Не удалось проверить объекты схемы')
    missing_columns = REQUIRED_COLUMNS.difference(columns)
    if missing_columns:
        raise GateError('Критические столбцы отсутствуют или недоступны: ' + ', '.join(sorted(missing_columns)))
    rls, policies = snapshot.get('rls'), snapshot.get('policies')
    if not isinstance(rls, dict) or not isinstance(policies, dict):
        raise GateError('Не удалось проверить RLS и политики')
    unsafe = [t for t in sorted(RLS_TABLES) if rls.get(t) is not True or not isinstance(policies.get(t), int) or policies[t] < 1]
    if unsafe:
        raise GateError('Нет RLS или видимых политик SELECT/ALL для: ' + ', '.join(unsafe))
    if snapshot.get('has_role') is not True or snapshot.get('auth_uid') is not True:
        raise GateError('Не найдены функции ролей public.has_role/auth.uid')
    if target not in repo:
        raise GateError('Целевая версия отсутствует в репозитории: ' + target)
    if target == PILOT_TARGET:
        if snapshot.get('path_item_column') is not True:
            raise GateError('Не найден lessons.learning_path_item_id')
        if snapshot.get('full_lesson_visibility') is not True:
            raise GateError('RLS ограничивает проверку всех уроков; read-only роль не видит полную таблицу')
        if snapshot.get('duplicate_path_items') is not False:
            raise GateError('Есть дубли уроков по элементу маршрута или проверка недоступна')
        if snapshot.get('lesson_unique_index') is not False:
            raise GateError('Уникальный индекс элемента маршрута уже есть или проверка недоступна')
        if snapshot.get('authenticated_lesson_insert') is not False:
            raise GateError('Authenticated имеет INSERT lessons или проверка недоступна')
        if snapshot.get('client_answer_access') is not False:
            raise GateError('Клиенту доступны закрытые ответы или проверка недоступна')
        if target in journal:
            raise GateError('Целевая версия уже зарегистрирована; повторное применение запрещено: ' + target)
        if any(v > target for v in journal):
            raise GateError('Журнал содержит версии после целевой')
        # Matches CTO's SQL: md5(string_agg(version::text, ',' ORDER BY version)).
        ordered = ','.join(sorted(journal))
        fingerprint = hashlib.md5(ordered.encode('ascii'), usedforsecurity=False).hexdigest()
        if len(journal) != PILOT_JOURNAL_COUNT or fingerprint != PILOT_JOURNAL_MD5:
            raise GateError('Журнал target отличается от подтверждённого baseline 51 версии')
        return 'OK: baseline target, объекты и ограничения совпали; разрешение на выпуск отдельно'

    missing_files = HISTORICAL.difference(repo)
    if missing_files:
        raise GateError('Отсутствуют файлы известных исторических версий: ' + ', '.join(sorted(missing_files)))
    unknown = set(journal).difference(repo)
    if unknown:
        raise GateError('В журнале версии без файлов репозитория: ' + ', '.join(sorted(unknown)))
    missing_historical = HISTORICAL.difference(journal)
    if missing_historical:
        raise GateError('Исторические версии отсутствуют в журнале: ' + ', '.join(sorted(missing_historical)))
    if not journal:
        raise GateError('Пустой журнал: исходное состояние не подтверждено')
    gaps = [v for v in repo if v < target and v not in journal]
    if gaps:
        raise GateError('Перед целевой версией отсутствуют в журнале: ' + ', '.join(gaps))
    if target in journal:
        raise GateError('Целевая версия уже зарегистрирована; повторное применение запрещено: ' + target)
    later = sorted(v for v in journal if v > target)
    if later:
        raise GateError('Журнал содержит версии после целевой: ' + ', '.join(later))
    return 'OK: предшествующие версии зарегистрированы, базовые объекты найдены; разрешение на выпуск отдельно'


def validate_pilot_target(host: str, user: str) -> None:
    ref = 'qdqrruhjaxygyyucdagg'
    host = host.lower().rstrip('.')
    direct = host == f'db.{ref}.supabase.co'
    pooler = host.endswith('.pooler.supabase.com') and user.endswith('.' + ref)
    if not (direct or pooler):
        raise GateError('Read-only подключение не подтверждает target Supabase проекта Pathy')


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--target', required=True, help='одна 14-значная следующая версия из репозитория')
    parser.add_argument('--migrations', type=Path, default=Path(__file__).resolve().parents[1] / 'supabase/migrations')
    parser.add_argument('--psql', default='psql')
    args = parser.parse_args()
    try:
        if not re.fullmatch(r'\d{14}', args.target):
            raise GateError('Недопустимая целевая версия')
        versions = repository_versions(args.migrations)
        if not os.environ.get('PGHOST') or not os.environ.get('PGDATABASE') or not os.environ.get('PGUSER'):
            raise GateError('Нет параметров read-only подключения PGHOST, PGDATABASE и PGUSER')
        env = {k: os.environ[k] for k in ('PATH', 'HOME', 'PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGSSLMODE', 'PGSSLROOTCERT', 'PGCONNECT_TIMEOUT') if os.environ.get(k)}
        env['PGOPTIONS'] = '-c default_transaction_read_only=on'
        if args.target == PILOT_TARGET:
            validate_pilot_target(env['PGHOST'], env['PGUSER'])
        if not env['PGHOST'].startswith('/') and env.get('PGSSLMODE') != 'verify-full':
            raise GateError('Для сетевого подключения требуется PGSSLMODE=verify-full')
        proc = subprocess.run([args.psql, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', SQL], env=env, capture_output=True, text=True, timeout=30, check=False)
        if proc.returncode:
            error = proc.stderr.lower()
            if 'schema_migrations' in error and ('does not exist' in error or 'not exist' in error):
                raise GateError('Журнал supabase_migrations.schema_migrations отсутствует или недоступен')
            if 'permission denied' in error:
                raise GateError('Недостаточно прав read-only для журнала или схемы')
            raise GateError('Не удалось выполнить read-only запрос журнала и схемы')
        try:
            snapshot = json.loads(proc.stdout.strip())
        except (ValueError, TypeError) as exc:
            raise GateError('Некорректный ответ read-only проверки') from exc
        print(evaluate(versions, snapshot, args.target))
        return 0
    except (GateError, OSError, subprocess.TimeoutExpired) as exc:
        print('BLOCK: ' + str(exc), file=sys.stderr)
        return 1

if __name__ == '__main__':
    sys.exit(main())
