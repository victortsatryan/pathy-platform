import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { getLinkedMaterialIds, materialTopicOrFilter } from '../src/lib/extractor/topic-linking';
const lessonState=vi.hoisted(()=>({db:null as any}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const c={middleware:()=>c,inputValidator:()=>c,handler:(fn:unknown)=>fn};return c;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{rpc:async(name:string,args:any)=>{
  try {await lessonState.db.exec('RESET ROLE');const value=await lessonState.db.query(`SELECT public.${name}($1,$2,$3::uuid[],$4::uuid[]) AS v`,[args.p_lesson_id,args.p_user_id,args.p_material_ids,args.p_task_ids]);return {data:value.rows[0].v,error:null};}
  catch(error:any){return {data:null,error};}finally{await lessonState.db.exec('SET ROLE authenticated');}
}}}));
import { buildLessonFromPathItem } from '../src/lib/lesson.functions';

const admin='00000000-0000-4000-8000-000000000001', other='00000000-0000-4000-8000-000000000002', student='00000000-0000-4000-8000-000000000003';
const job='10000000-0000-4000-8000-000000000001', subject='20000000-0000-4000-8000-000000000001', topic='30000000-0000-4000-8000-000000000001';
const primary='30000000-0000-4000-8000-000000000002';
const m1='40000000-0000-4000-8000-000000000001', m2='40000000-0000-4000-8000-000000000002', lesson='50000000-0000-4000-8000-000000000001', sha='a'.repeat(64), content='Учебный текст';

