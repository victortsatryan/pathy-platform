import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { suggestCurriculumContent, type ContentSuggestionTopic } from '../src/lib/curriculum/catalog-matcher';

const sha='a'.repeat(64), subject='s';
const catalog: ContentSuggestionTopic[] = [
  {id:'spell',subject_id:subject,title:'Гласные после шипящих и ц',review_status:'approved',aliases:[]},
  {id:'root',subject_id:subject,title:'Правописание проверяемых безударных гласных в корне',review_status:'approved',aliases:[]},
  {id:'phonetic',subject_id:subject,title:'Гласные звуки',review_status:'approved',aliases:[]},
];
const unit=(text:string,extra:Record<string,unknown>={})=>({unit_id:'source',subject_id:subject,role:'student_material',source:{sha256:sha},content_text:text,...extra});

describe('context recommendations do not authorize links or publication',()=>{
  it('distinguishes orthographic explanation from phonetic term mention',()=>{
    const r=suggestCurriculumContent(unit('Ударные гласные звуки после ж, ш, ч, щ передаются буквами и, а, у, е.'),catalog);
    expect(r.status).toBe('recommendation');expect(r.candidates.map(x=>x.topic_id)).toEqual(['spell']);
    expect(r.candidates[0].evidence).toContain('передаются буквами');
    expect(r).not.toHaveProperty('approved');expect(r).not.toHaveProperty('usable_for_learning');
  });
  it('recognizes a root checking rule from content, not exam number or heading',()=>{
    const r=suggestCurriculumContent(unit('В неударяемом слоге корня пишется та же гласная, что и в ударяемом слоге однокоренного слова.'),catalog);
    expect(r.candidates.map(x=>x.topic_id)).toEqual(['root']);
  });
  it('offers internal advice without fabricating review or publication rights',()=>{
    const text='В неударяемом слоге корня пишется та же гласная, что и в ударяемом слоге однокоренного слова.';
    const r=suggestCurriculumContent(unit(text,{rights_basis:'unknown',editorial_status:'pending'}),catalog);
    expect(r.candidates.map(x=>x.topic_id)).toEqual(['root']);
    expect(r).not.toHaveProperty('rights_basis');expect(r).not.toHaveProperty('editorial_status');
  });
  it('abstains on incidental terms, alternation, exam number and unrelated material',()=>{
    for (const text of ['Гласные звуки бывают ударными и безударными.', 'В корне плав- гласный может быть ударяемым и безударным; корни плов- и плыв-.', 'Задание 9 ЕГЭ', 'Решите уравнение 3x + 4 = 10.'])
      expect(suggestCurriculumContent(unit(text),catalog)).toMatchObject({status:'insufficient_evidence',candidates:[]});
  });
  it('never considers unapproved, different subject or private entries',()=>{
    const text='В неударяемом слоге корня пишется та же гласная, что и в ударяемом слоге однокоренного слова.';
    expect(suggestCurriculumContent(unit(text,{role:'teacher_private'}),catalog)).toMatchObject({status:'private',candidates:[]});
    expect(suggestCurriculumContent(unit(text,{source:{sha256:sha,source_blocks:[{source:{private_role:'teacher_private'}}]}}),catalog)).toMatchObject({status:'private',candidates:[]});
    expect(suggestCurriculumContent(unit(text,{source:{sha256:'bad'}}),catalog)).toMatchObject({status:'insufficient_evidence',candidates:[]});
    expect(suggestCurriculumContent(unit(text),catalog.map(x=>({...x,review_status:'draft'})))).toMatchObject({status:'insufficient_evidence'});
    expect(suggestCurriculumContent(unit(text,{subject_id:'foreign'}),catalog)).toMatchObject({status:'insufficient_evidence'});
  });
  it('represents ambiguity without expanding a truncated top-k into certainty',()=>{
    const r=suggestCurriculumContent(unit('В неударяемом слоге корня пишется та же гласная, что и в ударяемом слоге однокоренного слова.\n\nУдарные гласные звуки после ж, ш, ч, щ передаются буквами и, а, у, е.'),catalog,1);
    expect(r.status).toBe('ambiguous');expect(r.candidates).toHaveLength(1);
  });
});

const ege=process.env.PATHY_MATCHER_EGE_FIXTURE, roz=process.env.PATHY_MATCHER_R33_FIXTURE, topics=process.env.PATHY_MATCHER_TOPICS_FIXTURE;
describe.skipIf(!ege || !roz || !topics)('saved real student units, no OCR and no editorial decisions',()=>{
  it('finds the two requested topics and rejects the phonetic false positive',()=>{
    const approved=JSON.parse(readFileSync(topics!,'utf8')).map((t:any)=>({id:t.id,title:t.title,subject_id:t.subject_id,aliases:t.approved_aliases,review_status:'approved'}));
    const subjectId=approved.find((t:any)=>t.id==='5a0cb1b1-671a-48ab-a45f-4bc1d403ba87').subject_id;
    const examples=[...JSON.parse(readFileSync(ege!,'utf8')).units,...JSON.parse(readFileSync(roz!,'utf8'))];
    for (const suffix of ['0205','0246']) {
      const u=examples.find((x:any)=>x.unit_id.endsWith(suffix)); const r=suggestCurriculumContent({...u,subject_id:subjectId},approved);
      expect(r.candidates.map(x=>x.topic_id)).toContain('5a0cb1b1-671a-48ab-a45f-4bc1d403ba87');
      expect(r.candidates.map(x=>x.topic_id)).not.toContain('6224c3b7-e6c8-4308-8728-e58acdd4ecd4');
    }
    const root=examples.find((x:any)=>x.unit_id.endsWith('0004'));
    expect(suggestCurriculumContent({...root,subject_id:subjectId},approved).candidates.map(x=>x.topic_id)).toContain('9703dcfa-3163-4df3-9905-507cc730b8ab');
    const heldOut=JSON.parse(readFileSync(roz!,'utf8')).find((x:any)=>x.unit_id.endsWith('0005'));
    expect(suggestCurriculumContent({...heldOut,subject_id:subjectId},approved).candidates.map(x=>x.topic_id)).toContain('9703dcfa-3163-4df3-9905-507cc730b8ab');
    for (const suffix of ['0082','0225']) {
      const missed=JSON.parse(readFileSync(ege!,'utf8')).units.find((x:any)=>x.unit_id.endsWith(suffix));
      expect(suggestCurriculumContent({...missed,subject_id:subjectId},approved).status).toBe('insufficient_evidence');
    }
    const alternating=JSON.parse(readFileSync(roz!,'utf8')).find((x:any)=>x.unit_id.endsWith('0054'));
    expect(suggestCurriculumContent({...alternating,subject_id:subjectId},approved).candidates.map(x=>x.topic_id)).not.toContain('9703dcfa-3163-4df3-9905-507cc730b8ab');
  });
});
