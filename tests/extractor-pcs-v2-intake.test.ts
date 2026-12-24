import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { isPcsImportFile, detectPcsKind, pcsKnowledgeSchema, validatePcsKnowledgeIntake, pcsSchema } from "../src/lib/pcs/schema";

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

describe("PCS v2 intake schema", () => {
  it("preserves all sections and distinguishes legacy/diagnostic", () => {
    const value = fixture();
    expect(detectPcsKind(value)).toBe("knowledge");
    expect(detectPcsKind({ kind: "diagnostic_test" })).toBe("diagnostic_test");
    expect(detectPcsKind({ kind: "learning_objective" })).toBe("learning_objective");
    expect(validatePcsKnowledgeIntake(value)).toEqual({ success: true, data: value });
    expect(pcsSchema.safeParse(JSON.parse(readFileSync(new URL("../docs/pcs-example.json", import.meta.url), "utf8"))).success).toBe(true);
  });
  it("rejects missing sections, incomplete examples, unknown mistakes and non-draft intake", () => {
    const a: any = fixture(); delete a.knowledge.rule;
    const b = fixture(); b.examples.correct.pop();
    const c = fixture(); c.examples.counter_examples = [];
    const d = fixture(); d.examples.incorrect[0].mistake_id = "unknown";
    const e = fixture(); e.metadata.status = "published";
    const f = fixture(); f.relations.related = [topic];
    const g = fixture(); g.relations.next = [g.metadata.id];
    const h = fixture(); h.metadata.version = "2";
    for (const bad of [a,b,c,d,e,f,g,h]) expect(validatePcsKnowledgeIntake(bad).success).toBe(false);
    expect(pcsKnowledgeSchema.safeParse(e).success).toBe(true); // readable state, not an intake state
  });
});

