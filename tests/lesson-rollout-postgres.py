"""Compare current and PR #37 insert/retry semantics on isolated PostgreSQL."""
import concurrent.futures, os, subprocess
from pathlib import Path
socket=os.environ['PATHY_TEST_PG_SOCKET'];port=os.environ['PATHY_TEST_PG_PORT'];db=os.environ['PATHY_TEST_PG_DATABASE'];psql=os.environ['PATHY_TEST_PSQL']
if not socket.startswith('/tmp/') or not db.startswith('pathy_test_'):
 raise SystemExit('Requires a disposable pathy_test_ DB on a /tmp socket')
base=[psql,'-X','-qAt','-v','ON_ERROR_STOP=1','-h',socket,'-p',port,'-d',db]
def query(sql,check=True):
 r=subprocess.run(base+['-c',sql],capture_output=True,text=True)
 if check and r.returncode: raise RuntimeError(r.stderr[:500])
 return r
assert query('SELECT inet_server_addr() IS NULL').stdout.strip()=='t'
query("""CREATE TABLE lessons(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,learning_path_item_id uuid,status text);
CREATE TABLE lesson_results(lesson_id uuid,score int); CREATE TABLE path_items(id uuid primary key);""")
migration=Path('supabase/migrations/20261208070057_dat01_unique_path_item_lesson.sql').read_text()
query('BEGIN; '+migration+' COMMIT;')
u='00000000-0000-4000-8000-000000000001'
def item(n): return f'10000000-0000-4000-8000-{n:012d}'
def insert(n): return f"INSERT INTO lessons(user_id,learning_path_item_id,status) VALUES ('{u}','{item(n)}','planned') RETURNING id"
def attempt(n,mode):
 r=query(f"SELECT count(*) FROM lessons WHERE user_id='{u}' AND learning_path_item_id='{item(n)}'; SELECT pg_sleep(0.6); {insert(n)}",False)
 lines=r.stdout.strip().splitlines()
 if r.returncode:
  assert 'duplicate key' in r.stderr
  if mode=='old': return 'conflict'
  return query(f"SELECT id FROM lessons WHERE user_id='{u}' AND learning_path_item_id='{item(n)}'").stdout.strip()
 return lines[-1]
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex: old=list(ex.map(lambda _:attempt(1,'old'),range(2)))
assert old.count('conflict')==1
assert query(f"SELECT count(*) FROM lessons WHERE learning_path_item_id='{item(1)}'").stdout.strip()=='1'
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex: new=list(ex.map(lambda _:attempt(2,'new'),range(2)))
assert new[0]==new[1] and new[0]!='conflict'
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
 mixed=list(ex.map(lambda mode:attempt(3,mode),['old','new']))
assert mixed[1] != 'conflict' and query(f"SELECT count(*) FROM lessons WHERE learning_path_item_id='{item(3)}'").stdout.strip()=='1'
query(f"INSERT INTO lessons(user_id,learning_path_item_id,status) VALUES('{u}','{item(4)}','completed'); INSERT INTO lesson_results SELECT id,42 FROM lessons WHERE learning_path_item_id='{item(4)}'")
assert query(insert(4),False).returncode
assert query(f"SELECT status,score FROM lessons JOIN lesson_results ON lesson_id=id WHERE learning_path_item_id='{item(4)}'").stdout.strip()=='completed|42'
# The old path generator commits path items before a bulk lesson insert.
query(f"INSERT INTO path_items VALUES('{item(4)}'),('{item(5)}')")
r=query(f"INSERT INTO lessons(user_id,learning_path_item_id,status) VALUES('{u}','{item(4)}','planned'),('{u}','{item(5)}','planned')",False)
assert r.returncode and 'duplicate key' in r.stderr
assert query(f"SELECT count(*) FROM path_items WHERE id IN ('{item(4)}','{item(5)}')").stdout.strip()=='2'
assert query(f"SELECT count(*) FROM lessons WHERE learning_path_item_id='{item(5)}'").stdout.strip()=='0'
print('PostgreSQL: old loser errors; new/mixed preserve uniqueness; old batch can leave committed path items; completed history unchanged')
