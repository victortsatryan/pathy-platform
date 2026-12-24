import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";


// Entirely synthetic, public-safe fixture. The real curriculum and answers
// are in the private pipeline; this verifies the same six-section contract.
const subject = "10000000-0000-4000-8000-000000000001";
const program = "10000000-0000-4000-8000-000000000002";
const topic = "10000000-0000-4000-8000-000000000003";
const wrongTopic = "10000000-0000-4000-8000-000000000004";
const admin = "10000000-0000-4000-8000-000000000005";
const student = "10000000-0000-4000-8000-000000000006";
const pilot = "10000000-0000-4000-8000-000000000007";
const otherProgram = "10000000-0000-4000-8000-000000000008";

const fixture = () => ({
  metadata: { id: "SYN-K-001", version: "1", status: "draft", education_system: "test",
    program, subject, topic, grade: "11", subtopic: null, learning_objective: "SYN-S-001" },
  knowledge: { question: "Synthetic question", intuition: "Intuition", rule: "Rule", why: "Reason", self_check: "Check" },
  examples: {
    correct: [{ id: "EX1", statement: "Example one", explanation: "Explanation one" }, { id: "EX2", statement: "Example two", explanation: "Explanation two" }],
    incorrect: [{ id: "EX3", statement: "Incorrect", explanation: "Why incorrect", correction: "Corrected", mistake_id: "M1" }],
    counter_examples: [{ id: "EX4", statement: "Boundary", explanation: "Different rule" }],
  },
  typical_mistakes: { mistakes: [{ id: "M1", description: "Mistake", reason: "Reason", how_to_avoid: "Avoid" }] },
  relations: { prerequisites: ["SYN-K-002"], related: ["SYN-K-003"], next: [] as string[] },
  references: [{ type: "author", title: "Synthetic source", year: 2026, url: null }],
});

