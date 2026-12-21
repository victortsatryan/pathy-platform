import { beforeEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ lessons: [] as any[], events: [] as any[], build: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => { const c={middleware:()=>c,inputValidator:()=>c,handler:(fn:unknown)=>fn}; return c; } }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth:{} }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin:{} }));
vi.mock('@/lib/lesson.functions', () => ({ buildLessonFromPathItemForUser:state.build }));
import { generateCalendarFromLearningPath } from '../src/lib/learning-path.functions';
const item={id:'item',subject_id:'subject',topic_id:'topic',title:'Lesson',planned_date:'2026-12-07',duration_minutes:60};
function context() { return {userId:'student',supabase:{from:(table:string) => {
  let inserted:any;
  const q:any={select:()=>q,eq:()=>q,neq:()=>q,in:()=>q,insert:(rows:any)=>{inserted=rows;return q;},
    maybeSingle:async()=>({data:{id:'profile'},error:null}),
    then:(resolve:any)=>{
      if(table==='calendar_events' && inserted) { state.events.push(...inserted); return resolve({data:null,error:null}); }
      return resolve({data:table==='learning_path_items'?[item]:table==='lessons'?state.lessons:table==='calendar_events'?state.events:[],error:null});
    }}; return q;
}}}; }
beforeEach(()=>{state.lessons=[];state.events=[];state.build.mockReset();state.build.mockImplementation(async (_ctx,id)=>{state.lessons.push({id:'lesson',learning_path_item_id:id,lesson_date:item.planned_date,title:item.title,student_profile_id:'profile',status:'planned'});return {lesson_id:'lesson'};});});
it('uses the existing initializer for missing calendar lessons and reuses them on retry',async()=>{
  const call=()=> (generateCalendarFromLearningPath as any)({data:{path_id:'path'},context:context()});
  expect(await call()).toEqual({created:1});
  expect(await call()).toEqual({created:0});
  expect(state.build).toHaveBeenCalledOnce();
  expect(state.lessons).toHaveLength(1);
  expect(state.events).toHaveLength(1);
});
