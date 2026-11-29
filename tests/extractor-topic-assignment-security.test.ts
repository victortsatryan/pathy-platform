import { describe, expect, it, vi } from 'vitest';
const state=vi.hoisted(()=>({db:null as any}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:new Proxy({}, {get:(_t,k)=>state.db[k]})}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const c={middleware:()=>c,inputValidator:()=>c,handler:(fn:unknown)=>fn};return c;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
import { setPublishedExtractorMaterialsTopic, addPublishedExtractorMaterialTopicLinks, removePublishedExtractorMaterialTopicLinks, getPublishedExtractorMaterials } from '../src/lib/extractor/jobs.functions';
type Row=Record<string,any>;
const job='job', subject='subject', topic='topic', sha='a'.repeat(64), text='Текст учебной единицы';
function setup(admin=true) {
  const tables:Record<string,Row[]>={
    extractor_jobs:[{id:job,status:'published',subject_id:subject,file_sha256:sha,rights_basis:'licensed'}],
    topics:[{id:topic,subject_id:subject}],curriculum_topic_meta:[{topic_id:topic,review_status:'approved'}],
    materials:[{id:'m',title:'Source',material_type:'theory',subject_id:subject,topic_id:null,content_text:text,status:'published',is_public:true,extractor_metadata:{job_id:job,unit_id:'u',source_sha256:sha,role:'student_material',review_status:'human_approved_original'}}],
    extractor_job_units:[{id:'r',job_id:job,unit_id:'u',material_id:'m',publish_state:'published',review_choice:'keep_original',reviewed_by:'admin',reviewed_at:'2026-11-25',raw:{unit_id:'u',role:'student_material',source:{sha256:sha},content_text:text}}],
    lesson_materials:[],material_topic_links:[],
  };
  let writes=0;
  const sb={rpc:async(name:string,a:any)=>{
    if(name==='has_role')return {data:admin,error:null};
    if(name!=='lib02_change_material_topic_links')throw Error(`unexpected ${name}`);
    const m=tables.materials[0],t=tables.topics[0],j=tables.extractor_jobs[0],r=tables.extractor_job_units[0];
    if(a.p_topic && (t.subject_id!==j.subject_id||tables.curriculum_topic_meta[0]?.review_status!=='approved'||j.rights_basis==='unknown'||
       !r?.reviewed_by || r?.raw?.content_text!==m.content_text)) return {data:null,error:{message:'Topic or source not approved'}};
    if(a.p_action==='set_primary'){
      if(m.topic_id===a.p_topic)return {data:{changed:0,unchanged:1},error:null};
      const record={topic_id:a.p_topic,by:'admin',action:'set_primary',old_topic_id:m.topic_id,new_topic_id:a.p_topic};
      const meta=m.extractor_metadata;m.topic_id=a.p_topic;meta.topic_assignment_history=[...(meta.topic_assignment_history??[]),record];writes++;
      return {data:{changed:1,unchanged:0,primary_changed:1},error:null};
    }
    if(a.p_action==='add'){
      if(tables.material_topic_links.some(x=>x.material_id==='m'&&x.topic_id===a.p_topic))return {data:{changed:0,unchanged:1},error:null};
      tables.material_topic_links.push({material_id:'m',topic_id:a.p_topic});
      const meta=m.extractor_metadata;meta.topic_assignment_history=[...(meta.topic_assignment_history??[]),{topic_id:a.p_topic,by:'admin',action:'add'}];
      if(!m.topic_id){m.topic_id=a.p_topic;meta.topic_assignment_history.push({topic_id:a.p_topic,by:'admin',action:'set_primary'});}writes++;
      return {data:{changed:1,unchanged:0,primary_changed:1},error:null};
    }
    if(a.p_action==='remove')return {data:{changed:1,unchanged:0,primary_changed:0},error:null};
    return {data:null,error:{message:'Unexpected action'}};
  },from:(table:string)=>{
    const conditions:((r:Row)=>boolean)[]=[];let mode='select',payload:Row={},single=false;
    const q:any={select:()=>q,eq:(key:string,v:unknown)=>{conditions.push(r=>key.startsWith('extractor_metadata->>')?r.extractor_metadata?.[key.split('->>')[1]]===v:r[key]===v);return q;},
      in:(key:string,vs:unknown[])=>{conditions.push(r=>vs.includes(r[key]));return q;},is:(key:string,v:unknown)=>{conditions.push(r=>r[key]===v);return q;},
      limit:()=>q,order:()=>q,maybeSingle:()=>{single=true;return q;},single:()=>{single=true;return q;},
      update:(v:Row)=>{mode='update';payload=v;return q;},upsert:(v:Row[])=>{mode='upsert';payload=v;return q;},
      then:(resolve:(r:Row)=>unknown)=>{let rows=tables[table].filter(r=>conditions.every(f=>f(r)));
        if(mode==='update'){writes++;rows.forEach(r=>Object.assign(r,payload));}
        if(mode==='upsert'){writes++;for(const x of payload as Row[])if(!tables[table].some(r=>r.material_id===x.material_id&&r.topic_id===x.topic_id))tables[table].push(x);}
        return Promise.resolve(resolve({data:single?(rows[0]??null):rows,error:null}));},};return q;
  }};
  return {tables,sb,writes:()=>writes};
}
const call=(fn:unknown,s:ReturnType<typeof setup>,topicId:string|null=topic)=>{state.db=s.sb;return (fn as any)({data:{job_id:job,material_ids:['m'],topic_id:topicId},context:{supabase:s.sb,userId:'admin'}})};
describe('topic assignment requires approved topic and independently reviewed source',()=>{
  it.each([["primary",setPublishedExtractorMaterialsTopic],["secondary",addPublishedExtractorMaterialTopicLinks]] as const)('%s rejects a draft topic with no writes',async(_name,fn)=>{
    const s=setup();s.tables.curriculum_topic_meta[0].review_status='draft';await expect(call(fn,s)).rejects.toThrow();expect(s.writes()).toBe(0);
  });
  it.each([["primary",setPublishedExtractorMaterialsTopic],["secondary",addPublishedExtractorMaterialTopicLinks]] as const)('%s rejects metadata-only approval with no server review',async(_name,fn)=>{
    const s=setup();s.tables.extractor_job_units=[];await expect(call(fn,s)).rejects.toThrow();expect(s.writes()).toBe(0);
  });
  it.each([["primary",setPublishedExtractorMaterialsTopic],["secondary",addPublishedExtractorMaterialTopicLinks]] as const)('%s accepts a reviewed source and an approved topic',async(_name,fn)=>{
    const s=setup();await call(fn,s);expect(s.tables.materials[0].topic_id).toBe(topic);expect(s.tables.materials[0].content_text).toBe(text);
  });
  it.each([["primary",setPublishedExtractorMaterialsTopic],["secondary",addPublishedExtractorMaterialTopicLinks]] as const)('%s denies users without admin role',async(_name,fn)=>{
    const s=setup(false);await expect(call(fn,s)).rejects.toThrow('администратору');expect(s.writes()).toBe(0);
  });
  it.each(['private','embedded private','altered text','duplicate review','unknown rights','missing reviewer','cross subject','retired topic'])("rejects %s with no writes",async(why)=>{
    const s=setup();
    if(why==='private')s.tables.extractor_job_units[0].raw.role='teacher_private';
    if(why==='embedded private')s.tables.extractor_job_units[0].raw.source.source_blocks=[{source:{private_role:'teacher_private'}}];
    if(why==='altered text')s.tables.materials[0].content_text='changed';
    if(why==='duplicate review')s.tables.extractor_job_units.push({...s.tables.extractor_job_units[0],id:'r2'});
    if(why==='unknown rights')s.tables.extractor_jobs[0].rights_basis='unknown';
    if(why==='missing reviewer')s.tables.extractor_job_units[0].reviewed_by=null;
    if(why==='cross subject')s.tables.topics[0].subject_id='other';
    if(why==='retired topic')s.tables.curriculum_topic_meta[0].review_status='retired';
    await expect(call(addPublishedExtractorMaterialTopicLinks,s)).rejects.toThrow();expect(s.writes()).toBe(0);
  });
  it('primary assignment and re-run preserve history without duplicate writes',async()=>{
    const s=setup();expect(await call(setPublishedExtractorMaterialsTopic,s)).toEqual({updated:1,unchanged:0});const writes=s.writes();
    expect(await call(setPublishedExtractorMaterialsTopic,s)).toEqual({updated:0,unchanged:1});expect(s.writes()).toBe(writes);
    expect(s.tables.materials[0].extractor_metadata.topic_assignment_history).toHaveLength(1);
  });
  it('replays a secondary add without duplicating the link or primary history',async()=>{
    const s=setup();await call(addPublishedExtractorMaterialTopicLinks,s);
    const before=structuredClone(s.tables.materials[0].extractor_metadata.topic_assignment_history);
    await call(addPublishedExtractorMaterialTopicLinks,s);
    expect(s.tables.material_topic_links).toHaveLength(1);
    expect(s.tables.materials[0].extractor_metadata.topic_assignment_history).toEqual(before);
    expect(before).toHaveLength(2);
    expect(s.tables.materials[0].content_text).toBe(text);
  });
  it('clearing the primary preserves history and does not silently delete secondary links',async()=>{
    const s=setup();await call(addPublishedExtractorMaterialTopicLinks,s);s.tables.extractor_job_units=[];
    await call(setPublishedExtractorMaterialsTopic,s,null);
    expect(s.tables.materials[0].topic_id).toBeNull();
    expect(s.tables.materials[0].extractor_metadata.topic_assignment_history).toMatchObject([{topic_id:topic,by:'admin',action:'add'},{topic_id:topic,by:'admin',action:'set_primary'},{topic_id:null,by:'admin',action:'set_primary'}]);
    expect(s.tables.material_topic_links).toHaveLength(1);
  });
  it('routes an authenticated remove to the transactional RPC',async()=>{
    const s=setup();expect(await call(removePublishedExtractorMaterialTopicLinks,s)).toEqual({removed:1,primary_removed:0,unchanged:0});
    const nonadmin=setup(false);await expect(call(removePublishedExtractorMaterialTopicLinks,nonadmin)).rejects.toThrow('администратору');
  });
  it('returns sanitized existing history for the review UI',async()=>{
    const s=setup();s.tables.materials[0].extractor_metadata.topic_assignment_history=[{action:'set_primary',topic_id:topic,old_topic_id:'old',new_topic_id:topic,by:'admin',at:'2026-11-29',secret:'do-not-expose'}];
    state.db=s.sb;const result=await (getPublishedExtractorMaterials as any)({data:{job_id:job},context:{supabase:s.sb,userId:'admin'}});
    expect(result.materials[0].topic_history).toEqual([{action:'set_primary',topic_id:topic,old_topic_id:'old',new_topic_id:topic,by:'admin',at:'2026-11-29'}]);
    expect(JSON.stringify(result)).not.toContain('do-not-expose');
  });
});
