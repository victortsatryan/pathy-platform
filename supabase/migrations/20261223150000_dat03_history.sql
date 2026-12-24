-- DAT-03.4: immutable diagnostic membership; lesson assignments already
-- point to the exact revision UUID. No new content store or broad RLS policy.
ALTER TABLE public.diagnostic_sessions ADD COLUMN revision_manifest jsonb;
ALTER TABLE public.diagnostic_answers ADD COLUMN answer_key_snapshot jsonb;
-- The key is server-only, including before completion. Table SELECT would
-- override a column revoke, so regrant only the existing safe columns.
REVOKE SELECT ON public.diagnostic_answers FROM PUBLIC,anon,authenticated;
GRANT SELECT(id,diagnostic_session_id,task_id,student_answer,is_correct,points_awarded,max_points,checked_by,mistake_type,mistake_description,created_at,updated_at) ON public.diagnostic_answers TO authenticated;
CREATE FUNCTION public.assigned_task_revision_visible(p_published boolean,p_state text,p_events jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $visible$
 SELECT coalesce(p_published OR (p_state='deprecated' AND nullif(p_events->-1->>'successor_id','') IS NOT NULL),false)
$visible$;
-- No browser caller can supply a user or membership to this service-only RPC.
-- Current test membership is resolved to exactly one active revision per root.
-- A pre-existing open session is honestly labelled a resume baseline rather
-- than claiming to recover the original historical membership.
CREATE FUNCTION public.pin_diagnostic_revisions(p_user_id uuid,p_test_id uuid,p_profile_id uuid,p_student_subject_id uuid DEFAULT NULL,p_session_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pin$
DECLARE s public.diagnostic_sessions%ROWTYPE; d public.diagnostic_tests%ROWTYPE; items jsonb; baseline text; expected_count int; root uuid;
BEGIN
 IF p_user_id IS NULL OR p_test_id IS NULL THEN RAISE EXCEPTION 'Forbidden'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pathy-diagnostic:'||p_user_id||':'||p_test_id,0));
 IF p_session_id IS NOT NULL THEN
  SELECT * INTO s FROM public.diagnostic_sessions WHERE id=p_session_id AND user_id=p_user_id AND diagnostic_test_id=p_test_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Forbidden'; END IF;
 ELSE
  SELECT * INTO s FROM public.diagnostic_sessions WHERE user_id=p_user_id AND diagnostic_test_id=p_test_id AND status='in_progress' ORDER BY started_at DESC,id LIMIT 1 FOR UPDATE;
 END IF;
 IF s.id IS NOT NULL AND s.revision_manifest IS NOT NULL THEN RETURN jsonb_build_object('id',s.id,'manifest',s.revision_manifest); END IF;
 IF s.id IS NOT NULL AND s.status<>'in_progress' THEN RETURN jsonb_build_object('id',s.id,'manifest',NULL); END IF;
 IF s.id IS NOT NULL AND (EXISTS(SELECT 1 FROM public.diagnostic_answers WHERE diagnostic_session_id=s.id) OR EXISTS(SELECT 1 FROM public.diagnostic_topic_results WHERE diagnostic_session_id=s.id)) THEN RAISE EXCEPTION 'Legacy partial diagnostic requires review'; END IF;
 SELECT * INTO d FROM public.diagnostic_tests WHERE id=p_test_id AND is_public FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.student_profiles WHERE id=p_profile_id AND user_id=p_user_id) OR (s.id IS NOT NULL AND s.student_profile_id IS DISTINCT FROM p_profile_id) THEN RAISE EXCEPTION 'Diagnostic unavailable'; END IF;
 IF p_student_subject_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.student_subjects WHERE id=p_student_subject_id AND student_profile_id=p_profile_id AND subject_id=d.subject_id) THEN RAISE EXCEPTION 'Invalid student subject'; END IF;
 PERFORM 1 FROM public.diagnostic_test_tasks WHERE diagnostic_test_id=d.id ORDER BY task_id FOR SHARE;
 SELECT count(*) INTO expected_count FROM public.diagnostic_test_tasks WHERE diagnostic_test_id=d.id;
 IF s.id IS NULL THEN
  baseline:='at_start';
  -- Lock roots in a deterministic order using the same lock as the editorial
  -- writer. Do not take predecessor/successor row locks in opposite order.
  FOR root IN SELECT DISTINCT coalesce(o.revision_root_id,o.id) FROM public.diagnostic_test_tasks dt JOIN public.tasks o ON o.id=dt.task_id WHERE dt.diagnostic_test_id=d.id ORDER BY 1 LOOP
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pathy-content-revision:task:'||root,0));
  END LOOP;
  PERFORM 1 FROM public.tasks t WHERE t.is_published AND coalesce(t.revision_root_id,t.id) IN (SELECT coalesce(o.revision_root_id,o.id) FROM public.diagnostic_test_tasks dt JOIN public.tasks o ON o.id=dt.task_id WHERE dt.diagnostic_test_id=d.id) ORDER BY t.id FOR SHARE;
  SELECT jsonb_agg(jsonb_build_object('task_id',t.id,'points',dt.points,'order_index',dt.order_index) ORDER BY dt.order_index,dt.id)
   INTO items FROM public.diagnostic_test_tasks dt JOIN public.tasks o ON o.id=dt.task_id
   JOIN public.tasks t ON coalesce(t.revision_root_id,t.id)=coalesce(o.revision_root_id,o.id) AND t.is_published
   WHERE dt.diagnostic_test_id=d.id AND t.subject_id=d.subject_id AND t.correct_answer IS NOT NULL AND t.correct_answer NOT IN ('null'::jsonb,'""'::jsonb,'[]'::jsonb,'{}'::jsonb) AND dt.points>=0;
 ELSE
  baseline:='legacy_resume_baseline';
  PERFORM 1 FROM public.tasks t JOIN public.diagnostic_test_tasks dt ON dt.task_id=t.id WHERE dt.diagnostic_test_id=d.id ORDER BY t.id FOR SHARE OF t;
  SELECT jsonb_agg(jsonb_build_object('task_id',t.id,'points',dt.points,'order_index',dt.order_index) ORDER BY dt.order_index,dt.id)
   INTO items FROM public.diagnostic_test_tasks dt JOIN public.tasks t ON t.id=dt.task_id
   WHERE dt.diagnostic_test_id=d.id AND t.subject_id=d.subject_id AND public.assigned_task_revision_visible(t.is_published,t.revision_state,t.revision_events) AND t.correct_answer IS NOT NULL AND t.correct_answer NOT IN ('null'::jsonb,'""'::jsonb,'[]'::jsonb,'{}'::jsonb) AND dt.points>=0;
 END IF;
 IF expected_count NOT BETWEEN 1 AND 500 OR coalesce(jsonb_array_length(items),0)<>expected_count OR (SELECT count(DISTINCT x->>'task_id') FROM jsonb_array_elements(items) x)<>expected_count THEN RAISE EXCEPTION 'Diagnostic contains unavailable or duplicate task revisions'; END IF;
 IF s.id IS NULL THEN
  INSERT INTO public.diagnostic_sessions(user_id,student_profile_id,student_subject_id,diagnostic_test_id,subject_id,program_id,diagnostic_type,status,revision_manifest)
   VALUES(p_user_id,p_profile_id,p_student_subject_id,d.id,d.subject_id,d.program_id,d.diagnostic_type,'in_progress',jsonb_build_object('origin',baseline,'pinned_at',now(),'items',items)) RETURNING * INTO s;
 ELSE UPDATE public.diagnostic_sessions SET revision_manifest=jsonb_build_object('origin',baseline,'pinned_at',now(),'items',items) WHERE id=s.id RETURNING * INTO s; END IF;
 RETURN jsonb_build_object('id',s.id,'manifest',s.revision_manifest);
