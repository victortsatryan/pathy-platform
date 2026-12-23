import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { detectPcsKind, pcsKnowledgeSchema, validatePcsKnowledgeIntake, pcsSchema } from "../src/lib/pcs/schema";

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

describe("DAT-03.2 revision identity", () => {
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
    await db.exec("CREATE TABLE public.materials(id uuid primary key default gen_random_uuid()); CREATE TABLE public.tasks(id uuid primary key default gen_random_uuid()); INSERT INTO public.materials DEFAULT VALUES; INSERT INTO public.tasks DEFAULT VALUES;");
    await db.exec(readFileSync(new URL("../supabase/migrations/20261223135000_dat03_revision_identity.sql", import.meta.url), "utf8"));
    await db.exec(`SET request.jwt.claim.sub='${admin}'; SET ROLE authenticated`);
  }, 30000);
  afterAll(async () => { await db?.close(); });

  const transition = async (id: string, payload: any, next: string, note: string | null = null) => {
    await db.query("SELECT public.pcs_editorial_transition($1,$2::jsonb,$3,$4)",[id,JSON.stringify(payload),next,note]);
    payload.metadata.status=next;
  };
  const create = async (id: string, previous: any, next: any, bump: string, reason: string) =>
    (await db.query<{result:any}>("SELECT public.pcs_create_revision($1,$2::jsonb,$3::jsonb,$4,$5) AS result",[id,JSON.stringify(previous),JSON.stringify(next),bump,reason])).rows[0].result;
  it("keeps legacy UUIDs, accepts v1 and v1.0 as the same initial draft", async () => {
    const p=fixture(); p.metadata.id="SYN-K-BASE"; p.relations={ prerequisites:[],related:[],next:[] };
    const first=(await call(p)).rows[0].result;
    const alias=structuredClone(p); alias.metadata.version="1.0";
    expect((await call(alias)).rows[0].result).toMatchObject({status:"skipped",learning_objective_id:first.learning_objective_id});
    await db.exec("RESET ROLE");
    expect((await db.query("SELECT revision_label,source_json,version FROM public.learning_objectives WHERE id=$1",[first.learning_objective_id])).rows[0]).toEqual({revision_label:"1.0",source_json:p,version:1});
    expect((await db.query("SELECT id FROM public.learning_objectives WHERE pcs_key='legacy-pilot'")).rows).toEqual([{id:pilot}]);
    for(const table of ["materials","tasks"]){
      expect((await db.query("SELECT revision_label,revision_root_id,revision_parent_id,revision_info FROM public."+table)).rows).toEqual([{revision_label:"1.0",revision_root_id:null,revision_parent_id:null,revision_info:{origin:"baseline",rights_status:"unverified"}}]);
      await expect(db.exec("UPDATE public."+table+" SET revision_label='2.0'")).rejects.toThrow(/Revision identity/);
    }
    await db.exec("SET ROLE authenticated");
  });
  it("creates a new private version with a stable PCS ID, predecessor and immutable provenance; retries safely", async () => {
    const p=fixture(); p.metadata.id="SYN-K-VERSION"; p.relations={ prerequisites:[],related:[],next:[] };
    const id=(await call(p)).rows[0].result.learning_objective_id;
    await transition(id,p,"review"); await transition(id,p,"approved","Synthetic author rights"); await transition(id,p,"published");
    const next=structuredClone(p); next.metadata.version="1.1"; next.metadata.status="draft"; next.knowledge.why="Clearer explanation";
    expect(pcsKnowledgeSchema.safeParse(next).success).toBe(true);
    expect(validatePcsKnowledgeIntake(next).success).toBe(false);
    await expect(create(id,p,next,"major","clarification")).rejects.toThrow(/semantic version/);
    await expect(create(id,p,next,"minor"," ")).rejects.toThrow(/change reason/);
    const unchanged=structuredClone(p); unchanged.metadata.version="1.1"; unchanged.metadata.status="draft";
    await expect(create(id,p,unchanged,"minor","nothing changed")).rejects.toThrow(/No substantive change/);
    const result=await create(id,p,next,"minor","clarification");
    expect(result).toMatchObject({status:"created",version:"1.1"});
    expect(result.id).not.toBe(id);
    expect(await create(id,p,next,"minor","clarification")).toMatchObject({status:"skipped",id:result.id});
    const altered=structuredClone(next); altered.knowledge.why="Conflicting edit";
    await expect(create(id,p,altered,"minor","clarification")).rejects.toThrow(/successor already exists/);
    await db.exec("RESET ROLE");
    const rows=(await db.query<any>("SELECT id,pcs_key,version,revision_label,revision_parent_id,revision_info,status,is_public,source_json FROM public.learning_objectives WHERE pcs_key='SYN-K-VERSION' ORDER BY version")).rows;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({id,version:1,revision_label:"1.0",status:"published",is_public:true,source_json:p});
    expect(rows[1]).toMatchObject({id:result.id,version:2,revision_label:"1.1",revision_parent_id:id,status:"draft",is_public:false,source_json:next,revision_info:{origin:"new_revision",author:admin,change_reason:"clarification",changed_sections:["knowledge"],rights_status:"pending",bump:"minor"}});
    await expect(db.exec("UPDATE public.learning_objectives SET revision_info='{}'::jsonb WHERE id='"+result.id+"'")).rejects.toThrow(/identity and version/);
    await db.exec("SET ROLE authenticated");
    await transition(result.id,next,"review"); await transition(result.id,next,"approved","Synthetic rights");
    await expect(transition(result.id,next,"published")).rejects.toThrow(/learning_objectives_v2_active_uniq/);
    await db.exec("RESET ROLE");
    expect((await db.query("SELECT count(*)::int n FROM public.learning_objectives WHERE pcs_key='SYN-K-VERSION' AND status='published'")).rows).toEqual([{n:1}]);
    await db.exec(`SET request.jwt.claim.sub='${student}'; SET ROLE authenticated`);
    await expect(create(id,p,altered,"minor","denied")).rejects.toThrow(/Only admins/);
    await db.exec("RESET ROLE");
  });
});
