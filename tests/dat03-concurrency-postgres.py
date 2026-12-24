"""DAT-03.5: run the same synthetic schema in disposable real PostgreSQL.
No connection strings, production credentials, or private content."""
import concurrent.futures as cf
import glob
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[1]
src=(ROOT/"tests/extractor-dat03-history.test.ts").read_text()
ids=dict(re.findall(r'const (\w+) = "([0-9a-f-]{36})";',src))
ddl=re.search(r'await db\.exec\(\x60([\s\S]+?)\x60\);',src).group(1)
ddl=re.sub(r'\$\{(\w+)\}',lambda m:ids[m.group(1)],ddl)
def literal(prefix):
    return json.loads(re.search(r'await db\.exec\(("(?:[^"\\]|\\.)*")\);',src[src.index('await db.exec("'+prefix):]).group(1))
companions=literal("CREATE TABLE public.materials")
history=literal("ALTER TABLE public.lesson_materials")
bins=sorted(glob.glob("/usr/lib/postgresql/*/bin/initdb"),key=lambda x:int(Path(x).parts[-3]),reverse=True)
assert bins, "PostgreSQL server binaries required"
binpath=Path(bins[0]).parent
admin,student=ids["admin"],ids["student"]
task="10000000-0000-4000-8000-000000000011"
profile="10000000-0000-4000-8000-000000000020"
test="10000000-0000-4000-8000-000000000021"
def quote(s): return "'"+s.replace("'","''")+"'"
with tempfile.TemporaryDirectory(prefix="pathy-dat03-",dir="/tmp") as tmp:
    data=Path(tmp)/"db"
    sock=Path(tmp)/"socket"
    sock.mkdir(mode=0o700)
    subprocess.run([str(binpath/"initdb"),"-D",str(data),"--auth=trust","--no-locale","-E","UTF8"],check=True,stdout=subprocess.DEVNULL)
    subprocess.run([str(binpath/"pg_ctl"),"-D",str(data),"-l",str(Path(tmp)/"postgres.log"),"-o",f"-k {sock} -c listen_addresses='' -p 55473","-w","start"],check=True,stdout=subprocess.DEVNULL)
    try:
        env={k:v for k,v in os.environ.items() if not k.startswith("PG")}
        base=[str(binpath/"psql"),"-X","-qAt","-v","ON_ERROR_STOP=1","-h",str(sock),"-p","55473","-d","postgres"]
        def run(sql,check=True):
            r=subprocess.run(base,input=sql,text=True,capture_output=True,env=env,timeout=35)
            if check and r.returncode: raise RuntimeError(r.stderr[-1800:])
            return r
        def query(sql): return run(sql).stdout.strip()
        def value(sql): return json.loads(query(sql).splitlines()[0])
        def apply(name): query((ROOT/"supabase/migrations"/name).read_text())
        assert query("SELECT inet_server_addr() IS NULL;")=="t"
        query(ddl)
        apply("20261223092000_dat02_pcs_v2_intake.sql")
        query(companions)
        apply("20261223135000_dat03_revision_identity.sql")
        apply("20261223143000_dat03_revision_lifecycle.sql")
        query(history)
        apply("20261223150000_dat03_history.sql")
        def race(sql):
            with cf.ThreadPoolExecutor(max_workers=2) as ex:
                fs=[ex.submit(value,"BEGIN; "+sql+"; SELECT pg_sleep(0.25); COMMIT;") for _ in range(2)]
                return [f.result() for f in fs]
        as_admin=f"SET request.jwt.claim.sub='{admin}'; SET ROLE authenticated; "
        pin=f"SELECT public.pin_diagnostic_revisions('{student}','{test}','{profile}')"
        a,b=race(pin)
        assert a["id"]==b["id"] and a["manifest"]["items"]==[{"task_id":task,"points":2,"order_index":1}]
        assert query("SELECT count(*) FROM public.diagnostic_sessions;")=="1"
        print("PASS concurrent diagnostic starts pin exactly one session")
        stage=as_admin+"SELECT public.content_stage_revision('task','synthetic-task','{\"prompt\":\"Revision two\",\"correct_answer\":\"new answer\"}'::jsonb,'Concurrent revision')"
        a,b=race(stage)
        assert a["id"]==b["id"] and a["active_id"]==task
        revision=a
        new=revision["id"]
        def move(before,nxt,note=None):
            return as_admin+f"SELECT public.content_revision_transition('task','{new}','{before}','{revision['fingerprint']}','{nxt}',{quote(note) if note else 'NULL'})"
        value(move("draft","review"))
        value(move("review","approved","Synthetic permission"))
        query(f"""CREATE FUNCTION public.dat03_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN IF NEW.id='{new}'::uuid AND NEW.is_published THEN RAISE EXCEPTION 'injected publication failure'; END IF; RETURN NEW; END;$$;
        CREATE TRIGGER z_dat03_test_failure BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.dat03_test_failure();""")
        failure=run(move("approved","published"),False)
        assert failure.returncode and "injected publication failure" in failure.stderr
        assert query(f"SELECT id FROM public.tasks WHERE is_published AND coalesce(revision_root_id,id)='{task}'::uuid;")==task
        query("DROP TRIGGER z_dat03_test_failure ON public.tasks; DROP FUNCTION public.dat03_test_failure();")
        print("PASS atomic rollback retains active predecessor on failed publish")
        a,b=race(move("approved","published"))
        assert a["id"]==b["id"]==new and a["state"]==b["state"]=="published"
        assert query(f"SELECT id FROM public.tasks WHERE is_published AND coalesce(revision_root_id,id)='{task}'::uuid;")==new
        assert query(f"SELECT jsonb_array_length(revision_events) FROM public.tasks WHERE id='{new}';")=="3"
        assert query(f"SELECT correct_answer #>> '{{}}' FROM public.tasks WHERE id='{task}';")=="old answer"
        assert value(pin)["manifest"]["items"][0]["task_id"]==task
        print("PASS concurrent stage/publish retry creates one successor, retains original key and pinned session")
        # Race a new diagnostic start against the next publication, with a
        # different profile so it cannot reuse the earlier pinned session.
        second_student="10000000-0000-4000-8000-000000000030"
        second_profile="10000000-0000-4000-8000-000000000031"
        query(f"INSERT INTO public.student_profiles VALUES ('{second_profile}','{second_student}');")
        third=value(as_admin+"SELECT public.content_stage_revision('task','synthetic-task','{\"prompt\":\"Revision three\",\"correct_answer\":\"third answer\"}'::jsonb,'Third revision')")
        def advance(before,nxt,note=None):
            return as_admin+f"SELECT public.content_revision_transition('task','{third['id']}','{before}','{third['fingerprint']}','{nxt}',{quote(note) if note else 'NULL'})"
        value(advance("draft","review"))
        value(advance("review","approved","Synthetic permission"))
        start=f"SELECT public.pin_diagnostic_revisions('{second_student}','{test}','{second_profile}')"
        with cf.ThreadPoolExecutor(max_workers=4) as ex:
            futures=[ex.submit(value,"BEGIN; "+sql+"; SELECT pg_sleep(0.25); COMMIT;") for sql in [advance("approved","published"),start,start,advance("approved","published")]]
            out=[f.result() for f in futures]
        sessions=[r for r in out if "manifest" in r]
        assert sessions[0]["id"]==sessions[1]["id"]
        assert sessions[0]["manifest"]==sessions[1]["manifest"]
        assert sessions[0]["manifest"]["items"][0]["task_id"] in (new,third["id"])
        assert query("SELECT count(*) FROM public.tasks WHERE is_published;")=="1"
        print("PASS concurrent publication and fresh diagnostic pin use one committed revision")
        material="10000000-0000-4000-8000-000000000010"
        a,b=race(as_admin+f"SELECT public.content_stage_revision('material','{material}','{{\"content_text\":\"Revised text\"}}'::jsonb,'Concurrent material revision')")
        assert a["id"]==b["id"]
        def material_move(before,nxt,note=None):
            return as_admin+f"SELECT public.content_revision_transition('material','{a['id']}','{before}','{a['fingerprint']}','{nxt}',{quote(note) if note else 'NULL'})"
        value(material_move("draft","review"))
        value(material_move("review","approved","Synthetic permission"))
        race(material_move("approved","published"))
        assert query("SELECT count(*) FROM public.materials WHERE status='published' AND is_public;")=="1"
        assert query(f"SELECT content_text FROM public.materials WHERE id='{material}';")=="Original text"
        print("PASS concurrent material publication preserves original text and one active version")
    finally:
        subprocess.run([str(binpath/"pg_ctl"),"-D",str(data),"-m","immediate","-w","stop"],check=True,stdout=subprocess.DEVNULL)