async function fixture(){
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
 CREATE TYPE public.app_role AS ENUM ('admin','student');
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE FUNCTION public.has_role(u uuid,r public.app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT u IN ('${admin}'::uuid,'${other}'::uuid) AND r='admin'::public.app_role $$;
 CREATE TABLE public.extractor_jobs(id uuid PRIMARY KEY,subject_id uuid,status text,file_sha256 text,rights_basis text);
 CREATE TABLE public.topics(id uuid PRIMARY KEY,subject_id uuid);
 CREATE TABLE public.curriculum_topic_meta(topic_id uuid PRIMARY KEY,review_status text);
 CREATE TABLE public.materials(id uuid PRIMARY KEY,subject_id uuid,topic_id uuid,status text,is_public bool,content_text text,extractor_metadata jsonb);
 CREATE TABLE public.extractor_job_units(id uuid PRIMARY KEY,job_id uuid REFERENCES public.extractor_jobs(id),material_id uuid REFERENCES public.materials(id),unit_id text,raw jsonb,publish_state text,review_choice text,reviewed_text text,reviewed_by uuid,reviewed_at timestamptz);
 CREATE TABLE public.lessons(id uuid PRIMARY KEY,user_id uuid,status text);
 CREATE TABLE public.lesson_materials(lesson_id uuid,material_id uuid REFERENCES public.materials(id),user_id uuid,order_index int DEFAULT 0,is_required boolean DEFAULT true);
 CREATE TABLE public.lesson_tasks(lesson_id uuid,task_id uuid,order_index int,points int,is_required boolean,user_id uuid);
 CREATE TABLE public.task_attempts(lesson_id uuid); CREATE TABLE public.lesson_results(lesson_id uuid);
 CREATE TABLE public.material_topic_links(material_id uuid REFERENCES public.materials(id),topic_id uuid REFERENCES public.topics(id),link_type text,link_source text,linked_by uuid,linked_at timestamptz,PRIMARY KEY(material_id,topic_id));
 GRANT DELETE ON public.material_topic_links TO authenticated;
 INSERT INTO public.extractor_jobs VALUES('${job}','${subject}','published','${sha}','licensed');
 INSERT INTO public.topics VALUES('${topic}','${subject}'),('${primary}','${subject}'); INSERT INTO public.curriculum_topic_meta VALUES('${topic}','approved');`);
 for (const [id,unit,rec] of [[m1,'u1','60000000-0000-4000-8000-000000000001'],[m2,'u2','60000000-0000-4000-8000-000000000002']]) {
  const meta={job_id:job,unit_id:unit,source_sha256:sha,role:'student_material',review_status:'human_approved_original'};
  const raw={unit_id:unit,role:'student_material',source:{sha256:sha},content_text:content};
  await db.query('INSERT INTO public.materials VALUES($1,$2,$3,$4,true,$5,$6::jsonb)',[id,subject,primary,'published',content,JSON.stringify(meta)]);
  await db.query('INSERT INTO public.extractor_job_units VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,NULL,$8,now())',[rec,job,id,unit,JSON.stringify(raw),'published','keep_original',admin]);
 }
 await db.exec(readFileSync('supabase/migrations/20261129062629_lib02_atomic_material_topic_links.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261118144500_dat04_initialize_lesson_assignments.sql','utf8'));
 await db.exec(`SET request.jwt.claim.sub='${admin}'; SET ROLE authenticated;`);
 return db;
}
const call=(db:PGlite,ids:string[],action:string,target:string|null=topic)=>(db.query<any>('SELECT public.lib02_change_material_topic_links($1,$2::uuid[],$3,$4) AS v',[job,ids,target,action])).then(x=>x.rows[0].v);
const row=(db:PGlite,id=m1)=>db.query<any>('SELECT topic_id,content_text,extractor_metadata FROM public.materials WHERE id=$1',[id]).then(x=>x.rows[0]);
// Query inspection uses an explicit reset, never a connected Supabase database.
async function owner<T>(db:PGlite,f:()=>Promise<T>){await db.exec('RESET ROLE');try{return await f()}finally{await db.exec('SET ROLE authenticated')}}
function lessonClient(d:PGlite,lessonId:string) {
 return {from:(table:string)=>{let inTypes:string[]=[];const q:any={select:()=>q,eq:()=>q,or:()=>q,order:()=>q,in:(_k:string,v:string[])=>{inTypes=v;return q;},
   single:async()=>({data:{id:'path',student_profile_id:'profile',subject_id:subject,topic_id:topic},error:null}),
   maybeSingle:async()=>({data:table==='lessons'?{id:lessonId,status:'planned'}:{mastery_score:0},error:null}),
   limit:async()=>{
     if(table==='material_topic_links')return {data:(await owner(d,()=>d.query<any>('SELECT material_id FROM public.material_topic_links WHERE topic_id=$1',[topic]))).rows,error:null};
     if(table==='materials'&&inTypes.includes('theory')){const rows=await owner(d,()=>d.query<any>(`SELECT id FROM public.materials m WHERE topic_id=$1 OR EXISTS (SELECT 1 FROM public.material_topic_links l WHERE l.material_id=m.id AND l.topic_id=$1)`,[topic]));return {data:rows.rows,error:null};}
     return {data:[],error:null};
   }};return q;}};
}

describe('atomic source-bound topic links (local PGlite, not production)',()=>{
 it('adds, removes and restores with history; repeats do not duplicate, preserving text and primary',async()=>{
  const d=await fixture();try{
   expect(await call(d,[m1],'add')).toMatchObject({changed:1,primary_changed:0});
   expect(await call(d,[m1],'add')).toMatchObject({changed:0,unchanged:1});
   let data=await owner(d,()=>row(d));expect(data.topic_id).toBe(primary);expect(data.content_text).toBe(content);expect(data.extractor_metadata.topic_assignment_history).toHaveLength(1);
   expect(await call(d,[m1],'remove')).toMatchObject({changed:1,primary_changed:0});
   expect(await call(d,[m1],'remove')).toMatchObject({changed:0,unchanged:1});
   expect(await call(d,[m1],'add')).toMatchObject({changed:1});expect(await call(d,[m1],'add')).toMatchObject({changed:0,unchanged:1});
   data=await owner(d,()=>row(d));expect(data.topic_id).toBe(primary);expect(data.content_text).toBe(content);
   expect(data.extractor_metadata.topic_assignment_history.map((x:any)=>x.action)).toEqual(['add','remove','restore']);
   expect(data.extractor_metadata.topic_assignment_history[2].restores_history_index).toBe(2);
  }finally{await d.close()}
 });
 it('rejects unreviewed, changed, private, unknown-rights and unapproved inputs with no link',async()=>{
  for(const variant of ['source','private','nested_private','review','rights','topic']) { const d=await fixture();try{
    await owner(d,async()=>{
     if(variant==='source')await d.query('UPDATE public.materials SET content_text=$1 WHERE id=$2',['изменено',m1]);
     if(variant==='private')await d.query(`UPDATE public.extractor_job_units SET raw=jsonb_set(raw,'{role}','"teacher_private"') WHERE material_id=$1`,[m1]);
     if(variant==='nested_private')await d.query(`UPDATE public.extractor_job_units SET raw=jsonb_set(raw,'{source,source_blocks}','[{"source":{"private_role":"teacher_private"}}]') WHERE material_id=$1`,[m1]);
     if(variant==='review')await d.query('UPDATE public.extractor_job_units SET reviewed_by=NULL WHERE material_id=$1',[m1]);
     if(variant==='rights')await d.query(`UPDATE public.extractor_jobs SET rights_basis='unknown' WHERE id=$1`,[job]);
     if(variant==='topic')await d.query(`UPDATE public.curriculum_topic_meta SET review_status='draft' WHERE topic_id=$1`,[topic]);
    });
    await expect(call(d,[m1],'add')).rejects.toThrow();
    const links=await owner(d,()=>d.query<any>('SELECT count(*)::int n FROM public.material_topic_links'));expect(links.rows[0].n).toBe(0);
  }finally{await d.close()} }
 },30000);
 it('denies anonymous/nonadmin and deletion of another admin link',async()=>{
  const d=await fixture();try{
   await d.exec(`SET request.jwt.claim.sub='${student}'`);await expect(call(d,[m1],'add')).rejects.toThrow('Forbidden');
   await d.exec(`SET request.jwt.claim.sub='${admin}'`);await call(d,[m1],'add');
   await d.exec(`SET request.jwt.claim.sub='${other}'`);await expect(call(d,[m1],'remove')).rejects.toThrow('another actor');
   await d.exec(`SET request.jwt.claim.sub=''`);await expect(call(d,[m1],'remove')).rejects.toThrow('Forbidden');
   const links=await owner(d,()=>d.query<any>('SELECT count(*)::int n FROM public.material_topic_links'));expect(links.rows[0].n).toBe(1);
  }finally{await d.close()}
 });
 it('revokes direct authenticated DELETE while allowing owner-checked removal through the RPC',async()=>{
  const d=await fixture();try{
   await call(d,[m1],'add');
   await expect(d.query('DELETE FROM public.material_topic_links WHERE material_id=$1 AND topic_id=$2',[m1,topic])).rejects.toThrow('permission denied');
   expect(await call(d,[m1],'remove')).toMatchObject({changed:1});
  }finally{await d.close()}
 });
 it('does not partially change links on malformed existing history',async()=>{
  const d=await fixture();try{
   await owner(d,()=>d.query(`UPDATE public.materials SET extractor_metadata=extractor_metadata||'{"topic_assignment_history":{}}'::jsonb WHERE id=$1`,[m1]));
   await expect(call(d,[m1],'add')).rejects.toThrow('Invalid history');
   const links=await owner(d,()=>d.query<any>('SELECT count(*)::int n FROM public.material_topic_links'));expect(links.rows[0].n).toBe(0);
  }finally{await d.close()}
 });
 it('serially resolves simultaneous requests through PGlite without duplicate links',async()=>{
  const d=await fixture();try{
   const responses=await Promise.all([call(d,[m1],'add'),call(d,[m1],'add')]);
   expect(responses.map(x=>x.changed).sort()).toEqual([0,1]);
   const data=await owner(d,()=>row(d));expect(data.extractor_metadata.topic_assignment_history).toHaveLength(1);
  }finally{await d.close()}
 });
 it('rolls back an entire batch when a later source fails',async()=>{
  const d=await fixture();try{
   await owner(d,()=>d.query(`UPDATE public.extractor_job_units SET reviewed_by=NULL WHERE material_id=$1`,[m2]));
   await expect(call(d,[m1,m2],'add')).rejects.toThrow('Source review mismatch');
   const state=await owner(d,()=>Promise.all([row(d),d.query<any>('SELECT count(*)::int n FROM public.material_topic_links')]));
   expect(state[0].topic_id).toBe(primary);expect(state[0].extractor_metadata.topic_assignment_history).toBeUndefined();expect(state[1].rows[0].n).toBe(0);
  }finally{await d.close()}
 });
 it('does not silently remove a primary topic',async()=>{
  const d=await fixture();try{
   await call(d,[m1],'add');await owner(d,()=>d.query('UPDATE public.materials SET topic_id=$1 WHERE id=$2',[topic,m1]));
   await expect(call(d,[m1],'remove')).rejects.toThrow('Primary topic');
   expect((await owner(d,()=>row(d))).topic_id).toBe(topic);
  }finally{await d.close()}
 });
 it('changes and clears primary atomically with compatible before/after history, without erasing secondary links',async()=>{
  const d=await fixture();try{
   await call(d,[m1],'add');
   expect(await call(d,[m1],'set_primary')).toMatchObject({changed:1,primary_changed:1});
   expect(await call(d,[m1],'set_primary')).toMatchObject({changed:0,unchanged:1});
   let data=await owner(d,()=>row(d));const ev=data.extractor_metadata.topic_assignment_history[1];
   expect(ev).toMatchObject({action:'set_primary',material_id:m1,old_topic_id:primary,new_topic_id:topic,by:admin,provenance:{job_id:job,source_sha256:sha}});
   expect(await call(d,[m1],'set_primary',null)).toMatchObject({changed:1});
   data=await owner(d,()=>row(d));expect(data.topic_id).toBeNull();expect(data.extractor_metadata.topic_assignment_history).toHaveLength(3);
   const links=await owner(d,()=>d.query<any>('SELECT * FROM public.material_topic_links'));expect(links.rows).toHaveLength(1);
  }finally{await d.close()}
 });
 it('refuses primary change after source drift or loss of admin role',async()=>{
  const d=await fixture();try{
   await owner(d,()=>d.query('UPDATE public.materials SET content_text=$1 WHERE id=$2',['altered',m1]));
   await expect(call(d,[m1],'set_primary')).rejects.toThrow('Source review mismatch');
   await d.exec(`SET request.jwt.claim.sub='${student}'`);await expect(call(d,[m1],'set_primary')).rejects.toThrow('Forbidden');
   expect((await owner(d,()=>row(d))).topic_id).toBe(primary);
  }finally{await d.close()}
 });
 it('does not restore after the reviewed source has changed',async()=>{
  const d=await fixture();try{
   await call(d,[m1],'add');await call(d,[m1],'remove');
   await owner(d,()=>d.query('UPDATE public.materials SET content_text=$1 WHERE id=$2',['altered',m1]));
   await expect(call(d,[m1],'add')).rejects.toThrow('Source review mismatch');
   const data=await owner(d,()=>row(d));expect(data.extractor_metadata.topic_assignment_history.map((x:any)=>x.action)).toEqual(['add','remove']);
  }finally{await d.close()}
 });
 it('allows an owner to remove their secondary link after publication and rights are revoked',async()=>{
  const d=await fixture();try{
   await call(d,[m1],'add');
   await owner(d,async()=>{await d.query("UPDATE public.materials SET status='draft',is_public=false WHERE id=$1",[m1]);await d.query("UPDATE public.extractor_jobs SET rights_basis='unknown' WHERE id=$1",[job]);});
   expect(await call(d,[m1],'remove')).toMatchObject({changed:1});
   const data=await owner(d,()=>row(d));expect(data.topic_id).toBe(primary);expect(data.extractor_metadata.topic_assignment_history.map((x:any)=>x.action)).toEqual(['add','remove']);
  }finally{await d.close()}
 });
 it('existing lesson selector sees added links and an assigned lesson prevents unlink',async()=>{
  const d=await fixture();try{
   await call(d,[m1],'add');
   const sb={from:()=>({select:()=>({eq:(_k:string,v:string)=>({limit:async()=>({data:(await owner(d,()=>d.query<any>('SELECT material_id FROM public.material_topic_links WHERE topic_id=$1',[v]))).rows,error:null})})})})};
   const linked=await getLinkedMaterialIds(sb,topic);expect(linked).toEqual([m1]);expect(materialTopicOrFilter(topic,linked)).toContain(m1);
   await owner(d,()=>d.query('INSERT INTO public.lesson_materials(lesson_id,material_id,user_id) VALUES($1,$2,$3)',[lesson,m1,student]));
   await expect(call(d,[m1],'remove')).rejects.toThrow('used in a lesson');
   const saved=await owner(d,()=>d.query<any>('SELECT * FROM public.lesson_materials WHERE lesson_id=$1',[lesson]));expect(saved.rows).toHaveLength(1);
   expect(await getLinkedMaterialIds(sb,topic)).toEqual([m1]);
  }finally{await d.close()}
 });
 it('actual lesson builder no longer picks a removed secondary link and preserves an older lesson',async()=>{
  const d=await fixture();lessonState.db=d;
  const fresh='50000000-0000-4000-8000-000000000002';
  try{
   await owner(d,async()=>{await d.query('INSERT INTO public.lessons VALUES($1,$2,$3),($4,$2,$3)',[lesson,student,'planned',fresh]);await d.query('INSERT INTO public.lesson_materials(lesson_id,material_id,user_id) VALUES($1,$2,$3)',[lesson,m2,student]);});
   await call(d,[m1],'add');
   const before=await owner(d,()=>d.query<any>('SELECT material_id FROM public.material_topic_links WHERE topic_id=$1',[topic]));expect(before.rows.map(x=>x.material_id)).toContain(m1);
   await call(d,[m1],'remove');
   const result=await (buildLessonFromPathItem as any)({data:{path_item_id:'path'},context:{userId:student,supabase:lessonClient(d,fresh)}});
   expect(result).toMatchObject({lesson_id:fresh,materials:0});
   const history=await owner(d,()=>d.query<any>('SELECT lesson_id,material_id FROM public.lesson_materials ORDER BY lesson_id'));
   expect(history.rows).toEqual([{lesson_id:lesson,material_id:m2}]);
  }finally{await d.close()}
 });
 it('actual lesson builder selects a linked unit and later unlink is refused without altering the lesson',async()=>{
  const d=await fixture();lessonState.db=d;
  try{
   await owner(d,()=>d.query('INSERT INTO public.lessons VALUES($1,$2,$3)',[lesson,student,'planned']));
   await call(d,[m1],'add');
   const result=await (buildLessonFromPathItem as any)({data:{path_item_id:'path'},context:{userId:student,supabase:lessonClient(d,lesson)}});
   expect(result).toMatchObject({lesson_id:lesson,materials:1});
   await expect(call(d,[m1],'remove')).rejects.toThrow('used in a lesson');
   const rows=await owner(d,()=>d.query<any>('SELECT lesson_id,material_id FROM public.lesson_materials'));
   expect(rows.rows).toEqual([{lesson_id:lesson,material_id:m1}]);
  }finally{await d.close()}
 });
});
