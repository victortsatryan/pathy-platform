import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
const state = vi.hoisted(()=>({db:null as any}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const c={middleware:()=>c,inputValidator:()=>c,handler:(f:unknown)=>f};return c;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from:(name:string)=>query(name)}}));
import { generateLearningPath } from '../src/lib/learning-path.functions';
const user='00000000-0000-0000-0000-000000000001', lesson='40000000-0000-0000-0000-000000000001';
function query(table:string) {
 let action='select', payload:any; const equal:Record<string,any>={}, notEqual:Record<string,any>={};
 const q:any={select:()=>q,eq:(k:string,v:any)=>{equal[k]=v;return q;},neq:(k:string,v:any)=>{notEqual[k]=v;return q;},in:()=>q,not:()=>q,order:()=>q,insert:(v:any)=>{action='insert';payload=v;return q;},update:(v:any)=>{action='update';payload=v;return q;},limit:()=>q,
   maybeSingle:async()=>({data:{id:'profile'},error:null}),single:async()=>({data:null,error:{message:'stop after archive'}}),
   then:(resolve:(x:any)=>void)=>Promise.resolve((async()=>{
     if(table==='student_topic_progress') return {data:[{topic_id:'topic',subject_id:'subject',status:'weak',mastery_score:10,mistakes_count:0}],error:null};
     if(table==='materials' || table==='material_topic_links') return {data:[],error:null};
     if(table==='learning_paths' && action==='select') return {data:[{id:'old-path'}],error:null};
     if(table==='lessons' && action==='select') return {data:[{id:lesson,status:'planned'}],error:null}; // stale snapshot: completion commits before UPDATE
     if(table==='lessons' && action==='update') {
       let sql='UPDATE lessons SET status=$1 WHERE id=$2 AND user_id=$3'; const params=[payload.status,lesson,equal.user_id];
       if(notEqual.status!==undefined){sql+=' AND status<>$4';params.push(notEqual.status);}
       await state.db.query(sql,params); return {data:null,error:null};
     }
     if(table==='calendar_events' || table==='learning_path_items' || table==='learning_paths') return {data:[],error:null};
     throw Error(`unexpected ${table} ${action}`);
   })()).then(resolve)}; return q;
}
beforeAll(async()=>{state.db=new PGlite();await state.db.exec(`CREATE TABLE lessons(id uuid PRIMARY KEY,user_id uuid,status text); CREATE TABLE lesson_results(lesson_id uuid,score int); INSERT INTO lessons VALUES('${lesson}','${user}','completed'); INSERT INTO lesson_results VALUES('${lesson}',42);`)});
afterAll(async()=>state.db.close());
it('does not reschedule a lesson completed after the archive lookup',async()=>{
 const sb={from:query};
 await expect((generateLearningPath as any)({data:{weeks:4},context:{userId:user,supabase:sb}})).rejects.toThrow('stop after archive');
 expect((await state.db.query('SELECT status FROM lessons WHERE id=$1',[lesson])).rows[0].status).toBe('completed');
 expect((await state.db.query('SELECT score FROM lesson_results WHERE lesson_id=$1',[lesson])).rows[0].score).toBe(42);
});
it('still reschedules an unfinished lesson',async()=>{
 await state.db.query('UPDATE lessons SET status=$1 WHERE id=$2',['planned',lesson]);
 await expect((generateLearningPath as any)({data:{weeks:4},context:{userId:user,supabase:{from:query}}})).rejects.toThrow('stop after archive');
 expect((await state.db.query('SELECT status FROM lessons WHERE id=$1',[lesson])).rows[0].status).toBe('rescheduled');
});
