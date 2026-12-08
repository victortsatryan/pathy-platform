"""Synthetic release/rollback checks in an empty local pathy_test_ database."""
import os, subprocess
from concurrent.futures import ThreadPoolExecutor
socket=os.environ['PATHY_TEST_PG_SOCKET']; port=os.environ['PATHY_TEST_PG_PORT']
database=os.environ['PATHY_TEST_PG_DATABASE']; psql=os.environ['PATHY_TEST_PSQL']
if not socket.startswith('/tmp/') or not database.startswith('pathy_test_'):
 raise SystemExit('Requires isolated /tmp socket and empty pathy_test_ database')
c=[psql,'-X','-qAt','-v','ON_ERROR_STOP=1','-h',socket,'-p',port,'-d',database]
def run(args,ok=True):
 r=subprocess.run(c+args,text=True,capture_output=True)
 if ok and r.returncode: raise RuntimeError(r.stderr[-1500:])
 return r
assert run(['-c','SELECT inet_server_addr() IS NULL']).stdout.strip()=='t'
t='cae9f1bd-11c0-413b-8df4-dc932d86a9e9'; e='eb63f15b-f05d-402b-8007-61a90bb9cee9'; m='732e8911-ee6f-440a-a334-47811427c84c'; k='7555fbec-be84-49c4-a61d-7cd4bc6b9804'; o='6da98437-abb6-453a-9d92-f142a4da5218'; other='cccccccc-cccc-4ccc-8ccc-cccccccccccc'; s='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; admin='dddddddd-dddd-4ddd-8ddd-dddddddddddd'
run(['-c',f"""CREATE TABLE user_roles(user_id uuid,role text); INSERT INTO user_roles VALUES('{admin}','admin');
CREATE TABLE topics(id uuid primary key,subject_id uuid,is_public bool); CREATE TABLE curriculum_topic_meta(topic_id uuid primary key,review_status text);
CREATE TABLE learning_objectives(id uuid primary key,topic_id uuid,status text,is_public bool,title text,description text,theory text,algorithm text,pcs_key text,pcs_version text,version int,source_json jsonb,created_by uuid);
CREATE TABLE materials(id uuid primary key,topic_id uuid,subject_id uuid,status text,is_public bool,learning_objective_id uuid);
CREATE TABLE material_topic_links(material_id uuid,topic_id uuid,link_type text,link_source text,linked_by uuid,PRIMARY KEY(material_id,topic_id));
CREATE TABLE tasks(id uuid primary key,topic_id uuid,subject_id uuid,is_published bool,learning_objective_id uuid,exam_task_number int);
CREATE TABLE lessons(id uuid,learning_path_item_id uuid,learning_objective_id uuid); CREATE TABLE content_candidates(learning_objective_id uuid); CREATE TABLE task_attempts(task_id uuid,learning_objective_id uuid); CREATE TABLE lesson_tasks(task_id uuid); CREATE TABLE lesson_materials(material_id uuid); CREATE TABLE learning_path_items(learning_objective_id uuid);
CREATE TABLE lo_examples(learning_objective_id uuid); CREATE TABLE task_patterns(learning_objective_id uuid); CREATE TABLE lo_sources(learning_objective_id uuid); CREATE TABLE lo_diagnostic_settings(learning_objective_id uuid);
INSERT INTO topics VALUES('{t}','{s}',true); INSERT INTO curriculum_topic_meta VALUES('{t}','approved');
INSERT INTO materials VALUES('{m}','{e}','{s}','published',true,NULL); INSERT INTO tasks VALUES('{k}','{e}','{s}',true,NULL,9);"""])
p=['-v',f'pilot_actor_id={admin}','-f','scripts/pilot-first-lesson-assignment.sql']
assert run(['-v',f'pilot_actor_id={other}','-f','scripts/pilot-first-lesson-assignment.sql'],False).returncode # non-admin
assert run(p,False).returncode # link not yet created
assert run(['-c','SELECT count(*) FROM learning_objectives']).stdout.strip()=='0'
run(['-c',f"INSERT INTO material_topic_links VALUES('{m}','{t}','explains','explicit_admin','{admin}')"])
partial_rollback=['-v',f'pilot_actor_id={admin}','-v','pilot_link_was_absent=yes','-f','scripts/pilot-first-lesson-rollback.sql']
run(partial_rollback)
assert run(['-c','SELECT count(*) FROM material_topic_links']).stdout.strip()=='0'
run(['-c',f"INSERT INTO material_topic_links VALUES('{m}','{t}','explains','explicit_admin','{admin}')"])
with ThreadPoolExecutor(max_workers=2) as pool:
 assert all(r.returncode==0 for r in pool.map(lambda _:run(p,False),range(2)))
run(p)
assert run(['-c',f"SELECT count(*) FROM learning_objectives WHERE id='{o}' AND topic_id='{t}' AND status='published' AND is_public"]).stdout.strip()=='1'
assert run(['-c',f"SELECT learning_objective_id,topic_id FROM tasks WHERE id='{k}'"]).stdout.strip()==f'{o}|{e}'
run(['-c',f"UPDATE tasks SET learning_objective_id='{other}' WHERE id='{k}'"])
assert run(p,False).returncode
assert run(['-c',f"SELECT learning_objective_id,topic_id FROM tasks WHERE id='{k}'"]).stdout.strip()==f'{other}|{e}'
run(['-c',f"UPDATE tasks SET learning_objective_id='{o}' WHERE id='{k}'; INSERT INTO task_attempts VALUES('{k}','{o}')"])
rollback=['-v',f'pilot_actor_id={admin}','-v','pilot_link_was_absent=yes','-f','scripts/pilot-first-lesson-rollback.sql']
assert run(rollback,False).returncode # preserve used history
assert run(['-c',f"SELECT count(*) FROM task_attempts WHERE task_id='{k}'"]).stdout.strip()=='1'
run(['-c','DELETE FROM task_attempts']) # isolated synthetic record only
run(['-c',f"INSERT INTO lessons VALUES(NULL,NULL,'{o}')"])
assert run(rollback,False).returncode # a lesson references the objective
run(['-c','DELETE FROM lessons']) # isolated synthetic record only
run(['-c',f"INSERT INTO content_candidates VALUES('{o}')"])
assert run(rollback,False).returncode # a candidate references the objective
run(['-c','DELETE FROM content_candidates']) # isolated synthetic record only
assert run(['-v',f'pilot_actor_id={admin}','-v','pilot_link_was_absent=no','-f','scripts/pilot-first-lesson-rollback.sql'],False).returncode
run(rollback)
assert run(['-c',f"SELECT (learning_objective_id IS NULL),topic_id FROM tasks WHERE id='{k}'"]).stdout.strip()==f't|{e}'
assert run(['-c',f"SELECT status,is_public FROM learning_objectives WHERE id='{o}'"]).stdout.strip()=='archived|f'
assert run(['-c','SELECT count(*) FROM material_topic_links']).stdout.strip()=='0'
assert run(p,False).returncode # archived objective is never silently republished
run(['-f','scripts/pilot-first-lesson-preflight.sql'])
print('PostgreSQL: link precondition, one objective, retry, conflict, use-blocked rollback and safe archive passed')
