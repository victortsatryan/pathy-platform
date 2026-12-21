"""Exercise the read-only gate against synthetic objects in a disposable local DB."""
import os
from pathlib import Path
import subprocess
import tempfile

socket=os.environ['PATHY_TEST_PG_SOCKET']; port=os.environ['PATHY_TEST_PG_PORT']; db=os.environ['PATHY_TEST_PG_DATABASE']; psql=os.environ['PATHY_TEST_PSQL']
if not socket.startswith('/tmp/') or not db.startswith('pathy_test_'):
    raise SystemExit('Only a disposable pathy_test_ database on a /tmp Unix socket is permitted')
base=[psql,'-X','-h',socket,'-p',port,'-d',db,'-At','-v','ON_ERROR_STOP=1','-c']
def sql(statement):
    out=subprocess.run(base+[statement],capture_output=True,text=True)
    if out.returncode: raise RuntimeError(out.stderr)
    return out.stdout.strip()
assert sql('SELECT inet_server_addr() IS NULL')=='t'
# This schema and journal are synthetic local fixtures; no real migration SQL is run.
sql('''DO $$ BEGIN
IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE SCHEMA supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations(version text PRIMARY KEY);
CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT NULL::uuid$$;
CREATE FUNCTION public.has_role() RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
CREATE TABLE tasks(id int,correct_answer text,explanation text,is_published bool);
CREATE TABLE lessons(id int,user_id int,status text,learning_path_item_id int); CREATE TABLE lesson_tasks(lesson_id int,task_id int);
CREATE TABLE lesson_results(lesson_id int); CREATE TABLE task_attempts(lesson_id int,task_id int,correct_answer text);
CREATE TABLE student_topic_progress(student_profile_id int,topic_id int); CREATE TABLE diagnostic_sessions(id int);
CREATE TABLE diagnostic_answers(diagnostic_session_id int);
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY; CREATE POLICY fixture ON tasks USING (false);
ALTER TABLE lessons ENABLE ROW LEVEL SECURITY; CREATE POLICY fixture ON lessons USING (false);
ALTER TABLE lesson_tasks ENABLE ROW LEVEL SECURITY; CREATE POLICY fixture ON lesson_tasks USING (false);
ALTER TABLE task_attempts ENABLE ROW LEVEL SECURITY; CREATE POLICY fixture ON task_attempts USING (false);
ALTER TABLE student_topic_progress ENABLE ROW LEVEL SECURITY; CREATE POLICY fixture ON student_topic_progress USING (false);''')
history=['20261104120000','20261107180000','20261107230000','20261107233000','20261108002000','20261108004000','20261108005000','20261108005500','20261118060054']
target='20261118131500'
intermediate='20261118100000'
for version in [*history,intermediate]: sql(f"INSERT INTO supabase_migrations.schema_migrations VALUES ('{version}')")
env={**os.environ,'PGHOST':socket,'PGPORT':port,'PGDATABASE':db,'PGUSER':os.environ.get('USER','agent'),'PGSSLMODE':'disable'}
with tempfile.TemporaryDirectory(prefix='pathy-dat06-fixture-') as directory:
    for version in [*history,intermediate,target]: Path(directory,f'{version}_fixture.sql').write_text('-- never executed\n')
    def gate(): return subprocess.run(['python3','scripts/dat06_migration_gate.py','--target',target,'--migrations',directory,'--psql',psql],env=env,capture_output=True,text=True)
    before=sql('SELECT string_agg(version,\',\' ORDER BY version) FROM supabase_migrations.schema_migrations')
    for _ in range(2):
        p=gate(); assert p.returncode==0,(p.stdout,p.stderr)
    assert sql('SELECT string_agg(version,\',\' ORDER BY version) FROM supabase_migrations.schema_migrations')==before
    invalid=subprocess.run(['python3','scripts/dat06_migration_gate.py','--target','not-a-version','--migrations',directory,'--psql',psql],env=env,capture_output=True,text=True)
    assert invalid.returncode and 'Недопустимая' in invalid.stderr
    missing_env={k:v for k,v in env.items() if k!='PGHOST'}
    unavailable=subprocess.run(['python3','scripts/dat06_migration_gate.py','--target',target,'--migrations',directory,'--psql',psql],env=missing_env,capture_output=True,text=True)
    assert unavailable.returncode and 'Нет параметров' in unavailable.stderr
    sql("DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='pathy_dat06_fixture_noread') THEN CREATE ROLE pathy_dat06_fixture_noread LOGIN; END IF; END $$")
    limited_env={**env,'PGUSER':'pathy_dat06_fixture_noread'}
    denied=subprocess.run(['python3','scripts/dat06_migration_gate.py','--target',target,'--migrations',directory,'--psql',psql],env=limited_env,capture_output=True,text=True)
    assert denied.returncode and 'Недостаточно прав' in denied.stderr,denied.stderr
    sql(f"DELETE FROM supabase_migrations.schema_migrations WHERE version='{history[2]}'")
    p=gate(); assert p.returncode and history[2] in p.stderr,p.stderr
    sql(f"INSERT INTO supabase_migrations.schema_migrations VALUES ('{history[2]}')")
    sql(f"DELETE FROM supabase_migrations.schema_migrations WHERE version='{intermediate}'")
    p=gate(); assert p.returncode and intermediate in p.stderr and 'Перед целевой' in p.stderr,p.stderr
    sql(f"INSERT INTO supabase_migrations.schema_migrations VALUES ('{intermediate}')")
    sql('ALTER TABLE tasks DROP COLUMN explanation')
    p=gate(); assert p.returncode and 'tasks.explanation' in p.stderr,p.stderr
    sql('ALTER TABLE tasks ADD COLUMN explanation text')
    sql('ALTER TABLE lessons DISABLE ROW LEVEL SECURITY')
    p=gate(); assert p.returncode and 'lessons' in p.stderr and 'RLS' in p.stderr,p.stderr
    sql('ALTER TABLE lessons ENABLE ROW LEVEL SECURITY')
    sql(f"INSERT INTO supabase_migrations.schema_migrations VALUES ('{target}')")
    p=gate(); assert p.returncode and 'уже зарегистрирована' in p.stderr,p.stderr
    sql(f"DELETE FROM supabase_migrations.schema_migrations WHERE version='{target}'")
    sql("INSERT INTO supabase_migrations.schema_migrations VALUES ('20261110111111')")
    p=gate(); assert p.returncode and '20261110111111' in p.stderr,p.stderr
    sql("DELETE FROM supabase_migrations.schema_migrations WHERE version='20261110111111'")
    p=gate(); assert p.returncode==0,(p.stdout,p.stderr)
    attempted=subprocess.run(base+["BEGIN READ ONLY; INSERT INTO supabase_migrations.schema_migrations VALUES ('20261110111111'); COMMIT"],capture_output=True,text=True)
    assert attempted.returncode and 'read-only' in attempted.stderr.lower()
    assert sql('SELECT string_agg(version,\',\' ORDER BY version) FROM supabase_migrations.schema_migrations')==before
