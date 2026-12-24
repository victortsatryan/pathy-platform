"""DAT-03.5 concurrent editorial/diagnostic transactions, disposable local PG only."""
import concurrent.futures
import json
import os
import subprocess
from pathlib import Path

socket=os.environ["PATHY_TEST_PG_SOCKET"]
port=os.environ["PATHY_TEST_PG_PORT"]
db=os.environ["PATHY_TEST_PG_DATABASE"]
if not socket.startswith("/tmp/") or not db.startswith("pathy_test_"):
    raise SystemExit("Disposable local Unix socket and pathy_test_ database required")
base=[os.environ["PATHY_TEST_PSQL"],"-X","-h",socket,"-p",port,"-d",db,"-At","-v","ON_ERROR_STOP=1"]
def run(sql):
    return subprocess.run(base+["-c","SET statement_timeout='15s'; "+sql],capture_output=True,text=True,timeout=25)
def must(sql):
    r=run(sql)
    assert r.returncode==0,r.stderr
    return r.stdout.strip().splitlines()[-1]
assert must("SELECT inet_server_addr() IS NULL")=="t"
subprocess.run(base+["-f",str(Path(__file__).with_name("dat03-postgres-fixture.sql"))],check=True,capture_output=True,text=True)
prefix="10000000-0000-4000-8000-0000000000"
admin=prefix+"05"; student=prefix+"06"; task=prefix+"11"; profile=prefix+"20"; test=prefix+"21"
editor=f"SET request.jwt.claim.sub='{admin}'; SET ROLE authenticated; "
def literal(v): return "'"+str(v).replace("'","''")+"'"
def stage(kind,key,patch):
    return editor+f"SELECT public.content_stage_revision('{kind}',{literal(key)},{literal(json.dumps(patch))}::jsonb,'Concurrent revision')"
def move(kind,id,fp,before,after,note=None):
    n=literal(note) if note is not None else "NULL"
    return editor+f"SELECT public.content_revision_transition('{kind}','{id}','{before}',{literal(fp)},'{after}',{n})"
def parallel(sqls):
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        return list(ex.map(run,sqls))
def results(rs):
    assert all(r.returncode==0 for r in rs),[r.stderr for r in rs if r.returncode]
    return [json.loads(r.stdout.strip().splitlines()[-1]) for r in rs]
for kind,key,patch in [("task","synthetic-task",{"prompt":"New prompt","correct_answer":"new key"}),("material",prefix+"10",{"content_text":"New text"})]:
    drafts=results(parallel([stage(kind,key,patch)]*8))
    assert len({r["id"] for r in drafts})==1
    r=drafts[0]; id=r["id"]; fp=r["fingerprint"]
    must(move(kind,id,fp,"draft","review"))
    must(move(kind,id,fp,"review","approved","Synthetic verified rights"))
    publish=move(kind,id,fp,"approved","published")
    if kind=="task":
        pin=f"SET ROLE service_role; SELECT public.pin_diagnostic_revisions('{student}','{test}','{profile}')"
        # Both operations race for the same root lock. The session may capture
        # either committed version, never a mixed/empty set or a duplicate.
        out=results(parallel([publish,pin,pin,publish,pin,publish]))
        sessions=[x for x in out if "manifest" in x]
        assert len({x["id"] for x in sessions})==1
        assert len({x["manifest"]["items"][0]["task_id"] for x in sessions})==1
        pinned=sessions[0]["manifest"]["items"]
        assert len(pinned)==1 and pinned[0]["task_id"] in (task,id) and pinned[0]["points"]==2
        assert must("SELECT count(*) FROM public.diagnostic_sessions")=="1"
        assert must("SELECT count(*) FROM public.tasks WHERE is_published")=="1"
        assert must(f"SELECT jsonb_array_length(revision_events) FROM public.tasks WHERE id='{id}'")=="3"
        assert must(f"SELECT prompt FROM public.tasks WHERE id='{task}'")=="Original question"
        print("PASS: concurrent task stage/publish and diagnostic pin; one active revision, one session, unchanged old prompt")
    else:
        results(parallel([publish]*8))
        assert must("SELECT count(*) FROM public.materials WHERE status='published' AND is_public")=="1"
        assert must(f"SELECT jsonb_array_length(revision_events) FROM public.materials WHERE id='{id}'")=="3"
        assert must(f"SELECT content_text FROM public.materials WHERE id='{prefix}10'")=="Original text"
        print("PASS: concurrent material stage/publish; one active version, old content preserved")
