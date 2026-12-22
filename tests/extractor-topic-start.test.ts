import { beforeEach, expect, it, vi } from 'vitest';
const state=vi.hoisted(()=>({approved:true, publicTopic:true, material:true, existingLesson:null as null | {id:string;learning_path_id:string;status:string}, writes:[] as any[], build:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const c={middleware:()=>c,inputValidator:()=>c,handler:(f:unknown)=>f};return c;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{}}));
vi.mock('@/lib/lesson.functions',()=>({buildLessonFromPathItemForUser:state.build}));
import { generateLearningPath } from '../src/lib/learning-path.functions';
const topic='cae9f1bd-11c0-413b-8df4-dc932d86a9e9', material='a0000000-0000-4000-8000-000000000001', subject='b0000000-0000-4000-8000-000000000001';
function client() { return { from:(table:string)=>{
 let action='select', payload:any; const q:any={
  select:()=>q,eq:()=>q,in:()=>q,or:()=>q,not:()=>q,neq:()=>q,order:()=>q,limit:()=>q,
  insert:(value:any)=>{action='insert';payload=value;state.writes.push({table,value});return q;},
  maybeSingle:async()=>({data:table==='student_profiles'?{id:'profile'}:table==='topics'?{id:topic,title:'Тема',subject_id:subject,is_public:state.publicTopic}:table==='curriculum_topic_meta'?{review_status:state.approved?'approved':'draft'}:table==='lessons'?state.existingLesson:null,error:null}),
  single:async()=>({data:table==='learning_paths'?{id:'path'}:null,error:null}),
  then:(resolve:any)=>{
    if(table==='material_topic_links') return resolve({data:[{material_id:material}],error:null});
    if(table==='materials') return resolve({data:state.material?[{id:material}]:[],error:null});
    if(table==='learning_path_items' && action==='insert') return resolve({data:payload.map((v:any)=>({...v,id:'item'})),error:null});
    if(table==='calendar_events' && action==='insert') return resolve({data:null,error:null});
    throw Error(`unexpected ${table}/${action}`);
  }
 }; return q;
} };}
beforeEach(()=>{state.approved=true;state.publicTopic=true;state.material=true;state.existingLesson=null;state.writes=[];state.build.mockReset();state.build.mockResolvedValue({lesson_id:'lesson'});});
it('starts the selected linked topic without diagnostic or overwriting older paths',async()=>{
 const result=await (generateLearningPath as any)({data:{topic_id:topic,weeks:4},context:{userId:'student',supabase:client()}});
 expect(result).toMatchObject({ok:true,first_lesson_id:'lesson',items_count:1});
 const path=state.writes.find(w=>w.table==='learning_paths').value;
 expect(path).toMatchObject({generated_by:'single_topic',title:'Тема: Тема',status:'active'});
 const item=state.writes.find(w=>w.table==='learning_path_items').value[0];
 expect(item).toMatchObject({topic_id:topic,description:'Уровень пока не определён'});
 expect(state.writes.map(w=>w.table)).toEqual(['learning_paths','learning_path_items','calendar_events']);
 expect(state.build).toHaveBeenCalledOnce();
});
it.each(['approval','public','material'])('fails closed when %s is unavailable',async(kind)=>{
 if(kind==='approval') state.approved=false; if(kind==='public') state.publicTopic=false; if(kind==='material') state.material=false;
 await expect((generateLearningPath as any)({data:{topic_id:topic,weeks:4},context:{userId:'student',supabase:client()}})).rejects.toThrow();
 expect(state.writes).toEqual([]);
});

it('reopens the existing lesson for the same teaching topic without creating a duplicate path or losing progress',async()=>{
 state.existingLesson={id:'previous-lesson',learning_path_id:'previous-path',status:'completed'};
 const result=await (generateLearningPath as any)({data:{topic_id:topic,weeks:4},context:{userId:'student',supabase:client()}});
 expect(result).toMatchObject({ok:true,first_lesson_id:'previous-lesson',path_id:'previous-path',resumed:true});
 expect(state.writes).toEqual([]);
 expect(state.build).not.toHaveBeenCalled();
});