describe("DAT-03.4 pinned historical revisions", () => {
  let db: PGlite;
  const migration = readFileSync(new URL("../supabase/migrations/20261223092000_dat02_pcs_v2_intake.sql", import.meta.url), "utf8");
  const call = (v: unknown, mode = "update") => db.query<{ result: any }>("SELECT public.pcs_import($1::jsonb,$2) AS result",[JSON.stringify(v), mode]);
  beforeAll(async () => {
    db = new PGlite();
    // Minimal isolated pre-migration schema. Legacy RPC stub proves routing
    // only; existing regression tests remain responsible for legacy behavior.
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      CREATE FUNCTION public.has_role(u uuid,r text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT u='${admin}'::uuid AND r='admin' $$;
      CREATE TABLE public.subject_programs(id uuid PRIMARY KEY,subject_id uuid);
      CREATE TABLE public.topics(id uuid PRIMARY KEY,subject_id uuid,parent_topic_id uuid,pcs_key text);
      CREATE TABLE public.curriculum_topic_meta(topic_id uuid PRIMARY KEY,catalog_key text,review_status text);
      CREATE TABLE public.learning_objectives(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),topic_id uuid NOT NULL,title text NOT NULL,
        objective_type text NOT NULL DEFAULT 'skill',status text NOT NULL DEFAULT 'draft',
        is_public boolean NOT NULL DEFAULT true,pcs_key text,pcs_version text,version int NOT NULL DEFAULT 1,
        source_json jsonb,theory text,algorithm text,created_by uuid,updated_at timestamptz DEFAULT now(),
        CONSTRAINT learning_objectives_status_check CHECK(status IN ('draft','reviewed','published','archived')));
      CREATE UNIQUE INDEX learning_objectives_pcs_key_topic_uniq ON public.learning_objectives(topic_id,pcs_key) WHERE pcs_key IS NOT NULL;
      CREATE FUNCTION public.pcs_import(payload jsonb,mode text DEFAULT 'update') RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT jsonb_build_object('legacy',true,'mode',mode) $$;
      GRANT EXECUTE ON FUNCTION public.pcs_import(jsonb,text) TO authenticated;
      INSERT INTO public.subject_programs VALUES ('${program}','${subject}'),('${otherProgram}','20000000-0000-4000-8000-000000000001');
      INSERT INTO public.topics VALUES ('${topic}','${subject}',NULL,NULL),('${wrongTopic}','${subject}',NULL,NULL);
      INSERT INTO public.curriculum_topic_meta VALUES ('${topic}','synthetic-topic','approved'),('${wrongTopic}','unapproved-topic','draft');
      INSERT INTO public.learning_objectives(id,topic_id,title,objective_type,status,is_public,pcs_key) VALUES ('${pilot}','${topic}','Existing pilot','skill','published',true,'legacy-pilot');
      `);
    await db.exec(migration);
    await db.exec("CREATE TABLE public.materials(\n id uuid PRIMARY KEY DEFAULT gen_random_uuid(),subject_id uuid NOT NULL,program_id uuid,topic_id uuid,learning_objective_id uuid,\n title text NOT NULL,description text,material_type text NOT NULL,source_name text,source_url text,content_text text,video_url text,image_url text,\n difficulty int NOT NULL DEFAULT 1,estimated_time_minutes int,language text NOT NULL DEFAULT 'ru',is_public boolean NOT NULL DEFAULT true,\n created_by uuid,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),grade text,license_type text,license_note text,\n file_url text,status text NOT NULL DEFAULT 'draft',extractor_metadata jsonb,\n CONSTRAINT materials_status_check CHECK(status IN ('draft','reviewed','published','archived')));\n CREATE TABLE public.tasks(\n id uuid PRIMARY KEY DEFAULT gen_random_uuid(),subject_id uuid NOT NULL,topic_id uuid,task_key text UNIQUE NOT NULL,prompt text NOT NULL,answer_type text NOT NULL DEFAULT 'single',\n options jsonb NOT NULL DEFAULT '[]',correct_answer jsonb,explanation text,difficulty text NOT NULL DEFAULT 'medium',exam_section text,\n tags text[] NOT NULL DEFAULT '{}',source_url text,is_published boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now(),\n updated_at timestamptz NOT NULL DEFAULT now(),task_type text,learning_objective_id uuid,title text,source_name text,estimated_time_minutes int,program_id uuid,exam_task_number int);\n CREATE TABLE public.material_topic_links(material_id uuid REFERENCES materials(id),topic_id uuid,link_type text,link_source text,linked_by uuid,linked_at timestamptz,PRIMARY KEY(material_id,topic_id));\n CREATE TABLE public.lesson_materials(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),material_id uuid REFERENCES materials(id));\n CREATE TABLE public.lesson_tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid REFERENCES tasks(id));\n INSERT INTO public.materials(id,subject_id,program_id,topic_id,title,material_type,content_text,status,is_public,extractor_metadata)\n VALUES ('10000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','Synthetic material','theory','Original text','published',true,'{\"unit_id\":\"synthetic-unit\",\"unit_key\":\"synthetic-root\",\"source_sha256\":\"synthetic-provenance\"}');\n INSERT INTO public.tasks(id,subject_id,program_id,topic_id,task_key,prompt,correct_answer,is_published)\n VALUES ('10000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','synthetic-task','Original question','\"old answer\"',true);\n INSERT INTO public.material_topic_links VALUES ('10000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000003','explains','explicit_admin','10000000-0000-4000-8000-000000000005',now());\n INSERT INTO public.lesson_materials(material_id) VALUES ('10000000-0000-4000-8000-000000000010');\n INSERT INTO public.lesson_tasks(task_id) VALUES ('10000000-0000-4000-8000-000000000011');");
    await db.exec(readFileSync(new URL("../supabase/migrations/20261223135000_dat03_revision_identity.sql", import.meta.url), "utf8"));
    await db.exec(readFileSync(new URL("../supabase/migrations/20261223143000_dat03_revision_lifecycle.sql", import.meta.url), "utf8"));
    await db.exec("ALTER TABLE public.lesson_materials ADD COLUMN lesson_id uuid,ADD COLUMN order_index int,ADD COLUMN is_required bool,ADD COLUMN user_id uuid;\nALTER TABLE public.lesson_tasks ADD COLUMN lesson_id uuid,ADD COLUMN order_index int,ADD COLUMN is_required bool,ADD COLUMN user_id uuid,ADD COLUMN points int;\nCREATE TABLE public.student_profiles(id uuid PRIMARY KEY,user_id uuid);\nCREATE TABLE public.student_subjects(id uuid PRIMARY KEY,student_profile_id uuid,subject_id uuid);\nCREATE TABLE public.lessons(id uuid PRIMARY KEY,user_id uuid,subject_id uuid,status text);\nCREATE TABLE public.lesson_results(lesson_id uuid);\nCREATE TABLE public.task_attempts(lesson_id uuid);\nCREATE TABLE public.diagnostic_tests(id uuid PRIMARY KEY,subject_id uuid,program_id uuid,diagnostic_type text,is_public bool);\nCREATE TABLE public.diagnostic_test_tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),diagnostic_test_id uuid,task_id uuid,order_index int,points int);\nCREATE TABLE public.diagnostic_sessions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,student_profile_id uuid,student_subject_id uuid,diagnostic_test_id uuid,subject_id uuid,program_id uuid,diagnostic_type text,status text,started_at timestamptz DEFAULT now(),completed_at timestamptz,score numeric,max_score numeric,score_percent int,summary text);\nCREATE TABLE public.diagnostic_answers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),diagnostic_session_id uuid,task_id uuid,student_answer text,is_correct bool,points_awarded int,max_points int,checked_by text,mistake_type text,mistake_description text,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());\nCREATE TABLE public.diagnostic_topic_results(diagnostic_session_id uuid,student_profile_id uuid,subject_id uuid,topic_id uuid,score int,max_score int,score_percent int,correct_count int,wrong_count int,detected_weaknesses text);\nCREATE TABLE public.student_topic_progress(student_profile_id uuid,subject_id uuid,topic_id uuid,program_id uuid,mastery_score int DEFAULT 0,practice_score int,diagnostic_score int,status text,attempts_count int DEFAULT 0,mistakes_count int DEFAULT 0,last_activity_at timestamptz,UNIQUE(student_profile_id,topic_id));\nCREATE TABLE public.student_progress_history(student_profile_id uuid,user_id uuid,subject_id uuid,topic_id uuid,old_score int,new_score int,source text,source_ref_id uuid);\nCREATE TABLE public.student_mistakes(student_profile_id uuid,subject_id uuid,topic_id uuid,task_id uuid,mistake_type text,mistake_description text,source text);\nINSERT INTO public.student_profiles VALUES('10000000-0000-4000-8000-000000000020','10000000-0000-4000-8000-000000000006');\nINSERT INTO public.diagnostic_tests VALUES('10000000-0000-4000-8000-000000000021','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','entry',true);\nINSERT INTO public.diagnostic_test_tasks(diagnostic_test_id,task_id,order_index,points) VALUES('10000000-0000-4000-8000-000000000021','10000000-0000-4000-8000-000000000011',1,2);\nINSERT INTO public.lessons VALUES('10000000-0000-4000-8000-000000000022','10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','planned'),('10000000-0000-4000-8000-000000000023','10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','planned');");
    await db.exec(readFileSync(new URL("../supabase/migrations/20261223150000_dat03_history.sql",import.meta.url),"utf8"));
    await db.exec("GRANT SELECT,UPDATE,DELETE ON public.materials,public.tasks TO authenticated");
    await db.exec(`SET request.jwt.claim.sub='${admin}'; SET ROLE authenticated`);
  }, 30000);
  afterAll(async () => { await db?.close(); });


  const pcsTransition = async (id: string, payload: any, next: string, note: string | null = null) => {
    await db.query("SELECT public.pcs_editorial_transition($1,$2::jsonb,$3,$4)",[id,JSON.stringify(payload),next,note]);
    payload.metadata.status=next;
  };
  const createPcs = async (id: string, previous: any, next: any, bump: string, reason: string) =>
    (await db.query<{result:any}>("SELECT public.pcs_create_revision($1,$2::jsonb,$3::jsonb,$4,$5) AS result",[id,JSON.stringify(previous),JSON.stringify(next),bump,reason])).rows[0].result;
  const stage = async (kind: string, identity: string, patch: object, reason = "Synthetic import") =>
    (await db.query<{result:any}>("SELECT public.content_stage_revision($1,$2,$3::jsonb,$4) AS result",[kind,identity,JSON.stringify(patch),reason])).rows[0].result;
  const move = async (kind: string, revision: any, before: string, next: string, note: string | null = null) =>
    (await db.query<{result:any}>("SELECT public.content_revision_transition($1,$2,$3,$4,$5,$6) AS result",[kind,revision.id,before,revision.fingerprint,next,note])).rows[0].result;
  const materialId="10000000-0000-4000-8000-000000000010";
  const taskId="10000000-0000-4000-8000-000000000011";

  it("keeps the initial lesson and diagnostic revision while a new session resolves the active successor", async()=>{
    const profile="10000000-0000-4000-8000-000000000020",test="10000000-0000-4000-8000-000000000021",lesson="10000000-0000-4000-8000-000000000022",newLesson="10000000-0000-4000-8000-000000000023";
    const pin=async()=> (await db.query<any>("SELECT public.pin_diagnostic_revisions($1,$2,$3) value",[student,test,profile])).rows[0].value;
    await expect(pin()).rejects.toThrow(/permission denied/);
    await db.exec("RESET ROLE");
    const first=await pin();
    expect(first.manifest.items).toEqual([{task_id:taskId,points:2,order_index:1}]);
    expect(first.manifest.origin).toBe("at_start");
    expect((await pin()).id).toBe(first.id);
    await db.query("SELECT public.initialize_lesson_assignments($1,$2,$3::uuid[],$4::uuid[])",[lesson,student,[materialId],[taskId]]);
    await db.exec("SET ROLE authenticated");
    const r=await stage("task","synthetic-task",{prompt:"Changed question",correct_answer:"new answer"});
    await move("task",r,"draft","review"); await move("task",r,"review","approved","Synthetic review"); await move("task",r,"approved","published");
    await db.exec("RESET ROLE");
    expect((await pin()).manifest.items).toEqual(first.manifest.items);
    await expect(db.query("UPDATE public.diagnostic_sessions SET revision_manifest='{}'::jsonb WHERE id=$1",[first.id])).rejects.toThrow(/immutable/);
    await expect(db.query("SELECT public.initialize_lesson_assignments($1,$2,$3::uuid[],$4::uuid[])",[newLesson,student,[],[taskId]])).rejects.toThrow(/Selected content changed/);
    await db.query("SELECT public.initialize_lesson_assignments($1,$2,$3::uuid[],$4::uuid[])",[newLesson,student,[],[r.id]]);
    expect((await db.query("SELECT task_id FROM public.lesson_tasks WHERE lesson_id=$1",[lesson])).rows).toEqual([{task_id:taskId}]);
    const answer={task_id:taskId,student_answer:"old answer",is_correct:true,points_awarded:2,max_points:2,answer_key_snapshot:"old answer",mistake_type:null,mistake_description:null};
    const finish=async(rows:any[])=> (await db.query<any>("SELECT public.complete_diagnostic_atomic($1,$2,$3::jsonb) value",[first.id,student,JSON.stringify(rows)])).rows[0].value;
    await expect(finish([{...answer,task_id:r.id}])).rejects.toThrow(/Invalid diagnostic task or score/);
    await expect(finish([{...answer,max_points:5,points_awarded:5}])).rejects.toThrow(/Invalid diagnostic task or score/);
    expect(await finish([answer])).toMatchObject({score:2,max_score:2,status:"completed"});
    expect(await finish([answer])).toMatchObject({score:2,max_score:2,status:"completed"});
    expect((await db.query("SELECT task_id,answer_key_snapshot FROM public.diagnostic_answers WHERE diagnostic_session_id=$1",[first.id])).rows).toEqual([{task_id:taskId,answer_key_snapshot:"old answer"}]);
    const second=await pin();
    expect(second.id).not.toBe(first.id);
    expect(second.manifest.items).toEqual([{task_id:r.id,points:2,order_index:1}]);
    expect((await db.query("SELECT has_column_privilege('authenticated','public.diagnostic_answers','answer_key_snapshot','select') allowed")).rows).toEqual([{allowed:false}]);
    await db.exec("SET ROLE authenticated");
    await move("task",r,"published","deprecated","Manual withdrawal");
    await db.exec("RESET ROLE");
    expect((await db.query("SELECT public.assigned_task_revision_visible(is_published,revision_state,revision_events) allowed FROM public.tasks WHERE id=$1",[r.id])).rows).toEqual([{allowed:false}]);
    const prior=(await db.query<any>("SELECT public.content_revision_fingerprint(to_jsonb(t)) fp FROM public.tasks t WHERE id=$1",[taskId])).rows[0].fp;
    await db.exec("SET ROLE authenticated");
    await move("task",{id:taskId,fingerprint:prior},"deprecated","archived");
    await db.exec("RESET ROLE");
    expect((await db.query("SELECT public.assigned_task_revision_visible(is_published,revision_state,revision_events) allowed FROM public.tasks WHERE id=$1",[taskId])).rows).toEqual([{allowed:false}]);
    expect((await db.query("SELECT score FROM public.diagnostic_sessions WHERE id=$1",[first.id])).rows[0]).toMatchObject({score:"2"});
  });
});
