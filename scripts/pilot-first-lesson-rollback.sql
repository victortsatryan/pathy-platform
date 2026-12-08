-- MANUAL ROLLBACK ONLY after separate approval and confirmed backup.
-- Capture preflight evidence that this exact link was absent before release.
-- psql -X -v ON_ERROR_STOP=1 -v pilot_actor_id=<admin-uuid> -v pilot_link_was_absent=yes -f ...
-- Drain writes throughout rollback to avoid a concurrent new reference.
-- Never delete the objective: archive it, and refuse rollback after any use.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('pathy.pilot_actor_id', :'pilot_actor_id', true) AS actor_setting \gset
SELECT set_config('pathy.pilot_link_was_absent', :'pilot_link_was_absent', true) AS link_setting \gset
DO $$
DECLARE
  v_topic constant uuid := 'cae9f1bd-11c0-413b-8df4-dc932d86a9e9';
  v_material constant uuid := '732e8911-ee6f-440a-a334-47811427c84c';
  v_task constant uuid := '7555fbec-be84-49c4-a61d-7cd4bc6b9804';
  v_objective constant uuid := '6da98437-abb6-453a-9d92-f142a4da5218';
  v_actor uuid := current_setting('pathy.pilot_actor_id')::uuid;
  v_current uuid;
BEGIN
  IF current_setting('pathy.pilot_link_was_absent') <> 'yes' THEN
    RAISE EXCEPTION 'Recorded evidence that the link was absent is required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=v_actor AND role::text='admin') THEN
    RAISE EXCEPTION 'Pilot actor must be an existing admin';
  END IF;
  PERFORM id FROM public.topics WHERE id=v_topic FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pilot topic missing'; END IF;
  SELECT learning_objective_id INTO v_current FROM public.tasks WHERE id=v_task FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pilot task missing'; END IF;
  PERFORM material_id FROM public.material_topic_links
    WHERE material_id=v_material AND topic_id=v_topic AND link_type='explains'
      AND link_source='explicit_admin' AND linked_by=v_actor FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pilot material link changed or was created by another actor'; END IF;
  PERFORM id FROM public.learning_objectives
    WHERE id=v_objective AND topic_id=v_topic AND pcs_key='pathy-pilot-root-vowels-20261208'
      AND created_by=v_actor AND source_json->>'pilot'='first-lesson-20261208' FOR UPDATE;
  IF NOT FOUND THEN
    -- The UI link committed, but objective/task transaction never committed.
    IF EXISTS (SELECT 1 FROM public.learning_objectives WHERE id=v_objective)
       OR v_current IS NOT NULL
       OR EXISTS (SELECT 1 FROM public.lesson_materials WHERE material_id=v_material) THEN
      RAISE EXCEPTION 'Partial pilot changed or was used; preserve history';
    END IF;
    DELETE FROM public.material_topic_links WHERE material_id=v_material AND topic_id=v_topic
      AND link_type='explains' AND link_source='explicit_admin' AND linked_by=v_actor;
    RETURN;
  END IF;
  IF v_current IS DISTINCT FROM v_objective THEN RAISE EXCEPTION 'Pilot task changed'; END IF;
  IF EXISTS (SELECT 1 FROM public.task_attempts WHERE task_id=v_task OR learning_objective_id=v_objective)
     OR EXISTS (SELECT 1 FROM public.lesson_tasks WHERE task_id=v_task)
     OR EXISTS (SELECT 1 FROM public.lesson_materials WHERE material_id=v_material)
     OR EXISTS (SELECT 1 FROM public.learning_path_items WHERE learning_objective_id=v_objective)
     OR EXISTS (SELECT 1 FROM public.lessons WHERE learning_objective_id=v_objective)
     OR EXISTS (SELECT 1 FROM public.content_candidates WHERE learning_objective_id=v_objective)
     OR EXISTS (SELECT 1 FROM public.tasks WHERE learning_objective_id=v_objective AND id<>v_task)
     OR EXISTS (SELECT 1 FROM public.materials WHERE learning_objective_id=v_objective)
     OR EXISTS (SELECT 1 FROM public.lo_examples WHERE learning_objective_id=v_objective)
     OR EXISTS (SELECT 1 FROM public.task_patterns WHERE learning_objective_id=v_objective)
     OR EXISTS (SELECT 1 FROM public.lo_sources WHERE learning_objective_id=v_objective)
     OR EXISTS (SELECT 1 FROM public.lo_diagnostic_settings WHERE learning_objective_id=v_objective) THEN
    RAISE EXCEPTION 'Pilot data has been used; preserve history and stop rollback';
  END IF;
  UPDATE public.tasks SET learning_objective_id=NULL WHERE id=v_task AND learning_objective_id=v_objective;
  DELETE FROM public.material_topic_links WHERE material_id=v_material AND topic_id=v_topic
    AND link_type='explains' AND link_source='explicit_admin' AND linked_by=v_actor;
  UPDATE public.learning_objectives SET status='archived',is_public=false
    WHERE id=v_objective AND topic_id=v_topic AND created_by=v_actor;
END $$;
COMMIT;
