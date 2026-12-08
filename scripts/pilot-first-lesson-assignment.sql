-- MANUAL RELEASE STEP, not a schema migration. Never execute without approval.
-- Run only after the existing admin UI's linkMaterialToApprovedTopic has added
-- the specified material/topic link and an editor has identified an EXISTING
-- published, public objective for that topic. No source/answer text is read.
-- psql -X -v ON_ERROR_STOP=1 -v pilot_objective_id=<approved-uuid> -f ...
-- Run on the verified target through an approved authenticated SQL mechanism.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('pathy.pilot_objective_id', :'pilot_objective_id', true);
DO $$
DECLARE
  v_topic constant uuid := 'cae9f1bd-11c0-413b-8df4-dc932d86a9e9';
  v_exam constant uuid := 'eb63f15b-f05d-402b-8007-61a90bb9cee9';
  v_material constant uuid := '732e8911-ee6f-440a-a334-47811427c84c';
  v_task constant uuid := '7555fbec-be84-49c4-a61d-7cd4bc6b9804';
  v_objective uuid := current_setting('pathy.pilot_objective_id')::uuid;
  v_subject uuid;
  v_task_topic uuid;
  v_current uuid;
  v_updated int;
BEGIN
  SELECT t.subject_id INTO v_subject FROM public.topics t
    JOIN public.curriculum_topic_meta cm ON cm.topic_id=t.id
    WHERE t.id=v_topic AND t.is_public AND cm.review_status='approved' FOR SHARE OF t,cm;
  IF v_subject IS NULL THEN RAISE EXCEPTION 'Pilot topic is unavailable or unapproved'; END IF;
  PERFORM lo.id FROM public.learning_objectives lo
    WHERE lo.id=v_objective AND lo.topic_id=v_topic AND lo.status='published' AND lo.is_public FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Objective is not an existing public published objective of the pilot topic'; END IF;
  PERFORM m.id FROM public.materials m JOIN public.material_topic_links ml ON ml.material_id=m.id
    WHERE m.id=v_material AND m.topic_id=v_exam AND m.subject_id=v_subject
      AND m.status='published' AND m.is_public AND ml.topic_id=v_topic FOR SHARE OF m,ml;
  IF NOT FOUND THEN RAISE EXCEPTION 'Expected published material and its approved topic link are required'; END IF;
  SELECT t.topic_id,t.learning_objective_id INTO v_task_topic,v_current
    FROM public.tasks t WHERE t.id=v_task AND t.subject_id=v_subject AND t.is_published FOR UPDATE;
  IF NOT FOUND OR v_task_topic IS DISTINCT FROM v_exam THEN
    RAISE EXCEPTION 'Expected published task and original exam topic are required';
  END IF;
  IF v_current IS NOT NULL AND v_current IS DISTINCT FROM v_objective THEN
    RAISE EXCEPTION 'Task already has another objective; do not overwrite';
  END IF;
  IF v_current IS NULL THEN
    UPDATE public.tasks SET learning_objective_id=v_objective
      WHERE id=v_task AND learning_objective_id IS NULL;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> 1 THEN RAISE EXCEPTION 'Task changed concurrently'; END IF;
  END IF;
END $$;
COMMIT;