describe("PCS v2 SQL migration and existing RPC", () => {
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
    await db.exec(`SET request.jwt.claim.sub='${admin}'; SET ROLE authenticated`);
  }, 30000);
  afterAll(async () => { await db?.close(); });
  it("round-trips the whole private draft and keeps its UUID on repeated import", async () => {
    const p = fixture();
    const first = (await call(p)).rows[0].result;
    expect(first.status).toBe("created");
    expect((await call(p)).rows[0].result).toMatchObject({ status: "skipped", learning_objective_id: first.learning_objective_id });
    const edited = fixture(); edited.knowledge.why = "Updated draft explanation";
    expect((await call(edited)).rows[0].result).toMatchObject({ status: "updated", learning_objective_id: first.learning_objective_id });
    await db.exec("RESET ROLE");
    const actual = await db.query("SELECT id,objective_type,status,is_public,pcs_version,source_json,theory,algorithm FROM public.learning_objectives WHERE pcs_key='SYN-K-001'");
    expect(actual.rows).toEqual([{ id: first.learning_objective_id, objective_type: "knowledge", status: "draft", is_public: false, pcs_version: "2.0", source_json: edited, theory: edited.knowledge.rule, algorithm: edited.knowledge.self_check }]);
    expect((await db.query("SELECT id FROM public.learning_objectives WHERE status='published' AND is_public")).rows).toEqual([{ id: pilot }]);
    await db.exec("SET ROLE authenticated");
  });
  it("rejects premature publication, invalid shape, topic/subject/program mismatches and topic relations", async () => {
    const a = fixture(); a.metadata.status = "published";
    const b: any = fixture(); delete b.knowledge.rule;
    const c = fixture(); c.metadata.topic = wrongTopic;
    const d = fixture(); d.metadata.program = otherProgram;
    const e = fixture(); e.relations.related = ["synthetic-topic"];
    const f = fixture(); f.examples.correct.pop();
    const g = fixture(); g.examples.incorrect[0].mistake_id = "bad";
    const h = fixture(); h.metadata.id = "legacy-pilot";
    for (const value of [a,b,c,d,e,f,g,h]) await expect(call(value)).rejects.toThrow();
    await expect(call(fixture(),"new_version")).rejects.toThrow();
    await expect(call({ pcs_version:"2.0", learning_objective:{ key:"other" } })).rejects.toThrow();
    await expect(call({ pcs_version:"1.0", learning_objective:{ key:"SYN-K-001" } })).rejects.toThrow();
  });
  it("does not allow publication or legacy relabeling through direct updates", async () => {
    await db.exec("RESET ROLE");
    await expect(db.exec("UPDATE public.learning_objectives SET status='published',is_public=true,source_json=jsonb_set(source_json,'{metadata,status}',to_jsonb('published'::text)) WHERE pcs_key='SYN-K-001'")).rejects.toThrow(/Invalid PCS editorial transition/);
    await expect(db.exec("UPDATE public.learning_objectives SET pcs_version=NULL,objective_type='skill',source_json=NULL,status='published',is_public=true WHERE pcs_key='SYN-K-001'")).rejects.toThrow();
    expect((await db.query("SELECT count(*)::int AS n FROM public.learning_objectives WHERE pcs_key='SYN-K-001'")).rows).toEqual([{ n: 1 }]);
    await db.exec("SET ROLE authenticated");
  });
  it("guards review, explicit rights, resolved references, publication and immutable content", async () => {
    await db.exec("RESET ROLE");
    await db.exec("GRANT SELECT, UPDATE ON public.learning_objectives TO authenticated");
    await db.exec("SET ROLE authenticated");
    const transition = async (id: string, expected: any, next: string, note: string | null = null) =>
      db.query("SELECT public.pcs_editorial_transition($1,$2::jsonb,$3,$4)", [id,JSON.stringify(expected),next,note]);
    const stage = async (id: string, payload: any, next: string, note: string | null = null) => {
      await transition(id,payload,next,note);
      payload.metadata.status=next;
    };
    const main=fixture(); main.metadata.id="SYN-K-EDITORIAL";
    const id=(await call(main)).rows[0].result.learning_objective_id;
    await expect(transition(id,main,"published")).rejects.toThrow(/Invalid PCS editorial transition/);
    await expect(db.exec("UPDATE public.learning_objectives SET status='review' WHERE pcs_key='SYN-K-EDITORIAL'")).rejects.toThrow(/Use the PCS editorial or import RPC/);
    const stale=fixture(); stale.metadata.id=main.metadata.id; stale.knowledge.rule="Stale";
    await expect(transition(id,stale,"review")).rejects.toThrow(/PCS changed/);
    await stage(id,main,"review");
    await expect(transition(id,main,"approved"," ")).rejects.toThrow(/Explicit rights/);
    await stage(id,main,"approved","Synthetic independently written fixture; checked.");
    await expect(transition(id,main,"published")).rejects.toThrow(/Unresolved published PCS relation/);
    const related: { id: string; payload: any }[]=[];
    for (const key of ["SYN-K-002","SYN-K-003"]) {
      const payload=fixture(); payload.metadata.id=key; payload.relations.prerequisites=[]; payload.relations.related=[];
      const rid=(await call(payload)).rows[0].result.learning_objective_id;
      await stage(rid,payload,"review"); await stage(rid,payload,"approved","Synthetic author permission"); await stage(rid,payload,"published");
      related.push({id:rid,payload});
    }
    await stage(id,main,"published");
    expect((await db.query("SELECT status,is_public,pcs_editorial FROM public.learning_objectives WHERE pcs_key='SYN-K-EDITORIAL'")).rows[0]).toMatchObject({status:"published",is_public:true,pcs_editorial:[{to:"review"},{to:"approved",rights_basis:"Synthetic independently written fixture; checked."},{to:"published"}]});
    await expect(transition(related[0].id,related[0].payload,"deprecated")).rejects.toThrow(/still references/);
    const old=fixture(); old.metadata.id=main.metadata.id;
    await expect(call(old)).rejects.toThrow(/conflicts/);
    await stage(id,main,"deprecated");
    expect((await db.query("SELECT status,is_public FROM public.learning_objectives WHERE pcs_key='SYN-K-EDITORIAL'")).rows).toEqual([{status:"deprecated",is_public:false}]);
    await stage(related[0].id,related[0].payload,"deprecated");
  });
  it("keeps legacy delegation and denies the internal RPC and ordinary users", async () => {
    expect((await call({ pcs_version: "1.0", learning_objective: { key: "legacy-other" } })).rows[0].result).toMatchObject({ legacy: true });
    await expect(db.query("SELECT public.pcs_import_legacy('{}'::jsonb,'update')")).rejects.toThrow();
    await db.exec(`SET request.jwt.claim.sub='${student}'`);
    await expect(call(fixture())).rejects.toThrow();
    await db.exec("RESET ROLE; SET ROLE anon");
    await expect(call(fixture())).rejects.toThrow();
    await db.exec("RESET ROLE");
  });
});

describe("admin import page recognises PCS files", () => {
  it("opens the PCS panel for a valid v2 knowledge file, which has no version keys", () => {
    const file = fixture();
    expect("schema_version" in file).toBe(false);
    expect(validatePcsKnowledgeIntake(file).success).toBe(true);
    expect(isPcsImportFile(file)).toBe(true);
  });
  it("still opens the PCS panel for a legacy PCS file", () => {
    expect(isPcsImportFile({ schema_version: "1.0", pcs_version: "1.0" })).toBe(true);
  });
  it("leaves plain material lists to the generic import", () => {
    expect(isPcsImportFile([{ title: "x" }])).toBe(false);
    expect(isPcsImportFile({ materials: [{ title: "x" }] })).toBe(false);
    expect(isPcsImportFile(null)).toBe(false);
  });
});
