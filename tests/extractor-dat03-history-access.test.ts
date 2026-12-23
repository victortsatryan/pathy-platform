import { beforeEach, describe, expect, it, vi } from "vitest";
const state=vi.hoisted(()=>({actor:"owner",linked:false,reads:0,withdrawn:false}));
vi.mock("@tanstack/react-start",()=>({createServerFn:()=>{const c={middleware:()=>c,inputValidator:()=>c,handler:(fn:unknown)=>fn};return c;}}));
vi.mock("@/integrations/supabase/auth-middleware",()=>({requireSupabaseAuth:{}}));
vi.mock("@/integrations/supabase/client.server",()=>({supabaseAdmin:{from:(name:string)=>{
  state.reads++;
  const task={id:"task",prompt:"Old prompt",is_published:false,revision_state:state.withdrawn?"archived":"deprecated",revision_events:[{successor_id:"new-task"}]};
  const material={id:"material",title:"Old material",content_text:"Old text",status:"archived",is_public:false,revision_state:state.withdrawn?"archived":"deprecated",revision_events:[{successor_id:"new-material"}]};
  const data=name==="lesson_materials"?[{id:"lm",materials:material}]:name==="lesson_tasks"?[{id:"lt",tasks:task}]:name==="task_attempts"?[{task_id:"task",correct_answer:"old key",tasks:{explanation:"Old explanation"}}]:name==="materials"?material:null;
  const q:any={select:()=>q,eq:()=>q,order:()=>q,in:()=>q,maybeSingle:async()=>({data,error:null}),then:(resolve:any)=>resolve({data,error:null})};return q;
}}}));
import { getLessonDetail } from "../src/lib/lesson.functions";
import { getMaterialDetail } from "../src/lib/materials.functions";
const context=()=>({userId:state.actor,supabase:{rpc:async()=>({data:state.linked,error:null}),from:(name:string)=>{
  const data=name==="lessons"?{id:"lesson",user_id:"owner",status:"completed"}:name==="lesson_materials"&&(state.actor==="owner"||state.linked)?[{lesson_id:"lesson",user_id:"owner"}]:name==="task_attempts"?[{task_id:"task",is_correct:true,student_answer:"old key",validated_by_server:true}]:null;
  const q:any={select:()=>q,eq:()=>q,limit:()=>q,single:async()=>({data,error:null}),maybeSingle:async()=>({data,error:null}),then:(resolve:any)=>resolve({data,error:null})};return q;
}}});
beforeEach(()=>{state.actor="owner";state.linked=false;state.reads=0;state.withdrawn=false});
const lesson=()=> (getLessonDetail as any)({data:{lesson_id:"lesson"},context:context()});
const material=()=> (getMaterialDetail as any)({data:{material_id:"material"},context:context()});
describe("assigned revision history handlers",()=>{
  it("returns the exact old text and prompt and only the verified attempt key",async()=>{
    const x=await lesson();
    expect(x.materials[0].materials).toEqual({id:"material",title:"Old material",content_text:"Old text"});
    expect(x.tasks[0].tasks).toEqual({id:"task",prompt:"Old prompt"});
    expect(x.attempts[0]).toMatchObject({correct_answer:"old key",explanation:"Old explanation"});
    expect((await material()).material.content_text).toBe("Old text");
  });
  it("denies unrelated viewers before any privileged read and allows a linked teacher",async()=>{
    state.actor="outsider";
    await expect(lesson()).rejects.toThrow("Forbidden");
    expect((await material()).material).toBeNull();expect(state.reads).toBe(0);
    state.linked=true;
    expect((await lesson()).tasks[0].tasks.prompt).toBe("Old prompt");
    expect((await material()).material.content_text).toBe("Old text");
  });
  it("withholds withdrawn text and keys but retains the saved correctness",async()=>{
    state.withdrawn=true;
    const x=await lesson();
    expect(x.materials[0].materials).toBeNull();expect(x.tasks[0].tasks).toBeNull();
    expect(x.attempts[0]).toMatchObject({is_correct:true,correct_answer:null,explanation:null});
    expect((await material()).material).toBeNull();
  });
});