# Exercise the pinned-target evaluator against an actual READ ONLY snapshot.
# The baseline digest is patched in this test process only; production has no override.
import hashlib, importlib.util, json
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('gate',Path('scripts/dat06_migration_gate.py'))
gate=importlib.util.module_from_spec(spec);spec.loader.exec_module(gate)
sql("DELETE FROM supabase_migrations.schema_migrations")
versions=[f'20250101{i:06d}' for i in range(51)]
for v in versions: sql(f"INSERT INTO supabase_migrations.schema_migrations VALUES ('{v}')")
def snapshot(): return json.loads(next(line for line in sql(gate.SQL).splitlines() if line.startswith('{')))
baseline=hashlib.md5(','.join(versions).encode('ascii'),usedforsecurity=False).hexdigest()
# Dedicated metadata/journal role needs full visibility of only lesson path IDs,
# not permission to read task answer columns. RLS-filtered visibility must fail.
sql("DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='pathy_dat06_readonly_full') THEN CREATE ROLE pathy_dat06_readonly_full LOGIN BYPASSRLS; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='pathy_dat06_readonly_filtered') THEN CREATE ROLE pathy_dat06_readonly_filtered LOGIN; END IF; END $$")
sql("GRANT USAGE ON SCHEMA supabase_migrations TO pathy_dat06_readonly_full,pathy_dat06_readonly_filtered; GRANT SELECT ON supabase_migrations.schema_migrations TO pathy_dat06_readonly_full,pathy_dat06_readonly_filtered; GRANT SELECT(learning_path_item_id) ON lessons TO pathy_dat06_readonly_full,pathy_dat06_readonly_filtered")
def snapshot_as(role):
    r=subprocess.run(base+[gate.SQL],env={**env,'PGUSER':role},capture_output=True,text=True)
    if r.returncode: raise RuntimeError(r.stderr)
    return json.loads(next(line for line in r.stdout.splitlines() if line.startswith('{')))
