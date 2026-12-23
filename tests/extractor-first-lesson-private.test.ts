/** Optional local integration. The private fixture is never committed or logged. */
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';

const state = vi.hoisted(() => ({ db: null as any, fixture: null as any, admin: null as any }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
 const c={middleware:()=>c,inputValidator:()=>c,handler:(f:unknown)=>f}; return c;
}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{
 from:(table:string)=>state.admin.from(table),
 rpc:(name:string,args:any)=>state.admin.rpc(name,args),
}}));
import { generateLearningPath } from '../src/lib/learning-path.functions';
import { getLessonDetail, submitLessonTaskAttempt } from '../src/lib/lesson.functions';
import { linkMaterialToApprovedTopic } from '../src/lib/content-catalog.functions';

const user='00000000-0000-4000-8000-000000000001', admin='00000000-0000-4000-8000-000000000002';
const profile='00000000-0000-4000-8000-000000000003', objective='00000000-0000-4000-8000-000000000004';
const tables=new Set(['student_profiles','topics','curriculum_topic_meta','materials','material_topic_links','learning_objectives','tasks','learning_paths','learning_path_items','lessons','lesson_materials','lesson_tasks','lesson_results','task_attempts','student_topic_progress','calendar_events']);
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');

/** Test adapter: persists to PGlite; enforces selected columns and client key denial. */
function client(privileged=false) {
 return { rpc: async (name:string,args:any) => {
  if (name==='has_role') return {data:args._role==='admin',error:null};
  if (name==='initialize_lesson_assignments') {
   try { const r=await state.db.query('SELECT public.initialize_lesson_assignments($1,$2,$3::uuid[],$4::uuid[]) AS value',[args.p_lesson_id,args.p_user_id,args.p_material_ids,args.p_task_ids]); return {data:r.rows[0].value,error:null}; }
   catch(e:any) { return {data:null,error:{message:e.message}}; }
  }
  throw Error('Unexpected RPC');
 }, from:(table:string)=>{
  if (!tables.has(table)) throw Error('Unexpected table');
  let action='select', payload:any=null, fields='', filters:[string,unknown][]=[]; let inFilters:[string,unknown[]][]=[]; let orFilter='', cap=10000;
  const q:any={
   select:(s:string)=>{fields=s;return q}, eq:(k:string,v:unknown)=>{filters.push([k,v]);return q},
   in:(k:string,v:unknown[])=>{inFilters.push([k,v]);return q}, or:(v:string)=>{orFilter=v;return q},
   order:()=>q, limit:(n:number)=>{cap=n;return q}, insert:(x:any)=>{action='insert';payload=x;return q},
   maybeSingle:async()=>{const r=await run();return {data:r.data?.[0]??null,error:r.error}},
   single:async()=>{const r=await run();return {data:r.data?.[0]??null,error:r.error??(!r.data?.[0]?{message:'not found'}:null)}},
   then:(f:any,g:any)=>run().then(f,g),
  };
  async function run():Promise<any> {
   if (!privileged && /correct_answer|explanation/.test(fields)) throw Error('client requested answer key');
   if (action==='insert') {
    const input=Array.isArray(payload)?payload:[payload], rows=[];
    for(const v of input){
     const row={...v}; if (!('id' in row) && !['material_topic_links'].includes(table)) row.id=randomUUID();
     const keys=Object.keys(row); const values=keys.map(k=>(table==='task_attempts' && (k==='student_answer'||k==='correct_answer')) || (typeof row[k]==='object'&&row[k]!==null) ? JSON.stringify(row[k]) : row[k]);
     const columns=keys.map(k=>`"${k}"`).join(','); const params=keys.map((_,i)=>`$${i+1}`).join(',');
     try { const r=await state.db.query(`INSERT INTO ${table} (${columns}) VALUES (${params}) RETURNING *`,values);rows.push(r.rows[0]); }
     catch(e:any){return {data:null,error:{code:e.code,message:'isolated insert failed'}}}
    }
    return {data:rows,error:null};
   }
   let rows=(await state.db.query(`SELECT * FROM ${table}`)).rows;
   rows=rows.filter((r:any)=>filters.every(([k,v])=>r[k]===v)&&inFilters.every(([k,v])=>v.includes(r[k])));
   if(orFilter){const tests=orFilter.split(/,(?![^()]*\))/);rows=rows.filter((r:any)=>tests.some(test=>{
     const inMatch=test.match(/^(\w+)\.in\.\(([^)]*)\)$/); if(inMatch)return inMatch[2].split(',').includes(r[inMatch[1]]);
     const eqMatch=test.match(/^(\w+)\.eq\.(.*)$/); return eqMatch?String(r[eqMatch[1]])===eqMatch[2]:false;
   }));}
   rows=rows.slice(0,cap);
   if(table==='lesson_materials') rows=await Promise.all(rows.map(async(r:any)=>({...r,materials:(await state.db.query('SELECT * FROM materials WHERE id=$1',[r.material_id])).rows[0]})));
   if(table==='lesson_tasks') rows=await Promise.all(rows.map(async(r:any)=>{const t=(await state.db.query('SELECT id,title,prompt,task_type,difficulty,options,is_published FROM tasks WHERE id=$1',[r.task_id])).rows[0];return {...r,tasks:t}}));
   if(table==='tasks'&&!privileged) rows=rows.map(({correct_answer,explanation,...safe}:any)=>safe);
   if(table==='task_attempts'&&!privileged) rows=rows.map(({correct_answer,...safe}:any)=>safe);
   if(table==='task_attempts'&&privileged&&fields.includes('tasks(explanation)')) rows=rows.map((r:any)=>({...r,tasks:{explanation:null}}));
   return {data:rows,error:null};
  }
  return q;
 }};
}

