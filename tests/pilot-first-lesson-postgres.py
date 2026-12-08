import subprocess, os
socket=os.environ['PATHY_TEST_PG_SOCKET']
port=os.environ['PATHY_TEST_PG_PORT']
database=os.environ['PATHY_TEST_PG_DATABASE']
psql=os.environ['PATHY_TEST_PSQL']
if not socket.startswith('/tmp/') or not database.startswith('pathy_test_'):
 raise SystemExit('Requires isolated /tmp socket and empty pathy_test_ database')
c=[psql,'-X','-qAt','-v','ON_ERROR_STOP=1','-h',socket,'-p',port,'-d',database]
def run(args,ok=True):
 r=subprocess.run(c+args,text=True,capture_output=True)
 if ok and r.returncode: raise RuntimeError(r.stderr[-1500:])
 return r
assert run(['-c','SELECT inet_server_addr() IS NULL']).stdout.strip() == 't'
t='cae9f1bd-11c0-413b-8df4-dc932d86a9e9';e='eb63f15b-f05d-402b-8007-61a90bb9cee9';m='732e8911-ee6f-440a-a334-47811427c84c';k='7555fbec-be84-49c4-a61d-7cd4bc6b9804';o='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';other='cccccccc-cccc-4ccc-8ccc-cccccccccccc';s='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
run(['-c',f"""CREATE TABLE topics(id uuid primary key,subject_id uuid,is_public bool); CREATE TABLE curriculum_topic_meta(topic_id uuid primary key,review_status text); CREATE TABLE learning_objectives(id uuid primary key,topic_id uuid,status text,is_public bool,title text,pcs_key text,version int); CREATE TABLE materials(id uuid primary key,topic_id uuid,subject_id uuid,status text,is_public bool); CREATE TABLE material_topic_links(material_id uuid,topic_id uuid,link_type text,link_source text,PRIMARY KEY(material_id,topic_id)); CREATE TABLE tasks(id uuid primary key,topic_id uuid,subject_id uuid,is_published bool,learning_objective_id uuid,exam_task_number int); CREATE TABLE lessons(id uuid,learning_path_item_id uuid); INSERT INTO topics VALUES('{t}','{s}',true); INSERT INTO curriculum_topic_meta VALUES('{t}','approved'); INSERT INTO materials VALUES('{m}','{e}','{s}','published',true); INSERT INTO tasks VALUES('{k}','{e}','{s}',true,NULL,9); INSERT INTO learning_objectives VALUES('{o}','{t}','draft',true,'pilot',NULL,1),('{other}','{t}','published',true,'pilot',NULL,1);"""])
p=['-v',f'pilot_objective_id={o}','-f','scripts/pilot-first-lesson-assignment.sql']
assert run(p,False).returncode
run(['-c',f"UPDATE learning_objectives SET status='published' WHERE id='{o}'"])
assert run(p,False).returncode
run(['-c',f"INSERT INTO material_topic_links VALUES('{m}','{t}','explains','explicit_admin')"])
run(p);run(p)
assert run(['-c',f"SELECT learning_objective_id,topic_id FROM tasks WHERE id='{k}'"]).stdout.strip()==f'{o}|{e}'
run(['-c',f"UPDATE tasks SET learning_objective_id='{other}' WHERE id='{k}'"])
assert run(p,False).returncode
assert run(['-c',f"SELECT learning_objective_id,topic_id FROM tasks WHERE id='{k}'"]).stdout.strip()==f'{other}|{e}'
run(['-f','scripts/pilot-first-lesson-preflight.sql'])
print('Isolated PostgreSQL: unavailable objective/link block; verified association succeeds and repeats; conflicting objective preserved; preflight read-only passes')
