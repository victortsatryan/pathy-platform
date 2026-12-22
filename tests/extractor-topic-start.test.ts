import { beforeEach, expect, it, vi } from 'vitest';
const state=vi.hoisted(()=>({approved:true, publicTopic:true, material:true, linkedRows:[] as any[], existingLesson:null as null | {id:string;learning_path_id:string;status:string}, writes:[] as any[], reads:[] as any[], build:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const c={middleware:()=>c,inputValidator:()=>c,handler:(f:unknown)=>f};return c;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{}}));
vi.mock('@/lib/lesson.functions',()=>({buildLessonFromPathItemForUser:state.build}));
import { generateLearningPath } from '../src/lib/learning-path.functions';
const topic='cae9f1bd-11c0-413b-8df4-dc932d86a9e9', material='a0000000-0000-4000-8000-000000000001', subject='b0000000-0000-4000-8000-000000000001';
function client() { return { from:(table:string)=>{
 let action='select', payload:any, projection=''; const q:any={
  select:(fields:string)=>{projection=fields;return q;},eq:(key:string,value:any)=>{state.reads.push({table,key,value});return q;},in:()=>q,or:()=>q,not:()=>q,neq:()=>q,order:()=>q,limit:()=>q,
  insert:(value:any)=>{action='insert';payload=value;state.writes.push({table,value});return q;},
  maybeSingle:async()=>({data:table==='student_profiles'?{id:'profile'}:table==='topics'?{id:topic,title:'Тема',subject_id:subject,is_public:state.publicTopic}:table==='curriculum_topic_meta'?{review_status:state.approved?'approved':'draft'}:table==='lessons'?state.existingLesson:null,error:null}),
  single:async()=>({data:table==='learning_paths'?{id:'path'}:null,error:null}),
  then:(resolve:any)=>{
    if(table==='material_topic_links') return resolve({data:projection.includes('materials!inner')?state.linkedRows:[{material_id:material}],error:null});
    if(table==='student_topic_progress') return resolve({data:[],error:null});
    if(table==='curriculum_topic_meta') return resolve({data:state.approved?[{topic_id:topic}]:[],error:null});
    if(table==='topics') return resolve({data:state.publicTopic?[{id:topic,title:'Тема',subject_id:subject}]:[],error:null});
    if(table==='learning_paths' && action==='select') return resolve({data:[],error:null});
    if(table==='materials') return resolve({data:projection==='topic_id,subject_id'?[]:state.material?[{id:material}]:[],error:null});
    if(table==='learning_path_items' && action==='insert') return resolve({data:payload.map((v:any)=>({...v,id:'item'})),error:null});
    if(table==='calendar_events' && action==='insert') return resolve({data:null,error:null});
    throw Error(`unexpected ${table}/${action}`);
  }
 }; return q;
} };}
beforeEach(()=>{state.approved=true;state.publicTopic=true;state.material=true;state.existingLesson=null;state.linkedRows=[];state.reads=[];state.writes=[];state.build.mockReset();state.build.mockResolvedValue({lesson_id:'lesson'});});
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

// Issue #48: a new learner has no diagnostic/progress and the only published
// material retains its source exam topic. Its explicit teaching link must count.
it('includes an approved public editor-linked teaching topic in the main route without diagnostics',async()=>{
 state.linkedRows=[{topic_id:topic,materials:{subject_id:subject},topics:{subject_id:subject}}];
 const result=await (generateLearningPath as any)({data:{subject_id:subject,weeks:4},context:{userId:'student',supabase:client()}});
 expect(result).toMatchObject({ok:true,items_count:1,first_lesson_id:'lesson'});
 expect(state.writes.find(w=>w.table==='learning_paths').value.generated_by).toBe('system');
 expect(state.writes.find(w=>w.table==='learning_path_items').value[0].topic_id).toBe(topic);
 expect(state.reads).toEqual(expect.arrayContaining([
  {table:'material_topic_links',key:'link_source',value:'explicit_admin'},
  {table:'material_topic_links',key:'materials.status',value:'published'},
  {table:'material_topic_links',key:'materials.is_public',value:true},
  {table:'material_topic_links',key:'topics.is_public',value:true},
  {table:'curriculum_topic_meta',key:'review_status',value:'approved'},
 ]));
});
it.each(['unapproved','private','wrong-subject'])('rejects %s linked candidates in main route',async(kind)=>{
 state.linkedRows=[{topic_id:topic,materials:{subject_id:kind==='wrong-subject'?'other':subject},topics:{subject_id:subject}}];
 if(kind==='unapproved') state.approved=false;
 if(kind==='private') state.publicTopic=false;
 const result=await (generateLearningPath as any)({data:{subject_id:subject,weeks:4},context:{userId:'student',supabase:client()}});
 expect(result).toMatchObject({ok:false,reason:'no_topics'});
 expect(state.writes).toEqual([]);
});