with patch.object(gate,'PILOT_JOURNAL_MD5',baseline):
    assert gate.evaluate([gate.PILOT_TARGET],snapshot(),gate.PILOT_TARGET).startswith('OK')
    assert gate.evaluate([gate.PILOT_TARGET],snapshot_as('pathy_dat06_readonly_full'),gate.PILOT_TARGET).startswith('OK')
    assert subprocess.run(base+['SELECT correct_answer FROM tasks'],env={**env,'PGUSER':'pathy_dat06_readonly_full'},capture_output=True,text=True).returncode
    try:
        gate.evaluate([gate.PILOT_TARGET],snapshot_as('pathy_dat06_readonly_filtered'),gate.PILOT_TARGET)
        raise AssertionError('RLS-filtered lesson visibility was accepted')
    except gate.GateError: pass
    sql("ALTER TABLE lessons DISABLE ROW LEVEL SECURITY")
    try:
        gate.evaluate([gate.PILOT_TARGET],snapshot(),gate.PILOT_TARGET)
        raise AssertionError('RLS drift was accepted')
    except gate.GateError: pass
    sql("ALTER TABLE lessons ENABLE ROW LEVEL SECURITY")
    sql("GRANT SELECT(correct_answer) ON tasks TO authenticated")
    try:
        gate.evaluate([gate.PILOT_TARGET],snapshot(),gate.PILOT_TARGET)
        raise AssertionError('Answer-key grant was accepted')
    except gate.GateError: pass
    sql("REVOKE SELECT(correct_answer) ON tasks FROM authenticated")
    sql("INSERT INTO lessons(id,user_id,status,learning_path_item_id) VALUES(1,1,'planned',5),(2,1,'planned',5)")
    try:
        gate.evaluate([gate.PILOT_TARGET],snapshot(),gate.PILOT_TARGET)
        raise AssertionError('Duplicate path items were accepted')
    except gate.GateError: pass
    sql("DELETE FROM lessons")
    sql("INSERT INTO supabase_migrations.schema_migrations VALUES ('20250101999999')")
    try:
        gate.evaluate([gate.PILOT_TARGET],snapshot(),gate.PILOT_TARGET)
        raise AssertionError('Changed journal was accepted')
    except gate.GateError: pass
    sql("DELETE FROM supabase_migrations.schema_migrations WHERE version='20250101999999'")
    assert gate.evaluate([gate.PILOT_TARGET],snapshot(),gate.PILOT_TARGET).startswith('OK')
print('PostgreSQL synthetic fixture: repeat read-only, partial execution, schema/RLS drift, already-applied target, unknown version and recovery passed')