async function setup() {
 state.db=new PGlite(); const d=state.db, f=state.fixture;
 await d.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE TABLE student_profiles(id uuid primary key,user_id uuid);
 CREATE TABLE topics(id uuid primary key,title text,subject_id uuid,is_public boolean);
 CREATE TABLE curriculum_topic_meta(topic_id uuid primary key,review_status text);
 CREATE TABLE materials(id uuid primary key,title text,status text,topic_id uuid,is_public boolean,difficulty int,program_id uuid,subject_id uuid,content_text text,material_type text,description text,source_url text,source_name text,license_note text,license_type text,learning_objective_id uuid,content_md5 text);
 CREATE TABLE material_topic_links(material_id uuid,topic_id uuid,link_type text,link_source text,linked_by uuid,PRIMARY KEY(material_id,topic_id));
 CREATE TABLE learning_objectives(id uuid primary key,topic_id uuid,status text,is_public boolean);
 CREATE TABLE tasks(id uuid primary key,title text,prompt text,options jsonb,topic_id uuid,task_type text,program_id uuid,subject_id uuid,answer_type text,explanation text,is_published boolean,correct_answer jsonb,exam_task_number int,learning_objective_id uuid,difficulty text,source_url text,source_name text);
 CREATE TABLE learning_paths(id uuid primary key,student_profile_id uuid,user_id uuid,title text,description text,goal text,start_date date,end_date date,status text,generated_by text);
 CREATE TABLE learning_path_items(id uuid primary key,learning_path_id uuid,student_profile_id uuid,user_id uuid,subject_id uuid,program_id uuid,topic_id uuid,title text,description text,priority int,order_index int,planned_date date,duration_minutes int,status text,learning_objective_id uuid);
 CREATE TABLE lessons(id uuid primary key,user_id uuid,student_profile_id uuid,learning_path_id uuid,learning_path_item_id uuid,subject_id uuid,topic_id uuid,program_id uuid,learning_objective_id uuid,lesson_date date,title text,goal text,description text,duration_minutes int,status text default 'planned');
 CREATE UNIQUE INDEX ON lessons(learning_path_item_id) WHERE learning_path_item_id IS NOT NULL;
 CREATE TABLE lesson_materials(id uuid default gen_random_uuid(),lesson_id uuid,material_id uuid,order_index int,is_required boolean,user_id uuid);
 CREATE TABLE lesson_tasks(id uuid default gen_random_uuid(),lesson_id uuid,task_id uuid,order_index int,points int,is_required boolean,user_id uuid);
 CREATE TABLE task_attempts(id uuid primary key,user_id uuid,student_profile_id uuid,lesson_id uuid,task_id uuid,task_key text,prompt_snapshot text,subject_id uuid,topic_id uuid,learning_objective_id uuid,student_answer jsonb,correct_answer jsonb,is_correct boolean,points_awarded int,max_points int,checked_by text,mistake_type text,validated_by_server boolean);
 CREATE UNIQUE INDEX ON task_attempts(user_id,lesson_id,task_id) WHERE lesson_id IS NOT NULL AND task_id IS NOT NULL AND validated_by_server;
 CREATE TABLE lesson_results(id uuid,lesson_id uuid);
 CREATE TABLE student_topic_progress(student_profile_id uuid,topic_id uuid,mastery_score int,status text,mistakes_count int);
 CREATE TABLE calendar_events(id uuid primary key,user_id uuid,student_profile_id uuid,event_type text,lesson_id uuid,subject_id uuid,topic_id uuid,title text,event_date date,duration_minutes int,status text);`);
 await d.exec(readFileSync('supabase/migrations/20261118144500_dat04_initialize_lesson_assignments.sql','utf8'));
 await d.query('INSERT INTO student_profiles VALUES($1,$2)',[profile,user]);
 await d.query('INSERT INTO topics VALUES($1,$2,$3,$4)',[f.approved_topic.id,f.approved_topic.title,f.approved_topic.subject_id,f.approved_topic.is_public]);
 await d.query('INSERT INTO curriculum_topic_meta VALUES($1,$2)',[f.approved_topic.id,f.approved_topic.review_status]);
 await d.query('INSERT INTO topics VALUES($1,$2,$3,NULL)',[f.exam_topic.id,f.exam_topic.title,f.exam_topic.subject_id]);
 await d.query('INSERT INTO learning_objectives VALUES($1,$2,$3,$4)',[f.existing_objective.id,f.existing_objective.topic_id,f.existing_objective.status,f.existing_objective.is_public]);
 const m=f.material,t=f.task;
 await d.query('INSERT INTO materials VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)',[m.id,m.title,m.status,m.topic_id,m.is_public,m.difficulty,m.program_id,m.subject_id,m.content_text,m.material_type,m.description,m.source_url,m.source_name,m.license_note,m.license_type,m.learning_objective_id,m.content_md5]);
 await d.query('INSERT INTO tasks VALUES($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17)',[t.id,'',t.prompt,JSON.stringify(t.options),t.topic_id,t.task_type,t.program_id,t.subject_id,t.answer_type,t.explanation,t.is_published,JSON.stringify(t.correct_answer),t.exam_task_number,t.learning_objective_id,'medium',t.source_url,t.source_name]);
 await d.query('INSERT INTO learning_objectives VALUES($1,$2,$3,true)',[objective,f.approved_topic.id,'published']);
 await d.query('UPDATE tasks SET learning_objective_id=$1 WHERE id=$2',[objective,t.id]);
 state.admin=client(true);
 const linked=await (linkMaterialToApprovedTopic as any)({data:{material_id:m.id,topic_id:f.approved_topic.id},context:{userId:admin,supabase:client(true)}});
 expect(linked.existing).toBe(false);
 return client(false);
}

// Private fixtures are never read on CI, even if that environment is misconfigured.
const fixturePath=process.env.CI ? undefined : process.env.PATHY_PRIVATE_LESSON_FIXTURE;
describe.skipIf(!fixturePath)('private real first module (local only)',()=>{
 beforeAll(()=>{state.fixture=JSON.parse(readFileSync(fixturePath!,'utf8'));});
 afterAll(async()=>{if(state.db)await state.db.close()});
 it.each(['correct','incorrect'])('%s submission persists and reopens safely',async(kind)=>{
  const sb=await setup(), f=state.fixture;
  try {
   const generated=await (generateLearningPath as any)({data:{topic_id:f.approved_topic.id,weeks:4},context:{userId:user,supabase:sb}});
   expect(generated.ok).toBe(true); expect(Boolean(generated.first_lesson_id)).toBe(true);
   const id=generated.first_lesson_id;
   const detail=()=> (getLessonDetail as any)({data:{lesson_id:id},context:{userId:user,supabase:sb}});
   const opened=await detail();
   expect(opened.materials.length).toBe(1);expect(opened.tasks.length).toBe(1);
   expect(opened.materials[0].materials.id===f.material.id).toBe(true);
   expect(opened.tasks[0].tasks.id===f.task.id).toBe(true);
   expect(hash(opened.materials[0].materials.content_text)===hash(f.material.content_text)).toBe(true);
   expect(hash(opened.tasks[0].tasks.prompt)===hash(f.task.prompt)).toBe(true);
   expect('correct_answer' in opened.tasks[0].tasks).toBe(false);
   const visible=await sb.from('tasks').select('*').eq('id',f.task.id);
   expect('correct_answer' in visible.data[0]).toBe(false);
   await expect(sb.from('tasks').select('correct_answer').eq('id',f.task.id)).rejects.toThrow('client requested answer key');
   const answer=kind==='correct'?String(f.task.correct_answer):'__incorrect_test_value__';
   const send=(value:string)=>(submitLessonTaskAttempt as any)({data:{lesson_id:id,task_id:f.task.id,student_answer:value},context:{userId:user,supabase:sb}});
   const first=await send(answer);expect(first.is_correct).toBe(kind==='correct');expect(first.already_submitted).toBe(false);
   const repeat=await send('__different_retry__');expect(repeat.is_correct).toBe(kind==='correct');expect(repeat.already_submitted).toBe(true);
   const reopened=await detail();expect(reopened.attempts.length).toBe(1);expect(reopened.attempts[0].is_correct).toBe(kind==='correct');
   expect((await state.db.query('SELECT count(*)::int AS n FROM task_attempts')).rows[0].n).toBe(1);
   const row=(await state.db.query('SELECT topic_id FROM tasks WHERE id=$1',[f.task.id])).rows[0];expect(row.topic_id===f.exam_topic.id).toBe(true);
   const original=(await state.db.query('SELECT topic_id,learning_objective_id FROM materials WHERE id=$1',[f.material.id])).rows[0];
   expect(original.topic_id===f.exam_topic.id && original.learning_objective_id===f.material.learning_objective_id).toBe(true);
  } finally {await state.db.close();state.db=null;}
 });
});
