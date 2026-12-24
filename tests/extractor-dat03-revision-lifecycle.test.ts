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

describe("DAT-03.3 editorial revision lifecycle", () => {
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
  it("atomically replaces active PCS, preserves references and rejects an invalid successor", async () => {
    const p=fixture(); p.metadata.id="SYN-K-CHAIN"; p.relations={prerequisites:[],related:[],next:[]};
    const id=(await call(p)).rows[0].result.learning_objective_id;
    await pcsTransition(id,p,"review"); await pcsTransition(id,p,"approved","Synthetic author rights"); await pcsTransition(id,p,"published");
    const dependent=fixture(); dependent.metadata.id="SYN-K-DEPENDENT"; dependent.relations={prerequisites:[p.metadata.id],related:[],next:[]};
    const depId=(await call(dependent)).rows[0].result.learning_objective_id;
    await pcsTransition(depId,dependent,"review"); await pcsTransition(depId,dependent,"approved","Synthetic rights"); await pcsTransition(depId,dependent,"published");
    const next=structuredClone(p); next.metadata.version="1.1"; next.metadata.status="draft"; next.knowledge.why="Refined";
    const r=await createPcs(id,p,next,"minor","Clarification");
    await pcsTransition(r.id,next,"review"); await pcsTransition(r.id,next,"approved","Synthetic rights");
    const expected=structuredClone(next);
    await pcsTransition(r.id,next,"published");
    await db.query("SELECT public.pcs_editorial_transition($1,$2::jsonb,'published',NULL)",[r.id,JSON.stringify(expected)]);
    await db.exec("RESET ROLE");
    const rows=(await db.query<any>("SELECT id,status,is_public,source_json,pcs_editorial FROM public.learning_objectives WHERE pcs_key='SYN-K-CHAIN' ORDER BY version")).rows;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({id,status:"deprecated",is_public:false,source_json:{knowledge:p.knowledge}});
    expect(rows[0].pcs_editorial.at(-1)).toMatchObject({from:"published",to:"deprecated",successor_id:r.id});
    expect(rows[1]).toMatchObject({id:r.id,status:"published",is_public:true,source_json:next});
    expect(rows[1].pcs_editorial).toHaveLength(3);
    expect((await db.query("SELECT status FROM public.learning_objectives WHERE id=$1",[depId])).rows).toEqual([{status:"published"}]);
    await db.exec("SET ROLE authenticated");
    await expect(pcsTransition(r.id,next,"deprecated","Manual withdrawal")).rejects.toThrow(/still references/);
    const retired=structuredClone(p); retired.metadata.status="deprecated";
    await pcsTransition(id,retired,"archived");
    const broken=structuredClone(next); broken.metadata.status="draft"; broken.metadata.version="2.0"; broken.knowledge.rule="Different"; broken.relations.prerequisites=["MISSING-PCS"];
    const bad=await createPcs(r.id,next,broken,"major","Rule change");
    await pcsTransition(bad.id,broken,"review"); await pcsTransition(bad.id,broken,"approved","Synthetic rights");
    await expect(pcsTransition(bad.id,broken,"published")).rejects.toThrow(/Unresolved published PCS relation/);
    await db.exec("RESET ROLE");
    expect((await db.query("SELECT id FROM public.learning_objectives WHERE pcs_key='SYN-K-CHAIN' AND status='published'")).rows).toEqual([{id:r.id}]);
    await db.exec("SET ROLE authenticated");
  });
  it("stages and switches materials without overwriting source or assigned UUID", async () => {
    await expect(db.exec("UPDATE public.materials SET content_text='illegal' WHERE id='"+materialId+"'")).rejects.toThrow(/revision writer/);
    expect(await stage("material",materialId,{content_text:"Original text"})).toMatchObject({status:"skipped",id:materialId});
    const r=await stage("material",materialId,{content_text:"Corrected text"});
    expect(r).toMatchObject({status:"staged",state:"draft",active_id:materialId});
    expect(await stage("material",materialId,{content_text:"Corrected text"})).toMatchObject({id:r.id,status:"staged"});
    await expect(stage("material",materialId,{content_text:"Other text"})).rejects.toThrow(/Conflicting successor/);
    await expect(move("material",r,"draft","published")).rejects.toThrow(/Invalid editorial/);
    await move("material",r,"draft","review");
    await expect(move("material",r,"review","approved"," ")).rejects.toThrow(/Explicit rights/);
    await move("material",r,"review","approved","Synthetic source permission");
    await move("material",r,"approved","published");
    await move("material",r,"approved","published");
    await db.exec("RESET ROLE");
    const rows=(await db.query<any>("SELECT id,content_text,status,is_public,revision_state,revision_parent_id,extractor_metadata,revision_events FROM public.materials ORDER BY revision_label")).rows;
    expect(rows[0]).toMatchObject({id:materialId,content_text:"Original text",status:"archived",is_public:false,revision_state:"deprecated"});
    expect(rows[1]).toMatchObject({id:r.id,content_text:"Corrected text",status:"published",is_public:true,revision_parent_id:materialId,extractor_metadata:rows[0].extractor_metadata});
    expect(rows[1].revision_events).toHaveLength(3);
    expect((await db.query("SELECT material_id FROM public.lesson_materials")).rows).toEqual([{material_id:materialId}]);
    expect((await db.query("SELECT topic_id FROM public.material_topic_links WHERE material_id=$1",[r.id])).rows).toEqual([{topic_id:topic}]);
    await db.exec("SET ROLE authenticated");
    await expect(db.exec("DELETE FROM public.materials WHERE id='"+materialId+"'")).rejects.toThrow(/cannot be deleted/);
  });
  it("preserves task answer keys and denies unauthorised staging", async () => {
    const r=await stage("task","synthetic-task",{prompt:"New question",correct_answer:"new answer"});
    expect(r).toMatchObject({status:"staged",active_id:taskId});
    await expect(stage("task","synthetic-task",{is_published:true})).rejects.toThrow(/only content fields/);
    await expect(db.exec("UPDATE public.tasks SET correct_answer='null'::jsonb WHERE id='"+taskId+"'")).rejects.toThrow(/revision writer/);
    await move("task",r,"draft","review"); await move("task",r,"review","approved","Verified synthetic key and permission");
    await move("task",r,"approved","published");
    expect(await stage("task","synthetic-task",{prompt:"New question",correct_answer:"new answer"})).toMatchObject({id:r.id,status:"skipped"});
    await db.exec("RESET ROLE");
    expect((await db.query("SELECT id,prompt,correct_answer,is_published FROM public.tasks ORDER BY revision_label")).rows).toEqual([
      {id:taskId,prompt:"Original question",correct_answer:"old answer",is_published:false},
      {id:r.id,prompt:"New question",correct_answer:"new answer",is_published:true},
    ]);
    expect((await db.query("SELECT task_id FROM public.lesson_tasks")).rows).toEqual([{task_id:taskId}]);
    await db.exec(`SET request.jwt.claim.sub='${student}'; SET ROLE authenticated`);
    await expect(stage("task","synthetic-task",{prompt:"Denied"})).rejects.toThrow(/Only admins/);
    await expect(move("task",r,"published","deprecated","Denied")).rejects.toThrow(/Only admins/);
    await db.exec("RESET ROLE; SET ROLE anon");
    await expect(stage("task","synthetic-task",{prompt:"Denied"})).rejects.toThrow();
    await db.exec("RESET ROLE");
  });
});
