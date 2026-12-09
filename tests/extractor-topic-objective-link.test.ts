import { expect, it, vi } from 'vitest';
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const c={middleware:()=>c,inputValidator:()=>c,handler:(f:unknown)=>f};return c;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
import { linkMaterialToApprovedTopic } from '../src/lib/content-catalog.functions';
import { PGlite } from '@electric-sql/pglite';

// Isolated synthetic database: IDs reproduce the requested relationships, not
// copies of either real record or evidence that their live content was read.
it('links an unassigned task via an isolated published objective and preserves its exam topic', async () => {
 const db = new PGlite();
 const topic='cae9f1bd-11c0-413b-8df4-dc932d86a9e9', exam='eb63f15b-f05d-402b-8007-61a90bb9cee9';
 const task='7555fbec-be84-49c4-a61d-7cd4bc6b9804', material='732e8911-ee6f-440a-a334-47811427c84c';
 const objective='b0000000-0000-4000-8000-000000000001';
 try {
  await db.exec(`CREATE TABLE learning_objectives(id uuid PRIMARY KEY,topic_id uuid,status text,is_public boolean);
   CREATE TABLE tasks(id uuid PRIMARY KEY,topic_id uuid,learning_objective_id uuid REFERENCES learning_objectives(id),is_published boolean);
   CREATE TABLE material_topic_links(material_id uuid,topic_id uuid,link_type text,link_source text,linked_by text,PRIMARY KEY(material_id,topic_id));
   CREATE TABLE materials(id uuid,subject_id uuid,status text,is_public boolean);
   CREATE TABLE topics(id uuid,subject_id uuid,is_public boolean);
   CREATE TABLE curriculum_topic_meta(topic_id uuid,review_status text);`);
  await db.query('INSERT INTO tasks VALUES($1,$2,NULL,true)',[task,exam]);
  await db.query('INSERT INTO learning_objectives VALUES($1,$2,$3,true)',[objective,topic,'published']);
  const subject='c0000000-0000-4000-8000-000000000001';
  await db.query('INSERT INTO materials VALUES($1,$2,$3,true)',[material,subject,'published']);
  await db.query('INSERT INTO topics VALUES($1,$2,true)',[topic,subject]);
  await db.query('INSERT INTO curriculum_topic_meta VALUES($1,$2)',[topic,'approved']);
  const sb={rpc:async (_name:string, args:any)=>({data:args._role==='admin',error:null}),from:(table:string)=>{
    const where:Record<string,string>={};
    const q:any={select:()=>q,eq:(key:string,value:string)=>{where[key]=value;return q;},
      maybeSingle:async()=>{
        const query:Record<string,[string,unknown[]]>={materials:['SELECT * FROM materials WHERE id=$1',[where.id]],topics:['SELECT * FROM topics WHERE id=$1',[where.id]],curriculum_topic_meta:['SELECT * FROM curriculum_topic_meta WHERE topic_id=$1',[where.topic_id]],material_topic_links:['SELECT * FROM material_topic_links WHERE material_id=$1 AND topic_id=$2',[where.material_id,where.topic_id]]};
        const [sql,params]=query[table];const result=await db.query(sql,params);return {data:result.rows[0]??null,error:null};
      },
      insert:async (row:any)=>{await db.query('INSERT INTO material_topic_links VALUES($1,$2,$3,$4,$5)',[row.material_id,row.topic_id,row.link_type,row.link_source,row.linked_by]);return {error:null};}};return q;}};
  expect(await (linkMaterialToApprovedTopic as any)({data:{material_id:material,topic_id:topic},context:{userId:'synthetic-admin',supabase:sb}})).toMatchObject({existing:false});
  expect(await (linkMaterialToApprovedTopic as any)({data:{material_id:material,topic_id:topic},context:{userId:'synthetic-admin',supabase:sb}})).toMatchObject({existing:true});
  const selected=()=>db.query('SELECT t.id FROM tasks t JOIN learning_objectives lo ON t.learning_objective_id=lo.id WHERE lo.topic_id=$1 AND lo.status=$2 AND lo.is_public AND t.is_published',[topic,'published']);
  expect((await selected()).rows).toHaveLength(0);
  await db.query('UPDATE tasks SET learning_objective_id=$1 WHERE id=$2',[objective,task]);
  expect((await selected()).rows).toEqual([{id:task}]);
  expect((await db.query('SELECT topic_id FROM tasks WHERE id=$1',[task])).rows).toEqual([{topic_id:exam}]);
  expect((await db.query('SELECT material_id FROM material_topic_links WHERE topic_id=$1',[topic])).rows).toEqual([{material_id:material}]);
 } finally { await db.close(); }
});
