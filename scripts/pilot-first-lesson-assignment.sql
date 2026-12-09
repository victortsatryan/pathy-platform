-- MANUAL RELEASE STEP; production use requires the owner's separate approval.
-- First, an authenticated administrator adds the material/topic link using
-- linkMaterialToApprovedTopic. Pass that administrator's verified UUID:
-- psql -X -v ON_ERROR_STOP=1 -v pilot_actor_id=<admin-uuid> -f ...
-- This creates at most one pilot objective and assigns only the selected task.
-- It does not read source text, answer keys or student data.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('pathy.pilot_actor_id', :'pilot_actor_id', true) AS actor_setting \gset
DO $$
DECLARE
  v_topic constant uuid := 'cae9f1bd-11c0-413b-8df4-dc932d86a9e9';
  v_exam constant uuid := 'eb63f15b-f05d-402b-8007-61a90bb9cee9';
  v_material constant uuid := '732e8911-ee6f-440a-a334-47811427c84c';
  v_task constant uuid := '7555fbec-be84-49c4-a61d-7cd4bc6b9804';
  v_objective constant uuid := '6da98437-abb6-453a-9d92-f142a4da5218';
  v_actor uuid := current_setting('pathy.pilot_actor_id')::uuid;
  v_key constant text := 'pathy-pilot-root-vowels-20261208';
  v_subject uuid;
  v_task_topic uuid;
  v_current uuid;
  v_updated int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=v_actor AND ur.role::text='admin') THEN
    RAISE EXCEPTION 'Pilot actor must be an existing admin';
  END IF;
  SELECT t.subject_id INTO v_subject FROM public.topics t
    JOIN public.curriculum_topic_meta cm ON cm.topic_id=t.id
    WHERE t.id=v_topic AND t.is_public AND cm.review_status='approved' FOR UPDATE OF t FOR SHARE OF cm;
  IF v_subject IS NULL THEN RAISE EXCEPTION 'Pilot topic is unavailable or unapproved'; END IF;
  PERFORM m.id FROM public.materials m JOIN public.material_topic_links ml ON ml.material_id=m.id
    WHERE m.id=v_material AND m.topic_id=v_exam AND m.subject_id=v_subject
      AND m.status='published' AND m.is_public AND ml.topic_id=v_topic
      AND ml.link_type='explains' AND ml.link_source='explicit_admin' AND ml.linked_by=v_actor FOR SHARE OF m,ml;
  IF NOT FOUND THEN RAISE EXCEPTION 'Expected published material and its approved topic link are required'; END IF;
  SELECT t.topic_id,t.learning_objective_id INTO v_task_topic,v_current
    FROM public.tasks t WHERE t.id=v_task AND t.subject_id=v_subject AND t.is_published FOR UPDATE;
  IF NOT FOUND OR v_task_topic IS DISTINCT FROM v_exam THEN
    RAISE EXCEPTION 'Expected published task and original exam topic are required';
  END IF;
  IF v_current IS NOT NULL AND v_current IS DISTINCT FROM v_objective THEN
    RAISE EXCEPTION 'Task already has another objective; do not overwrite';
  END IF;
  IF EXISTS (SELECT 1 FROM public.learning_objectives lo WHERE lo.id=v_objective) THEN
    IF NOT EXISTS (SELECT 1 FROM public.learning_objectives lo
      WHERE lo.id=v_objective AND lo.topic_id=v_topic AND lo.pcs_key=v_key
        AND lo.status='published' AND lo.is_public AND lo.created_by=v_actor AND lo.version=1
        AND lo.title='Выбирать А/О в чередующихся корнях по правилу'
        AND lo.source_json->>'pilot'='first-lesson-20261208') THEN
      RAISE EXCEPTION 'Pilot objective identifier conflicts with existing data';
    END IF;
  ELSE
    IF EXISTS (SELECT 1 FROM public.learning_objectives lo
      WHERE lo.topic_id=v_topic AND (lo.pcs_key=v_key OR (lo.status='published' AND lo.is_public))) THEN
      RAISE EXCEPTION 'An objective already exists; stop rather than duplicate it';
    END IF;
    INSERT INTO public.learning_objectives
      (id,topic_id,title,description,theory,algorithm,status,is_public,pcs_key,pcs_version,version,source_json,created_by)
    VALUES (v_objective,v_topic,'Выбирать А/О в чередующихся корнях по правилу',
      'Определять гласную в корне, применяя соответствующее правило.',
      'Выбор гласной зависит от правила конкретного корня и его контекста; исключения проверяют отдельно.',
      'Определить корень, выбрать применимое правило и проверить условия и исключения.',
      'published',true,v_key,NULL,1,
      jsonb_build_object('pilot','first-lesson-20261208','material_id',v_material,'task_id',v_task),v_actor);
  END IF;
  IF v_current IS NULL THEN
    UPDATE public.tasks SET learning_objective_id=v_objective
      WHERE id=v_task AND learning_objective_id IS NULL;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> 1 THEN RAISE EXCEPTION 'Task changed concurrently'; END IF;
  END IF;
END $$;
COMMIT;
