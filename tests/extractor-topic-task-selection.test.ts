import { expect, it, vi } from 'vitest';
const state=vi.hoisted(()=>({filter:'',filters:[] as string[],rpc:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const c={middleware:()=>c,inputValidator:()=>c,handler:(f:unknown)=>f};return c;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{rpc:state.rpc}}));
import { buildLessonFromPathItemForUser } from '../src/lib/lesson.functions';
const topic='cae9f1bd-11c0-413b-8df4-dc932d86a9e9', mat='a0000000-0000-4000-8000-000000000001', lo='b0000000-0000-4000-8000-000000000001', task='c0000000-0000-4000-8000-000000000001';
it('selects linked material and a task via published objective without changing its exam-format topic',async()=>{
 const sb={from:(table:string)=>{const q:any={select:()=>q,eq:(k:string,v:unknown)=>{state.filters.push(`${table}.${k}=${v}`);return q;},or:(v:string)=>{if(table==='tasks')state.filter=v;return q;},in:()=>q,order:()=>q,
   single:async()=>({data:{id:'item',student_profile_id:'profile',subject_id:'subject',topic_id:topic},error:null}),
   maybeSingle:async()=>({data:table==='lessons'?{id:'lesson',status:'planned'}:{mastery_score:0},error:null}),
   limit:async()=>({data:table==='material_topic_links'?[{material_id:mat}]:table==='materials'?[{id:mat}]:table==='tasks'?[{id:task}]:[],error:null}),
   then:(resolve:any)=>resolve({data:table==='learning_objectives'?[{id:lo}]:[],error:null})};return q;}};
 state.rpc.mockResolvedValue({data:{lesson_id:'lesson'},error:null});
 await buildLessonFromPathItemForUser({userId:'student',supabase:sb},'item');
 expect(state.filters).toContain(`learning_objectives.topic_id=${topic}`);
 expect(state.filters).toContain('learning_objectives.status=published');
 expect(state.filters).toContain('learning_objectives.is_public=true');
 expect(state.filters).toContain('tasks.is_published=true');
 expect(state.filter).toContain(`topic_id.eq.${topic}`);
 expect(state.filter).toContain(`learning_objective_id.in.(${lo})`);
 expect(state.rpc).toHaveBeenCalledWith('initialize_lesson_assignments',expect.objectContaining({p_material_ids:[mat],p_task_ids:[task]}));
});
