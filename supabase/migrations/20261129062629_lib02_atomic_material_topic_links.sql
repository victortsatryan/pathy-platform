-- Transactional, source-bound topic-link edits; no production data is changed
-- by installing these functions. All table access stays in the private helper.
-- No active application handler deletes links directly; an authenticated
-- caller must go through the actor/provenance check in the function below.
REVOKE DELETE ON TABLE public.material_topic_links FROM PUBLIC, anon, authenticated;
CREATE SCHEMA IF NOT EXISTS pathy_internal;
REVOKE ALL ON SCHEMA pathy_internal FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA pathy_internal TO authenticated;

CREATE OR REPLACE FUNCTION pathy_internal.change_material_topic_links(
  p_job uuid, p_material_ids uuid[], p_topic uuid, p_action text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid(); j public.extractor_jobs%ROWTYPE; m public.materials%ROWTYPE;
  t public.topics%ROWTYPE; r public.extractor_job_units%ROWTYPE; existing public.material_topic_links%ROWTYPE;
  mid uuid; review_count int; chosen text; expected_status text; meta jsonb; event jsonb; primary_event jsonb; last_event jsonb; last_index bigint;
  changed int := 0; unchanged int := 0; primary_changed int := 0; now_at timestamptz := pg_catalog.now();
BEGIN
  IF actor IS NULL OR public.has_role(actor, 'admin'::public.app_role) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF p_action IS NULL OR p_action NOT IN ('add','remove','set_primary') OR (p_action IN ('add','remove') AND p_topic IS NULL) OR p_material_ids IS NULL OR
     pg_catalog.cardinality(p_material_ids) NOT BETWEEN 1 AND 25 OR
     EXISTS (SELECT 1 FROM pg_catalog.unnest(p_material_ids) x WHERE x IS NULL) OR
     (SELECT count(DISTINCT x) FROM pg_catalog.unnest(p_material_ids) x) <> pg_catalog.cardinality(p_material_ids)
    THEN RAISE EXCEPTION 'Invalid request'; END IF;
  SELECT * INTO j FROM public.extractor_jobs WHERE id=p_job FOR UPDATE;
  IF NOT FOUND OR j.status IS DISTINCT FROM 'published' OR j.subject_id IS NULL THEN RAISE EXCEPTION 'Invalid source job'; END IF;
  IF p_topic IS NOT NULL THEN
    SELECT * INTO t FROM public.topics WHERE id=p_topic FOR SHARE;
    IF NOT FOUND OR (p_action <> 'remove' AND t.subject_id IS DISTINCT FROM j.subject_id) THEN RAISE EXCEPTION 'Invalid topic subject'; END IF;
  END IF;
  IF p_action IN ('add','set_primary') AND p_topic IS NOT NULL THEN
    IF j.rights_basis NOT IN ('own','licensed','public_domain') OR j.rights_basis IS NULL THEN RAISE EXCEPTION 'Rights not confirmed'; END IF;
    PERFORM 1 FROM public.curriculum_topic_meta WHERE topic_id=p_topic AND review_status='approved' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Topic is not approved'; END IF;
  END IF;
  -- Stable order prevents deadlocks for overlapping material batches.
  FOR mid IN SELECT x FROM pg_catalog.unnest(p_material_ids) x ORDER BY x LOOP
    SELECT * INTO m FROM public.materials WHERE id=mid FOR UPDATE;
    IF NOT FOUND OR m.subject_id IS DISTINCT FROM j.subject_id OR
       m.extractor_metadata->>'job_id' IS DISTINCT FROM j.id::text OR
       m.extractor_metadata->>'source_sha256' IS DISTINCT FROM j.file_sha256
      THEN RAISE EXCEPTION 'Source material mismatch'; END IF;
    IF p_action IN ('add','set_primary') AND p_topic IS NOT NULL AND (m.status IS DISTINCT FROM 'published' OR m.is_public IS NOT TRUE)
      THEN RAISE EXCEPTION 'Source material not publishable'; END IF;
    IF p_action='set_primary' AND m.topic_id IS NOT DISTINCT FROM p_topic THEN unchanged:=unchanged+1; CONTINUE; END IF;
    -- Material FOR UPDATE conflicts with the FK key-share acquired by new
    -- lesson assignments, so the subsequent check observes prior commits.
    IF EXISTS (SELECT 1 FROM public.lesson_materials WHERE material_id=mid) THEN RAISE EXCEPTION 'Material is used in a lesson'; END IF;
    meta:=COALESCE(m.extractor_metadata,'{}'::jsonb);
    IF pg_catalog.jsonb_typeof(meta->'topic_assignment_history') NOT IN ('array','null') THEN RAISE EXCEPTION 'Invalid history'; END IF;
    IF p_action IN ('add','set_primary') AND p_topic IS NOT NULL THEN
      SELECT count(*) INTO review_count FROM public.extractor_job_units WHERE job_id=j.id AND material_id=mid;
      IF review_count<>1 THEN RAISE EXCEPTION 'Source review is not unique'; END IF;
      SELECT * INTO r FROM public.extractor_job_units WHERE job_id=j.id AND material_id=mid FOR SHARE;
      chosen := CASE r.review_choice WHEN 'keep_original' THEN r.raw->>'content_text' WHEN 'accept_corrected' THEN r.reviewed_text ELSE NULL END;
      expected_status := CASE r.review_choice WHEN 'keep_original' THEN 'human_approved_original' WHEN 'accept_corrected' THEN 'human_corrected' ELSE NULL END;
      IF expected_status IS NULL OR r.reviewed_by IS NULL OR r.reviewed_at IS NULL OR r.publish_state IS NULL OR r.publish_state NOT IN ('published','existing') OR
         m.extractor_metadata->>'role' IS DISTINCT FROM 'student_material' OR
         m.extractor_metadata->>'review_status' IS DISTINCT FROM expected_status OR
         m.extractor_metadata->>'unit_id' IS DISTINCT FROM r.unit_id OR
         r.raw->>'unit_id' IS DISTINCT FROM r.unit_id OR r.raw->>'role' IS DISTINCT FROM 'student_material' OR
         r.raw#>>'{source,sha256}' IS DISTINCT FROM j.file_sha256 OR chosen IS NULL OR
         pg_catalog.btrim(chosen) = '' OR pg_catalog.btrim(chosen) IS DISTINCT FROM pg_catalog.btrim(m.content_text) OR
         EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(CASE WHEN pg_catalog.jsonb_typeof(r.raw#>'{source,source_blocks}')='array' THEN r.raw#>'{source,source_blocks}' ELSE '[]'::jsonb END) b
                 WHERE b#>>'{educational_classification_v06,role}'='teacher_private' OR b#>>'{source,private_role}'='teacher_private')
        THEN RAISE EXCEPTION 'Source review mismatch'; END IF;
    END IF;
    IF p_action='set_primary' THEN
      primary_event:=pg_catalog.jsonb_build_object('action','set_primary','material_id',mid,'old_topic_id',m.topic_id,'new_topic_id',p_topic,
        'topic_id',p_topic,'by',actor,'at',now_at,'mode','explicit_admin_material','provenance',pg_catalog.jsonb_build_object('job_id',j.id,'source_sha256',j.file_sha256));
      meta:=pg_catalog.jsonb_set(meta,'{topic_assignment_history}',(CASE WHEN pg_catalog.jsonb_typeof(meta->'topic_assignment_history')='array' THEN meta->'topic_assignment_history' ELSE '[]'::jsonb END)||pg_catalog.jsonb_build_array(primary_event),true);
      meta:=pg_catalog.jsonb_set(meta,'{topic_assignment}',CASE WHEN p_topic IS NULL THEN 'null'::jsonb ELSE primary_event END,true);
      UPDATE public.materials SET topic_id=p_topic,extractor_metadata=meta WHERE id=mid;
      changed:=changed+1; primary_changed:=primary_changed+1; CONTINUE;
    END IF;
    SELECT * INTO existing FROM public.material_topic_links WHERE material_id=mid AND topic_id=p_topic FOR UPDATE;
    IF p_action='add' THEN
      IF existing.material_id IS NOT NULL THEN unchanged:=unchanged+1; CONTINUE; END IF;
      INSERT INTO public.material_topic_links(material_id,topic_id,link_type,link_source,linked_by,linked_at)
        VALUES(mid,p_topic,'explains','explicit_admin',actor,now_at);
      SELECT e,ord INTO last_event,last_index FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(meta->'topic_assignment_history')='array' THEN meta->'topic_assignment_history' ELSE '[]'::jsonb END
      ) WITH ORDINALITY z(e,ord) WHERE e->>'topic_id'=p_topic::text AND e->>'action' IN ('add','remove','restore') ORDER BY ord DESC LIMIT 1;
      event:=pg_catalog.jsonb_build_object('action',CASE WHEN last_event->>'action'='remove' AND last_event->>'by'=actor::text THEN 'restore' ELSE 'add' END,
        'material_id',mid,'topic_id',p_topic,'by',actor,'at',now_at,'link_source','explicit_admin','old',NULL,'new','explicit_admin',
        'provenance',pg_catalog.jsonb_build_object('job_id',j.id,'source_sha256',j.file_sha256),
        'restores_history_index',CASE WHEN last_event->>'action'='remove' AND last_event->>'by'=actor::text THEN last_index ELSE NULL END);
    ELSE
      IF existing.material_id IS NULL THEN unchanged:=unchanged+1; CONTINUE; END IF;
      IF existing.link_source <> 'explicit_admin' OR existing.linked_by IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Link belongs to another actor or source'; END IF;
      IF m.topic_id=p_topic THEN RAISE EXCEPTION 'Primary topic requires separate change'; END IF;
      DELETE FROM public.material_topic_links WHERE material_id=mid AND topic_id=p_topic;
      event:=pg_catalog.jsonb_build_object('action','remove','material_id',mid,'topic_id',p_topic,'by',actor,'at',now_at,'old','explicit_admin','new',NULL,
        'provenance',pg_catalog.jsonb_build_object('job_id',j.id,'source_sha256',j.file_sha256),
        'previous_link',pg_catalog.jsonb_build_object('link_type',existing.link_type,'link_source',existing.link_source,'linked_by',existing.linked_by,'linked_at',existing.linked_at));
    END IF;
    meta:=pg_catalog.jsonb_set(meta,'{topic_assignment_history}',(CASE WHEN pg_catalog.jsonb_typeof(meta->'topic_assignment_history')='array' THEN meta->'topic_assignment_history' ELSE '[]'::jsonb END)||pg_catalog.jsonb_build_array(event),true);
    IF p_action='add' AND m.topic_id IS NULL THEN
      primary_event:=pg_catalog.jsonb_build_object('action','set_primary','material_id',mid,'old_topic_id',NULL,'new_topic_id',p_topic,
        'topic_id',p_topic,'by',actor,'at',now_at,'mode','explicit_admin_first_topic','provenance',pg_catalog.jsonb_build_object('job_id',j.id,'source_sha256',j.file_sha256));
      meta:=pg_catalog.jsonb_set(meta,'{topic_assignment_history}',(CASE WHEN pg_catalog.jsonb_typeof(meta->'topic_assignment_history')='array' THEN meta->'topic_assignment_history' ELSE '[]'::jsonb END)||pg_catalog.jsonb_build_array(primary_event),true);
      meta:=pg_catalog.jsonb_set(meta,'{topic_assignment}',primary_event,true);
      m.topic_id:=p_topic; primary_changed:=primary_changed+1;
    END IF;
    UPDATE public.materials SET topic_id=m.topic_id,extractor_metadata=meta WHERE id=mid;
    changed:=changed+1;
  END LOOP;
  RETURN pg_catalog.jsonb_build_object('changed',changed,'unchanged',unchanged,'primary_changed',primary_changed);
END $$;
REVOKE ALL ON FUNCTION pathy_internal.change_material_topic_links(uuid,uuid[],uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION pathy_internal.change_material_topic_links(uuid,uuid[],uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.lib02_change_material_topic_links(p_job uuid,p_material_ids uuid[],p_topic uuid,p_action text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  SELECT pathy_internal.change_material_topic_links(p_job,p_material_ids,p_topic,p_action)
$$;
REVOKE ALL ON FUNCTION public.lib02_change_material_topic_links(uuid,uuid[],uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.lib02_change_material_topic_links(uuid,uuid[],uuid,text) TO authenticated;
