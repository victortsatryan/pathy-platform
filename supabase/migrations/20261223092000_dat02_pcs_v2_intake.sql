-- DAT-02: extend the existing PCS intake, not a second publication writer.
-- The v2 document is the canonical source_json. The only permitted import is
-- a private draft. Approval/publication and immutable history remain with
-- the editorial lifecycle (LIB-01/DAT-03), not the file importer.
CREATE OR REPLACE FUNCTION public.pcs_v2_valid(p jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog AS $$
DECLARE
  m jsonb := p->'metadata';
  k jsonb := p->'knowledge';
  e jsonb; f text; g text; ids text[] := '{}'; mistakes text[] := '{}'; relations text[] := '{}';
BEGIN
  IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR
     NOT (p ?& ARRAY['metadata','knowledge','examples','typical_mistakes','relations','references']) OR
     (p - ARRAY['metadata','knowledge','examples','typical_mistakes','relations','references']) <> '{}'::jsonb THEN
    RETURN false;
  END IF;
  IF jsonb_typeof(m) IS DISTINCT FROM 'object' OR jsonb_typeof(k) IS DISTINCT FROM 'object' OR
     jsonb_typeof(p->'examples') IS DISTINCT FROM 'object' OR
     jsonb_typeof(p->'typical_mistakes') IS DISTINCT FROM 'object' OR
     jsonb_typeof(p->'relations') IS DISTINCT FROM 'object' OR
     jsonb_typeof(p->'references') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  FOREACH f IN ARRAY ARRAY['id','version','status','education_system','program','subject','topic','learning_objective'] LOOP
    IF jsonb_typeof(m->f) IS DISTINCT FROM 'string' OR btrim(m->>f) = '' THEN RETURN false; END IF;
  END LOOP;
  IF (m - ARRAY['id','version','status','created_at','updated_at','education_system','program','grade','subject','topic','subtopic','learning_objective']) <> '{}'::jsonb THEN RETURN false; END IF;
  FOREACH f IN ARRAY ARRAY['id','learning_objective'] LOOP
    IF m->>f !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$' THEN RETURN false; END IF;
  END LOOP;
  FOREACH f IN ARRAY ARRAY['program','subject','topic'] LOOP
    IF m->>f !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
  END LOOP;
  IF m->>'subtopic' IS NOT NULL AND (jsonb_typeof(m->'subtopic') <> 'string' OR m->>'subtopic' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR lower(m->>'subtopic') = lower(m->>'topic')) THEN RETURN false; END IF;
  IF m->>'version' !~ '^[1-9][0-9]{0,8}$' OR m->>'status' NOT IN ('draft','review','approved','published','deprecated') THEN RETURN false; END IF;
  FOREACH f IN ARRAY ARRAY['question','intuition','rule','why','self_check'] LOOP
    IF jsonb_typeof(k->f) IS DISTINCT FROM 'string' OR btrim(k->>f) = '' THEN RETURN false; END IF;
  END LOOP;
  IF (k - ARRAY['question','intuition','rule','why','self_check']) <> '{}'::jsonb THEN RETURN false; END IF;
  IF jsonb_typeof(p#>'{typical_mistakes,mistakes}') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  IF jsonb_array_length(p#>'{typical_mistakes,mistakes}') < 1 THEN RETURN false; END IF;
  FOR e IN SELECT value FROM jsonb_array_elements(p#>'{typical_mistakes,mistakes}') LOOP
    IF jsonb_typeof(e) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
    FOREACH f IN ARRAY ARRAY['id','description','reason','how_to_avoid'] LOOP
      IF jsonb_typeof(e->f) IS DISTINCT FROM 'string' OR btrim(e->>f) = '' THEN RETURN false; END IF;
    END LOOP;
    IF (e - ARRAY['id','description','reason','how_to_avoid']) <> '{}'::jsonb OR e->>'id' !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$' OR e->>'id' = ANY(mistakes) THEN RETURN false; END IF;
    mistakes := array_append(mistakes,e->>'id');
  END LOOP;
  FOREACH g IN ARRAY ARRAY['correct','incorrect','counter_examples'] LOOP
    IF jsonb_typeof(p->'examples'->g) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
    IF jsonb_array_length(p->'examples'->g) < (CASE WHEN g='correct' THEN 2 ELSE 1 END) THEN RETURN false; END IF;
    FOR e IN SELECT value FROM jsonb_array_elements(p->'examples'->g) LOOP
      IF jsonb_typeof(e) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
      FOREACH f IN ARRAY ARRAY['id','statement','explanation'] LOOP
        IF jsonb_typeof(e->f) IS DISTINCT FROM 'string' OR btrim(e->>f) = '' THEN RETURN false; END IF;
      END LOOP;
      IF e->>'id' !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$' OR e->>'id' = ANY(ids) THEN RETURN false; END IF;
      ids := array_append(ids,e->>'id');
      IF g='incorrect' THEN
        IF (e - ARRAY['id','statement','explanation','correction','mistake_id']) <> '{}'::jsonb OR
           jsonb_typeof(e->'correction') IS DISTINCT FROM 'string' OR btrim(e->>'correction') = '' OR
           jsonb_typeof(e->'mistake_id') IS DISTINCT FROM 'string' OR NOT (e->>'mistake_id' = ANY(mistakes)) THEN RETURN false; END IF;
      ELSIF (e - ARRAY['id','statement','explanation']) <> '{}'::jsonb THEN RETURN false;
      END IF;
    END LOOP;
  END LOOP;
  FOREACH g IN ARRAY ARRAY['prerequisites','related','next'] LOOP
    IF jsonb_typeof(p->'relations'->g) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
    FOR e IN SELECT value FROM jsonb_array_elements(p->'relations'->g) LOOP
      IF jsonb_typeof(e) IS DISTINCT FROM 'string' THEN RETURN false; END IF;
      f := e#>>'{}';
      IF f !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$' OR f = ANY(relations) OR f=m->>'id' OR f=m->>'topic' OR f=m->>'learning_objective' OR f=coalesce(m->>'subtopic','') THEN RETURN false; END IF;
      relations := array_append(relations,f);
    END LOOP;
  END LOOP;
  IF ((p->'examples') - ARRAY['correct','incorrect','counter_examples']) <> '{}'::jsonb OR
     ((p->'typical_mistakes') - 'mistakes') <> '{}'::jsonb OR
     ((p->'relations') - ARRAY['prerequisites','related','next']) <> '{}'::jsonb THEN RETURN false; END IF;
  IF jsonb_array_length(p->'references')<1 THEN RETURN false; END IF;
  FOR e IN SELECT value FROM jsonb_array_elements(p->'references') LOOP
    IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR (e - ARRAY['type','title','edition','year','url']) <> '{}'::jsonb THEN RETURN false; END IF;
    FOREACH f IN ARRAY ARRAY['type','title'] LOOP
      IF jsonb_typeof(e->f) IS DISTINCT FROM 'string' OR btrim(e->>f)='' THEN RETURN false; END IF;
    END LOOP;
    IF e->>'year' IS NOT NULL AND (jsonb_typeof(e->'year') <> 'number' OR e->>'year' !~ '^[1-9][0-9]*$') THEN RETURN false; END IF;
    IF e->>'url' IS NOT NULL AND (jsonb_typeof(e->'url') <> 'string' OR e->>'url' !~ '^[a-zA-Z][a-zA-Z0-9+.-]*:') THEN RETURN false; END IF;
    IF e->>'edition' IS NOT NULL AND jsonb_typeof(e->'edition') <> 'string' THEN RETURN false; END IF;
  END LOOP;
  FOREACH f IN ARRAY ARRAY['created_at','updated_at'] LOOP
    IF m ? f AND jsonb_typeof(m->f) IS DISTINCT FROM 'string' THEN RETURN false; END IF;
  END LOOP;
  IF m->>'grade' IS NOT NULL AND jsonb_typeof(m->'grade') <> 'string' THEN RETURN false; END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.pcs_v2_valid(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pcs_v2_valid(jsonb) TO authenticated, service_role;

-- No existing legacy knowledge is relabeled. Keep its current four statuses.
ALTER TABLE public.learning_objectives DROP CONSTRAINT learning_objectives_status_check;
ALTER TABLE public.learning_objectives ADD CONSTRAINT learning_objectives_status_check CHECK (
  CASE WHEN pcs_version='2.0' THEN status IN ('draft','review','approved','published','deprecated')
  ELSE status IN ('draft','reviewed','published','archived') END
);
-- During the intake stage, no v2 row can be promoted via a direct table write
-- or an old editor. Replace this draft/review-only condition in the shared
-- editorial publisher when its rights, approval and history checks exist.
ALTER TABLE public.learning_objectives ADD CONSTRAINT learning_objectives_pcs_v2_intake_check CHECK (
  CASE WHEN objective_type='knowledge' OR coalesce(pcs_version ~* '^(PCS[- ]?)?v?2([.]|$)',false)
      OR coalesce(source_json ? 'metadata' OR source_json ? 'knowledge',false) THEN
    coalesce(objective_type='knowledge' AND pcs_version='2.0' AND status IN ('draft','review') AND NOT is_public
      AND public.pcs_v2_valid(source_json)
      AND pcs_key=source_json#>>'{metadata,id}'
      AND version::text=source_json#>>'{metadata,version}'
      AND status=source_json#>>'{metadata,status}'
      AND title=source_json#>>'{knowledge,question}'
      AND theory=source_json#>>'{knowledge,rule}'
      AND algorithm=source_json#>>'{knowledge,self_check}'
      AND topic_id::text=lower(coalesce(source_json#>>'{metadata,subtopic}',source_json#>>'{metadata,topic}')),false)
  ELSE true END
);
CREATE UNIQUE INDEX learning_objectives_v2_stable_id_uniq ON public.learning_objectives(pcs_key) WHERE pcs_version='2.0';

-- Prevent converting an existing v2 draft into a legacy published skill
-- by relabeling all of its discriminator columns in one UPDATE.
CREATE FUNCTION public.pcs_v2_preserve_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $identity$
BEGIN
  IF OLD.pcs_version='2.0' AND (
    NEW.pcs_version IS DISTINCT FROM OLD.pcs_version OR NEW.objective_type IS DISTINCT FROM OLD.objective_type
    OR NEW.pcs_key IS DISTINCT FROM OLD.pcs_key OR NEW.topic_id IS DISTINCT FROM OLD.topic_id OR NEW.version IS DISTINCT FROM OLD.version
  ) THEN RAISE EXCEPTION 'PCS v2 identity and version cannot be rewritten'; END IF;
  RETURN NEW;
END;
$identity$;
REVOKE ALL ON FUNCTION public.pcs_v2_preserve_identity() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER pcs_v2_preserve_identity BEFORE UPDATE ON public.learning_objectives
FOR EACH ROW EXECUTE FUNCTION public.pcs_v2_preserve_identity();


-- Keep the existing RPC as the only public entry point; its old implementation
-- remains an internal compatibility branch, not an exposed second importer.
ALTER FUNCTION public.pcs_import(jsonb,text) RENAME TO pcs_import_legacy;
REVOKE ALL ON FUNCTION public.pcs_import_legacy(jsonb,text) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.pcs_import(payload jsonb, mode text DEFAULT 'update')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  m jsonb := payload->'metadata';
  k jsonb := payload->'knowledge';
  v_topic uuid; v_subject uuid; v_program uuid;
  existing public.learning_objectives%ROWTYPE;
  v_id uuid; v_key text; ref_id text;
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Only admins can import content'; END IF;
  IF mode IS NULL OR mode NOT IN ('update','new_version','skip') THEN RAISE EXCEPTION 'Invalid import mode'; END IF;
  IF NOT coalesce(payload ? 'metadata' OR payload ? 'knowledge',false) THEN
    IF coalesce(payload->>'pcs_version' ~* '^(PCS[- ]?)?v?2([.]|$)',false) OR
       EXISTS(SELECT 1 FROM public.learning_objectives l WHERE l.pcs_key=payload#>>'{learning_objective,key}' AND l.pcs_version='2.0') THEN
      RAISE EXCEPTION 'Legacy payload cannot create or replace PCS v2';
    END IF;
    RETURN public.pcs_import_legacy(payload,mode);
  END IF;
  IF NOT public.pcs_v2_valid(payload) OR m->>'status' IS DISTINCT FROM 'draft' OR m->>'version' IS DISTINCT FROM '1' OR mode='new_version' THEN
    RAISE EXCEPTION 'PCS v2 intake accepts a complete initial draft only';
  END IF;
  v_key := m->>'id'; v_subject := (m->>'subject')::uuid; v_program := (m->>'program')::uuid;
  v_topic := coalesce(m->>'subtopic',m->>'topic')::uuid;
  IF NOT EXISTS (SELECT 1 FROM public.subject_programs p WHERE p.id=v_program AND p.subject_id=v_subject)
    OR NOT EXISTS (SELECT 1 FROM public.topics t JOIN public.curriculum_topic_meta c ON c.topic_id=t.id
      WHERE t.id=v_topic AND t.subject_id=v_subject AND c.review_status='approved'
      AND (m->>'subtopic' IS NULL OR t.parent_topic_id=(m->>'topic')::uuid)) THEN
    RAISE EXCEPTION 'PCS v2 requires an existing approved curriculum topic and program of the same subject';
  END IF;
  FOR ref_id IN SELECT jsonb_array_elements_text((payload#>'{relations,prerequisites}') || (payload#>'{relations,related}') || (payload#>'{relations,next}')) LOOP
    IF EXISTS (SELECT 1 FROM public.topics t LEFT JOIN public.curriculum_topic_meta c ON c.topic_id=t.id WHERE t.id::text=lower(ref_id) OR t.pcs_key=ref_id OR c.catalog_key=ref_id)
      OR EXISTS (SELECT 1 FROM public.learning_objectives l WHERE l.pcs_key=ref_id AND l.objective_type<>'knowledge') THEN
      RAISE EXCEPTION 'PCS relations cannot target topics or skills';
    END IF;
  END LOOP;
  -- Serialize repeated imports of a stable knowledge ID. Existing UUIDs survive.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pathy-pcs-v2:'||v_key,0));
  IF (SELECT count(*) FROM public.learning_objectives l WHERE l.pcs_key=v_key)>1 THEN RAISE EXCEPTION 'Ambiguous PCS ID'; END IF;
  SELECT * INTO existing FROM public.learning_objectives l WHERE l.pcs_key=v_key FOR UPDATE;
  IF FOUND THEN
    IF existing.pcs_version IS DISTINCT FROM '2.0' OR existing.objective_type IS DISTINCT FROM 'knowledge' OR existing.topic_id<>v_topic OR existing.status<>'draft' OR existing.version<>1 THEN
      RAISE EXCEPTION 'PCS ID conflicts with an existing unit or non-draft version';
    END IF;
    IF mode='skip' OR existing.source_json=payload THEN
      RETURN jsonb_build_object('status','skipped','learning_objective_id',existing.id,'created',0,'updated',0);
    END IF;
    UPDATE public.learning_objectives SET source_json=payload,title=k->>'question',theory=k->>'rule',algorithm=k->>'self_check',updated_at=now() WHERE id=existing.id;
    RETURN jsonb_build_object('status','updated','learning_objective_id',existing.id,'created',0,'updated',1);
  END IF;
  IF mode='skip' THEN RETURN jsonb_build_object('status','skipped','created',0,'updated',0); END IF;
  INSERT INTO public.learning_objectives(topic_id,title,objective_type,status,is_public,pcs_key,pcs_version,version,source_json,theory,algorithm,created_by)
  VALUES(v_topic,k->>'question','knowledge','draft',false,v_key,'2.0',1,payload,k->>'rule',k->>'self_check',auth.uid())
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status','created','learning_objective_id',v_id,'created',1,'updated',0);
END;
$$;
REVOKE ALL ON FUNCTION public.pcs_import(jsonb,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.pcs_import(jsonb,text) TO authenticated;