END;
$pin$;
REVOKE ALL ON FUNCTION public.pin_diagnostic_revisions(uuid,uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pin_diagnostic_revisions(uuid,uuid,uuid,uuid,uuid) TO service_role;
-- Even trusted legacy code cannot replace an already pinned membership.
CREATE FUNCTION public.guard_diagnostic_manifest() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $guard$
BEGIN
 IF OLD.revision_manifest IS NOT NULL AND NEW.revision_manifest IS DISTINCT FROM OLD.revision_manifest THEN RAISE EXCEPTION 'Diagnostic manifest is immutable'; END IF;
 RETURN NEW;
END;
$guard$;
CREATE TRIGGER guard_diagnostic_manifest BEFORE UPDATE ON public.diagnostic_sessions FOR EACH ROW EXECUTE FUNCTION public.guard_diagnostic_manifest();
-- Initialize an empty lesson once, under the same row lock as completion.
-- Reopening never replaces or adds to an existing assignment set.
CREATE OR REPLACE FUNCTION public.initialize_lesson_assignments(
  p_lesson_id uuid, p_user_id uuid, p_material_ids uuid[], p_task_ids uuid[]
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l public.lessons%ROWTYPE; material_count integer; task_count integer;
BEGIN
  SELECT * INTO l FROM public.lessons WHERE id=p_lesson_id FOR UPDATE;
  IF NOT FOUND OR p_user_id IS NULL OR l.user_id<>p_user_id THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF l.status <> 'completed'
     AND NOT EXISTS (SELECT 1 FROM public.lesson_materials WHERE lesson_id=l.id)
     AND NOT EXISTS (SELECT 1 FROM public.lesson_tasks WHERE lesson_id=l.id)
     AND NOT EXISTS (SELECT 1 FROM public.task_attempts WHERE lesson_id=l.id)
     AND NOT EXISTS (SELECT 1 FROM public.lesson_results WHERE lesson_id=l.id) THEN
    -- Lock the selected revisions against a concurrent publication switch.
    PERFORM 1 FROM public.materials WHERE id=ANY(coalesce(p_material_ids,ARRAY[]::uuid[])) ORDER BY id FOR SHARE;
    PERFORM 1 FROM public.tasks WHERE id=ANY(coalesce(p_task_ids,ARRAY[]::uuid[])) ORDER BY id FOR SHARE;
    IF EXISTS (SELECT 1 FROM unnest(coalesce(p_material_ids,ARRAY[]::uuid[])) AS x(id) LEFT JOIN public.materials m ON m.id=x.id WHERE m.id IS NULL OR m.status<>'published' OR NOT m.is_public OR m.subject_id<>l.subject_id)
      OR EXISTS (SELECT 1 FROM unnest(coalesce(p_task_ids,ARRAY[]::uuid[])) AS x(id) LEFT JOIN public.tasks t ON t.id=x.id WHERE t.id IS NULL OR NOT t.is_published OR t.subject_id<>l.subject_id)
    THEN RAISE EXCEPTION 'Selected content changed; reopen lesson to retry'; END IF;
    INSERT INTO public.lesson_materials(lesson_id,material_id,order_index,is_required,user_id)
      SELECT l.id, x.id, (x.ord-1)::integer, x.ord=1, p_user_id
      FROM unnest(coalesce(p_material_ids,ARRAY[]::uuid[])) WITH ORDINALITY x(id,ord);
    INSERT INTO public.lesson_tasks(lesson_id,task_id,order_index,points,is_required,user_id)
      SELECT l.id, x.id, (x.ord-1)::integer, 1, true, p_user_id
      FROM unnest(coalesce(p_task_ids,ARRAY[]::uuid[])) WITH ORDINALITY x(id,ord);
  END IF;
  SELECT count(*) INTO material_count FROM public.lesson_materials WHERE lesson_id=l.id;
  SELECT count(*) INTO task_count FROM public.lesson_tasks WHERE lesson_id=l.id;
  RETURN jsonb_build_object('lesson_id',l.id,'materials',material_count,'tasks',task_count);
END $$;
REVOKE ALL ON FUNCTION public.initialize_lesson_assignments(uuid,uuid,uuid[],uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.initialize_lesson_assignments(uuid,uuid,uuid[],uuid[]) TO service_role;

CREATE OR REPLACE FUNCTION public.complete_diagnostic_atomic(p_session_id uuid,p_user_id uuid,p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  s public.diagnostic_sessions%ROWTYPE; a record; tr record; prior public.student_topic_progress%ROWTYPE;
  n integer; distinct_n integer; total_score integer; total_max integer; pct integer;
  old_mastery integer; new_mastery integer; summary_text text;
BEGIN
  SELECT * INTO s FROM public.diagnostic_sessions WHERE id=p_session_id FOR UPDATE;
  IF NOT FOUND OR p_user_id IS NULL OR s.user_id<>p_user_id THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF s.status='completed' THEN RETURN jsonb_build_object('id',s.id,'score',s.score,'max_score',s.max_score,'score_percent',s.score_percent,'summary',s.summary,'status',s.status); END IF;
  IF s.status<>'in_progress' OR s.student_profile_id IS NULL OR NOT EXISTS
    (SELECT 1 FROM public.student_profiles WHERE id=s.student_profile_id AND user_id=p_user_id)
    THEN RAISE EXCEPTION 'Invalid diagnostic session'; END IF;
  IF jsonb_typeof(p_answers)<>'array' OR jsonb_array_length(p_answers)=0 OR jsonb_array_length(p_answers)>500
    THEN RAISE EXCEPTION 'Invalid diagnostic answers'; END IF;
  -- Verify the key/points snapshot used by the server and keep it stable
  -- through commit. Client callers cannot execute this function.
  IF s.revision_manifest IS NULL OR jsonb_typeof(s.revision_manifest->'items') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Diagnostic revisions have not been pinned';
  END IF;
  PERFORM 1 FROM public.tasks t WHERE t.id IN
      (SELECT x.task_id FROM jsonb_to_recordset(p_answers) AS x(task_id uuid))
    ORDER BY t.id FOR SHARE;
  SELECT count(*),count(DISTINCT x.task_id),coalesce(sum(x.points_awarded),0)::integer,coalesce(sum(x.max_points),0)::integer
    INTO n,distinct_n,total_score,total_max
    FROM jsonb_to_recordset(p_answers) AS x(task_id uuid,student_answer text,is_correct boolean,points_awarded integer,max_points integer,mistake_type text,mistake_description text);
  IF n<>distinct_n OR n<>jsonb_array_length(s.revision_manifest->'items') OR EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_answers) AS x(task_id uuid,student_answer text,is_correct boolean,points_awarded integer,max_points integer,mistake_type text,mistake_description text,answer_key_snapshot jsonb)
    LEFT JOIN jsonb_to_recordset(s.revision_manifest->'items') AS dt(task_id uuid,points integer) ON dt.task_id=x.task_id
    LEFT JOIN public.tasks t ON t.id=x.task_id
    WHERE dt.task_id IS NULL OR t.id IS NULL OR NOT public.assigned_task_revision_visible(t.is_published,t.revision_state,t.revision_events) OR t.subject_id<>s.subject_id OR x.max_points IS DISTINCT FROM dt.points
       OR x.answer_key_snapshot IS DISTINCT FROM t.correct_answer
       OR x.points_awarded IS DISTINCT FROM CASE WHEN x.is_correct IS TRUE THEN x.max_points ELSE 0 END
       OR x.max_points<0 OR (x.mistake_type IS NOT NULL AND x.mistake_type NOT IN ('concept_gap','careless_error','calculation_error','grammar_error','misread_task','no_strategy','vocabulary_gap','memory_gap','other')))
    THEN RAISE EXCEPTION 'Invalid diagnostic task or score'; END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(p_answers) AS x(student_answer text) WHERE nullif(btrim(x.student_answer),'') IS NOT NULL)
    THEN RAISE EXCEPTION 'Нельзя завершить диагностику без ответов'; END IF;
  -- In-progress rows left by the old multi-request path are not safely
  -- attributable. Preserve them for investigation instead of overwriting.
  IF EXISTS (SELECT 1 FROM public.diagnostic_answers WHERE diagnostic_session_id=s.id)
     OR EXISTS (SELECT 1 FROM public.diagnostic_topic_results WHERE diagnostic_session_id=s.id)
    THEN RAISE EXCEPTION 'Найдены частичные результаты диагностики; требуется проверка администратора.'; END IF;
  INSERT INTO public.diagnostic_answers(diagnostic_session_id,task_id,student_answer,is_correct,points_awarded,max_points,checked_by,mistake_type,mistake_description,answer_key_snapshot)
    SELECT s.id,x.task_id,x.student_answer,x.is_correct,x.points_awarded,x.max_points,'auto',x.mistake_type,x.mistake_description,x.answer_key_snapshot
    FROM jsonb_to_recordset(p_answers) AS x(task_id uuid,student_answer text,is_correct boolean,points_awarded integer,max_points integer,mistake_type text,mistake_description text,answer_key_snapshot jsonb);
  FOR tr IN SELECT t.topic_id,sum(x.points_awarded)::integer AS score,sum(x.max_points)::integer AS max_score,
      count(*) FILTER(WHERE x.is_correct IS TRUE)::integer AS correct_count,
      count(*) FILTER(WHERE x.is_correct IS FALSE)::integer AS wrong_count
    FROM jsonb_to_recordset(p_answers) AS x(task_id uuid,is_correct boolean,points_awarded integer,max_points integer)
    JOIN public.tasks t ON t.id=x.task_id WHERE t.topic_id IS NOT NULL GROUP BY t.topic_id ORDER BY t.topic_id
  LOOP
    pct := CASE WHEN tr.max_score>0 THEN round(tr.score::numeric*100/tr.max_score)::integer ELSE 0 END;
    INSERT INTO public.diagnostic_topic_results(diagnostic_session_id,student_profile_id,subject_id,topic_id,score,max_score,score_percent,correct_count,wrong_count,detected_weaknesses)
      VALUES(s.id,s.student_profile_id,s.subject_id,tr.topic_id,tr.score,tr.max_score,pct,tr.correct_count,tr.wrong_count,CASE WHEN tr.wrong_count>0 THEN 'Есть ошибки в теме' ELSE NULL END);
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(s.student_profile_id::text || ':' || tr.topic_id::text,0));
    INSERT INTO public.student_topic_progress(student_profile_id,subject_id,topic_id,program_id)
      VALUES(s.student_profile_id,s.subject_id,tr.topic_id,s.program_id) ON CONFLICT(student_profile_id,topic_id) DO NOTHING;
    SELECT * INTO prior FROM public.student_topic_progress WHERE student_profile_id=s.student_profile_id AND topic_id=tr.topic_id FOR UPDATE;
    old_mastery:=coalesce(prior.mastery_score,0);
    new_mastery:=CASE WHEN prior.practice_score IS NULL THEN pct ELSE round(pct::numeric*.7+prior.practice_score::numeric*.3)::integer END;
    UPDATE public.student_topic_progress SET program_id=s.program_id,diagnostic_score=pct,mastery_score=new_mastery,
      status=CASE WHEN new_mastery=0 THEN 'not_started' WHEN new_mastery<50 THEN 'weak' WHEN new_mastery<70 THEN 'learning' WHEN new_mastery<85 THEN 'stable' ELSE 'mastered' END,
      attempts_count=attempts_count+1,mistakes_count=mistakes_count+tr.wrong_count,last_activity_at=now()
      WHERE student_profile_id=s.student_profile_id AND topic_id=tr.topic_id;
    IF old_mastery<>new_mastery THEN
      INSERT INTO public.student_progress_history(student_profile_id,user_id,subject_id,topic_id,old_score,new_score,source,source_ref_id)
        VALUES(s.student_profile_id,p_user_id,s.subject_id,tr.topic_id,old_mastery,new_mastery,'diagnostic',s.id);
    END IF;
  END LOOP;
  INSERT INTO public.student_mistakes(student_profile_id,subject_id,topic_id,task_id,mistake_type,mistake_description,source)
    SELECT s.student_profile_id,s.subject_id,t.topic_id,x.task_id,x.mistake_type,'Ошибка во входной диагностике','diagnostic'
    FROM jsonb_to_recordset(p_answers) AS x(task_id uuid,is_correct boolean,mistake_type text)
    JOIN public.tasks t ON t.id=x.task_id WHERE x.is_correct IS FALSE AND t.topic_id IS NOT NULL AND x.mistake_type IS NOT NULL;
  pct:=CASE WHEN total_max>0 THEN round(total_score::numeric*100/total_max)::integer ELSE 0 END;
  summary_text:=format('Диагностика завершена: %s из %s (%s%%).',total_score,total_max,pct);
  UPDATE public.diagnostic_sessions SET status='completed',completed_at=now(),score=total_score,max_score=total_max,score_percent=pct,summary=summary_text WHERE id=s.id;
  RETURN jsonb_build_object('id',s.id,'score',total_score,'max_score',total_max,'score_percent',pct,'summary',summary_text,'status','completed');
END $$;
REVOKE ALL ON FUNCTION public.complete_diagnostic_atomic(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_diagnostic_atomic(uuid,uuid,jsonb) TO service_role;
