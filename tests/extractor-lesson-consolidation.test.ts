import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const state = vi.hoisted(() => ({ lessons: [] as any[], parent: null as null | {generated_by:string;description:string}, inserts: 0, linked: false, init: vi.fn(), adminFrom: vi.fn(), race: false }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  const c = { middleware: () => c, inputValidator: () => c, handler: (fn: unknown) => fn }; return c;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: state.init, from: state.adminFrom } }));
vi.mock('@/lib/oge-ai.functions', () => ({ generateLessonAiFeedback: vi.fn() }));
vi.mock('@/lib/oge-mvp-state.server', () => ({ loadMvpStateForUser: vi.fn() }));
import { buildLessonFromPathItem, getLessonDetail } from '../src/lib/lesson.functions';
import { checkLessonAnswers } from '../src/lib/oge-lesson.functions';

const user='student', path='path-item';
function context(viewer=user) {
  return { userId: viewer, supabase: {
    rpc: async () => ({data: state.linked, error: null}),
    from: (table: string) => {
      const filters: Record<string, unknown> = {}; let inserting: any;
      const q: any = { select: () => q, eq: (k:string,v:unknown) => { filters[k]=v; return q; },
        order: () => q, insert: (row:any) => { inserting=row; return q; },
        maybeSingle: async () => ({data: table === 'lessons' ? state.lessons.find(l => l.learning_path_item_id===filters.learning_path_item_id && l.user_id===filters.user_id) ?? null : table === 'learning_paths' ? state.parent : null,error:null}),
        single: async () => {
          if (table==='learning_path_items') return {data:{ id:path, student_profile_id:'profile', subject_id:'subject', topic_id:null },error:null};
          if (table==='lessons' && inserting && state.race) { state.race=false; state.lessons.push({...inserting,id:'winner',status:'planned'}); return {data:null,error:{code:'23505',message:'duplicate'}}; }
          if (table==='lessons' && inserting) { const lesson={...inserting,id:'lesson',status:'planned'}; state.lessons.push(lesson); state.inserts++; return {data:{id:lesson.id},error:null}; }
          if (table==='lessons') return {data:state.lessons[0],error:null};
          return {data:null,error:null};
        },
        then: (resolve:any) => resolve({data:[],error:null}) };
      return q;
    },
  } };
}
beforeEach(() => { state.lessons=[]; state.parent=null; state.inserts=0; state.linked=false; state.race=false; state.adminFrom.mockReset(); state.adminFrom.mockImplementation((table:string) => context().supabase.from(table)); state.init.mockReset(); state.init.mockResolvedValue({data:{lesson_id:'lesson'},error:null}); });
describe('one lesson path', () => {
  it('creates once and reopens the same lesson sequentially', async () => {
    const call=() => (buildLessonFromPathItem as any)({data:{path_item_id:path},context:context()});
    expect(await call()).toMatchObject({lesson_id:'lesson'});
    expect(await call()).toMatchObject({lesson_id:'lesson'});
    expect(state.inserts).toBe(1);
    expect(state.init).toHaveBeenCalledTimes(2);
  });
  it('reuses the created lesson if assignment initialization fails and is retried', async () => {
    state.init.mockResolvedValueOnce({data:null,error:{message:'temporary failure'}});
    const call=() => (buildLessonFromPathItem as any)({data:{path_item_id:path},context:context()});
    await expect(call()).rejects.toThrow('temporary failure');
    expect(state.lessons).toHaveLength(1);
    expect(await call()).toMatchObject({lesson_id:'lesson'});
    expect(state.inserts).toBe(1);
  });
  it('returns the owner’s winning lesson after a concurrent unique conflict', async () => {
    state.race=true;
    const result=await (buildLessonFromPathItem as any)({data:{path_item_id:path},context:context()});
    expect(result).toMatchObject({lesson_id:'lesson'}); // initialization RPC result
    expect(state.init).toHaveBeenCalledWith('initialize_lesson_assignments', expect.objectContaining({p_lesson_id:'winner',p_user_id:user}));
    expect(state.lessons).toHaveLength(1);
  });
  it('allows a linked teacher to read, rejects an unlinked viewer before reading children', async () => {
    state.lessons=[{id:'lesson',user_id:user,status:'completed',student_profile_id:'profile'}];
    state.linked=true;
    const read=await (getLessonDetail as any)({data:{lesson_id:'lesson'},context:context('teacher')});
    expect(read.viewer_is_owner).toBe(false);
    state.linked=false;
    await expect((getLessonDetail as any)({data:{lesson_id:'lesson'},context:context('outsider')})).rejects.toThrow('Forbidden');
  });
  it.each([
    ['single_topic','Выбранная тема для изучения.','standalone'],
    ['system','Выбранная тема для изучения.','standalone'],
    ['system','Сформирован по 1 темам.','main'],
  ])('classifies owner completion context from the actual parent path (%s)', async (generated_by,description,kind) => {
    state.lessons=[{id:'lesson',user_id:user,status:'completed',learning_path_id:'parent'}];
    state.parent={generated_by,description};
    const read=await (getLessonDetail as any)({data:{lesson_id:'lesson'},context:context()});
    expect(read.lesson_path_kind).toBe(kind);
  });
  it('does not claim a route type if the parent is missing', async () => {
    state.lessons=[{id:'lesson',user_id:user,status:'completed',learning_path_id:'parent'}];
    const read=await (getLessonDetail as any)({data:{lesson_id:'lesson'},context:context()});
    expect(read.lesson_path_kind).toBeNull();
  });
  it('fails the legacy checker closed, including for stale clients', async () => {
    await expect((checkLessonAnswers as any)({data:{lessonId:'old',answers:{}},context:context()})).rejects.toThrow('только для просмотра');
  });
  it('keeps legacy links read only and redirects actual UUID lessons', () => {
    const route=readFileSync(new URL('../src/routes/_authenticated.lesson.$lessonId.tsx',import.meta.url),'utf8');
    expect(route).toContain('throw redirect({ to: "/student/lesson/$lessonId"');
    expect(route).toContain('Историческое занятие доступно только для просмотра');
    expect(route).not.toContain('<LessonEditorDialog');
    expect(route).not.toContain('onClick={handleCheck}');
  });
});

it('documents the existing database constraint gap for concurrent creation', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  try {
    // Existing lessons schema has this unique key; slot_number is nullable,
    // and learning_path_item_id has only a non-unique index.
    await db.exec(`CREATE TABLE lessons(id int primary key,user_id text,lesson_date date,slot_number smallint,learning_path_item_id text,UNIQUE(user_id,lesson_date,slot_number)); CREATE INDEX idx_lessons_path_item ON lessons(learning_path_item_id);`);
    expect((await db.query("SELECT id FROM lessons WHERE user_id='s' AND learning_path_item_id='p'")).rows).toHaveLength(0);
    // Two requests can both observe absence before their separate inserts.
    await db.exec("INSERT INTO lessons VALUES (1,'s','2026-12-07',NULL,'p'),(2,'s','2026-12-07',NULL,'p')");
    expect((await db.query("SELECT id FROM lessons WHERE user_id='s' AND learning_path_item_id='p'")).rows).toHaveLength(2);
  } finally { await db.close(); }
});
