-- DAT-03.2: revision identity and provenance foundation. No data is
-- published or withdrawn here. Existing row UUIDs and content stay unchanged.
-- v1 is a compatibility spelling for 1.0, not a rewrite of approved JSON.
CREATE FUNCTION public.next_content_revision(p_label text,p_bump text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $version$
  SELECT CASE WHEN p_label ~ '^[1-9][0-9]{0,8}[.](0|[1-9][0-9]{0,8})$' THEN
    CASE p_bump WHEN 'major' THEN (split_part(p_label,'.',1)::int+1)::text||'.0'
      WHEN 'minor' THEN split_part(p_label,'.',1)||'.'||(split_part(p_label,'.',2)::int+1)::text END
  END
$version$;
CREATE FUNCTION public.valid_revision_info(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $info$
 SELECT coalesce(jsonb_typeof(p)='object' AND p->>'origin'='new_revision'
  AND jsonb_typeof(p->'author')='string' AND btrim(p->>'author')<>''
  AND jsonb_typeof(p->'created_at')='string' AND btrim(p->>'created_at')<>''
  AND jsonb_typeof(p->'change_reason')='string' AND btrim(p->>'change_reason')<>''
  AND jsonb_typeof(p->'changed_sections')='array' AND jsonb_array_length(p->'changed_sections')>0
  AND p->>'rights_status'='pending',false)
$info$;
-- Existing baseline provenance is already held in source_json, references,
-- extractor_metadata, source_name/url, license fields and editorial events.
-- Do not invent earlier versions, source hashes, authors, or rights decisions.
ALTER TABLE public.learning_objectives
  ADD COLUMN revision_label text GENERATED ALWAYS AS (
    CASE WHEN pcs_version='2.0' THEN CASE WHEN source_json#>>'{metadata,version}'='1' THEN '1.0' ELSE source_json#>>'{metadata,version}' END END
  ) STORED,
  ADD COLUMN revision_parent_id uuid REFERENCES public.learning_objectives(id) ON DELETE RESTRICT,
  ADD COLUMN revision_info jsonb NOT NULL DEFAULT '{"origin":"baseline","rights_status":"unverified"}'::jsonb;
ALTER TABLE public.learning_objectives DROP CONSTRAINT learning_objectives_pcs_v2_intake_check;
DROP INDEX public.learning_objectives_pcs_key_topic_uniq;
DROP INDEX public.learning_objectives_v2_stable_id_uniq;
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
  IF m->>'version' !~ '^(1|[1-9][0-9]{0,8}[.](0|[1-9][0-9]{0,8})) OR m->>'status' NOT IN ('draft','review','approved','published','deprecated') THEN RETURN false; END IF;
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

 OR m->>'status' NOT IN ('draft','review','approved','published','deprecated') THEN RETURN false; END IF;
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

ALTER TABLE public.learning_objectives ADD CONSTRAINT learning_objectives_pcs_v2_intake_check CHECK (
  CASE WHEN objective_type='knowledge' OR coalesce(pcs_version ~* '^(PCS[- ]?)?v?2([.]|$)',false)
      OR coalesce(source_json ? 'metadata' OR source_json ? 'knowledge',false) THEN
    coalesce(objective_type='knowledge' AND pcs_version='2.0' AND status IN ('draft','review','approved','published','deprecated')
      AND is_public=(status='published') AND jsonb_typeof(pcs_editorial)='array'
      AND public.pcs_v2_valid(source_json)
      AND pcs_key=source_json#>>'{metadata,id}'
      AND revision_label=CASE WHEN source_json#>>'{metadata,version}'='1' THEN '1.0' ELSE source_json#>>'{metadata,version}' END
      AND ((version=1 AND revision_parent_id IS NULL AND revision_label='1.0') OR (version>1 AND revision_parent_id IS NOT NULL AND revision_label<>'1.0'))
      AND status=source_json#>>'{metadata,status}'
      AND title=source_json#>>'{knowledge,question}'
      AND theory=source_json#>>'{knowledge,rule}'
      AND algorithm=source_json#>>'{knowledge,self_check}'
      AND topic_id::text=lower(coalesce(source_json#>>'{metadata,subtopic}',source_json#>>'{metadata,topic}')),false)
  ELSE true END
);
CREATE UNIQUE INDEX learning_objectives_legacy_key_topic_uniq ON public.learning_objectives(topic_id,pcs_key) WHERE pcs_key IS NOT NULL AND pcs_version IS DISTINCT FROM '2.0';
CREATE UNIQUE INDEX learning_objectives_v2_revision_uniq ON public.learning_objectives(pcs_key,revision_label) WHERE pcs_version='2.0';
CREATE UNIQUE INDEX learning_objectives_v2_ordinal_uniq ON public.learning_objectives(pcs_key,version) WHERE pcs_version='2.0';
CREATE UNIQUE INDEX learning_objectives_v2_active_uniq ON public.learning_objectives(pcs_key) WHERE pcs_version='2.0' AND status='published';
CREATE UNIQUE INDEX learning_objectives_v2_successor_uniq ON public.learning_objectives(revision_parent_id) WHERE pcs_version='2.0' AND revision_parent_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.pcs_v2_preserve_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $identity$
DECLARE
  last_event jsonb;
  writer name;
BEGIN
  SELECT pg_catalog.pg_get_userbyid(proowner) INTO writer
  FROM pg_catalog.pg_proc WHERE oid='public.pcs_import(jsonb,text)'::regprocedure;
  IF TG_OP='DELETE' THEN
    IF OLD.pcs_version='2.0' THEN RAISE EXCEPTION 'PCS v2 deletion requires the version lifecycle'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='UPDATE' AND OLD.pcs_version='2.0' AND (
    NEW.pcs_version IS DISTINCT FROM OLD.pcs_version OR NEW.objective_type IS DISTINCT FROM OLD.objective_type
    OR NEW.pcs_key IS DISTINCT FROM OLD.pcs_key OR NEW.topic_id IS DISTINCT FROM OLD.topic_id OR NEW.version IS DISTINCT FROM OLD.version
    OR NEW.revision_parent_id IS DISTINCT FROM OLD.revision_parent_id OR NEW.revision_info IS DISTINCT FROM OLD.revision_info
    OR NEW.source_json#>>'{metadata,version}' IS DISTINCT FROM OLD.source_json#>>'{metadata,version}'
    OR NEW.source_json#>>'{metadata,subject}' IS DISTINCT FROM OLD.source_json#>>'{metadata,subject}'
    OR NEW.source_json#>>'{metadata,program}' IS DISTINCT FROM OLD.source_json#>>'{metadata,program}'
  ) THEN RAISE EXCEPTION 'PCS v2 identity and version cannot be rewritten'; END IF;
  IF NEW.pcs_version IS DISTINCT FROM '2.0' THEN RETURN NEW; END IF;
  IF current_user IS DISTINCT FROM writer THEN RAISE EXCEPTION 'Use the PCS editorial or import RPC'; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.status<>'draft' OR NEW.pcs_editorial<>'[]'::jsonb THEN RAISE EXCEPTION 'PCS v2 must start as draft'; END IF;
    IF NEW.version>1 AND NOT EXISTS (
      SELECT 1 FROM public.learning_objectives prev
      WHERE prev.id=NEW.revision_parent_id AND prev.pcs_version='2.0' AND prev.pcs_key=NEW.pcs_key
        AND prev.topic_id=NEW.topic_id AND prev.version=NEW.version-1 AND prev.status='published'
        AND prev.source_json#>>'{metadata,subject}'=NEW.source_json#>>'{metadata,subject}'
        AND prev.source_json#>>'{metadata,program}'=NEW.source_json#>>'{metadata,program}'
        AND (NEW.source_json#>>'{metadata,version}') IN (
          public.next_content_revision(prev.revision_label,'minor'),public.next_content_revision(prev.revision_label,'major'))
        AND public.valid_revision_info(NEW.revision_info)
    ) THEN RAISE EXCEPTION 'Invalid PCS predecessor or revision metadata'; END IF;
    RETURN NEW;
  END IF;
  IF OLD.pcs_version IS DISTINCT FROM '2.0' THEN RAISE EXCEPTION 'Cannot relabel legacy as PCS v2'; END IF;
  IF OLD.status<>'draft' AND (NEW.source_json #- '{metadata,status}') IS DISTINCT FROM (OLD.source_json #- '{metadata,status}') THEN
    RAISE EXCEPTION 'Reviewed PCS content is immutable; return to draft before editing';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT ((OLD.status='draft' AND NEW.status='review') OR (OLD.status='review' AND NEW.status IN ('draft','approved'))
      OR (OLD.status='approved' AND NEW.status='published') OR (OLD.status='published' AND NEW.status='deprecated')) THEN
      RAISE EXCEPTION 'Invalid PCS editorial transition';
    END IF;
    last_event := NEW.pcs_editorial->-1;
    IF jsonb_array_length(NEW.pcs_editorial)<>jsonb_array_length(OLD.pcs_editorial)+1
      OR (NEW.pcs_editorial - (jsonb_array_length(NEW.pcs_editorial)-1)) IS DISTINCT FROM OLD.pcs_editorial
      OR last_event->>'from' IS DISTINCT FROM OLD.status OR last_event->>'to' IS DISTINCT FROM NEW.status
      OR last_event->>'actor' IS DISTINCT FROM auth.uid()::text OR auth.uid() IS NULL
      OR last_event->>'content_fingerprint' IS DISTINCT FROM md5((NEW.source_json #- '{metadata,status}')::text)
      OR (NEW.status='approved' AND coalesce(btrim(last_event->>'rights_basis'),'')='')
    THEN RAISE EXCEPTION 'PCS editorial decision required'; END IF;
  ELSIF NEW.pcs_editorial IS DISTINCT FROM OLD.pcs_editorial THEN
    RAISE EXCEPTION 'PCS editorial history cannot be rewritten';
  END IF;
  RETURN NEW;
END;
$identity$;
REVOKE ALL ON FUNCTION public.pcs_v2_preserve_identity() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.pcs_import(payload jsonb, mode text DEFAULT 'update')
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
  IF NOT public.pcs_v2_valid(payload) OR m->>'status' IS DISTINCT FROM 'draft' OR coalesce(m->>'version','') NOT IN ('1','1.0') OR mode='new_version' THEN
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
  IF EXISTS(SELECT 1 FROM public.learning_objectives l WHERE l.pcs_key=v_key AND l.pcs_version IS DISTINCT FROM '2.0') THEN
    RAISE EXCEPTION 'PCS ID conflicts with an existing unit';
  END IF;
  SELECT * INTO existing FROM public.learning_objectives l WHERE l.pcs_key=v_key AND l.pcs_version='2.0' AND l.version=1 FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.learning_objectives l WHERE l.pcs_key=v_key AND l.pcs_version='2.0' AND l.version>1) THEN
    RAISE EXCEPTION 'PCS ID already has revisions; use editorial revision workflow';
  END IF;
  IF FOUND THEN
    IF existing.pcs_version IS DISTINCT FROM '2.0' OR existing.objective_type IS DISTINCT FROM 'knowledge' OR existing.topic_id<>v_topic OR existing.status<>'draft' OR existing.version<>1 THEN
      RAISE EXCEPTION 'PCS ID conflicts with an existing unit or non-draft version';
    END IF;
    -- Preserve the original v1 spelling for existing review fingerprints and IDs.
    payload := jsonb_set(payload,'{metadata,version}',existing.source_json#>'{metadata,version}');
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

-- Physical row UUID remains the revision identifier; a null root means
-- this row is the root. Existing source/task dedup indexes remain intact
-- until their corresponding writers are migrated in DAT-03.3.
ALTER TABLE public.materials
  ADD COLUMN revision_root_id uuid REFERENCES public.materials(id) ON DELETE RESTRICT,
  ADD COLUMN revision_parent_id uuid REFERENCES public.materials(id) ON DELETE RESTRICT,
  ADD COLUMN revision_label text NOT NULL DEFAULT '1.0',
  ADD COLUMN revision_info jsonb NOT NULL DEFAULT '{"origin":"baseline","rights_status":"unverified"}'::jsonb,
  ADD CONSTRAINT materials_revision_shape CHECK (
    revision_label ~ '^[1-9][0-9]{0,8}[.](0|[1-9][0-9]{0,8})$'
    AND ((revision_root_id IS NULL AND revision_parent_id IS NULL AND revision_label='1.0')
      OR (revision_root_id IS NOT NULL AND revision_parent_id IS NOT NULL AND revision_root_id<>id AND revision_parent_id<>id
       AND revision_label<>'1.0' AND public.valid_revision_info(revision_info)))
  );
CREATE UNIQUE INDEX materials_revision_identity_uniq ON public.materials((coalesce(revision_root_id,id)),revision_label);
CREATE UNIQUE INDEX materials_revision_successor_uniq ON public.materials(revision_parent_id) WHERE revision_parent_id IS NOT NULL;
-- The legacy writer is unchanged for initial rows; successor creation is
-- gated until DAT-03.3 migrates resource/task writers and their lifecycle.
CREATE FUNCTION public.materials_revision_identity_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $guard$
BEGIN
  IF TG_OP='INSERT' AND NEW.revision_parent_id IS NOT NULL THEN
    RAISE EXCEPTION 'Use the version-aware editorial writer (DAT-03.3)';
  END IF;
  IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.revision_root_id IS DISTINCT FROM OLD.revision_root_id
    OR NEW.revision_parent_id IS DISTINCT FROM OLD.revision_parent_id OR NEW.revision_label IS DISTINCT FROM OLD.revision_label
    OR NEW.revision_info IS DISTINCT FROM OLD.revision_info) THEN
    RAISE EXCEPTION 'Revision identity and provenance cannot be rewritten';
  END IF;
  RETURN NEW;
END;
$guard$;
REVOKE ALL ON FUNCTION public.materials_revision_identity_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER materials_revision_identity_guard BEFORE INSERT OR UPDATE ON public.materials
FOR EACH ROW EXECUTE FUNCTION public.materials_revision_identity_guard();

-- Physical row UUID remains the revision identifier; a null root means
-- this row is the root. Existing source/task dedup indexes remain intact
-- until their corresponding writers are migrated in DAT-03.3.
ALTER TABLE public.tasks
  ADD COLUMN revision_root_id uuid REFERENCES public.tasks(id) ON DELETE RESTRICT,
  ADD COLUMN revision_parent_id uuid REFERENCES public.tasks(id) ON DELETE RESTRICT,
  ADD COLUMN revision_label text NOT NULL DEFAULT '1.0',
  ADD COLUMN revision_info jsonb NOT NULL DEFAULT '{"origin":"baseline","rights_status":"unverified"}'::jsonb,
  ADD CONSTRAINT tasks_revision_shape CHECK (
    revision_label ~ '^[1-9][0-9]{0,8}[.](0|[1-9][0-9]{0,8})$'
    AND ((revision_root_id IS NULL AND revision_parent_id IS NULL AND revision_label='1.0')
      OR (revision_root_id IS NOT NULL AND revision_parent_id IS NOT NULL AND revision_root_id<>id AND revision_parent_id<>id
       AND revision_label<>'1.0' AND public.valid_revision_info(revision_info)))
  );
CREATE UNIQUE INDEX tasks_revision_identity_uniq ON public.tasks((coalesce(revision_root_id,id)),revision_label);
CREATE UNIQUE INDEX tasks_revision_successor_uniq ON public.tasks(revision_parent_id) WHERE revision_parent_id IS NOT NULL;
-- The legacy writer is unchanged for initial rows; successor creation is
-- gated until DAT-03.3 migrates resource/task writers and their lifecycle.
CREATE FUNCTION public.tasks_revision_identity_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $guard$
BEGIN
  IF TG_OP='INSERT' AND NEW.revision_parent_id IS NOT NULL THEN
    RAISE EXCEPTION 'Use the version-aware editorial writer (DAT-03.3)';
  END IF;
  IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.revision_root_id IS DISTINCT FROM OLD.revision_root_id
    OR NEW.revision_parent_id IS DISTINCT FROM OLD.revision_parent_id OR NEW.revision_label IS DISTINCT FROM OLD.revision_label
    OR NEW.revision_info IS DISTINCT FROM OLD.revision_info) THEN
    RAISE EXCEPTION 'Revision identity and provenance cannot be rewritten';
  END IF;
  RETURN NEW;
END;
$guard$;
REVOKE ALL ON FUNCTION public.tasks_revision_identity_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tasks_revision_identity_guard BEFORE INSERT OR UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.tasks_revision_identity_guard();

-- An editorial draft creation operation, not a publisher or a second file
-- importer. No successor can be published while its predecessor is active
-- until the atomic switch is implemented in DAT-03.3.
CREATE FUNCTION public.pcs_create_revision(p_previous uuid,p_expected jsonb,p_payload jsonb,p_bump text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $newrevision$
DECLARE prev public.learning_objectives%ROWTYPE; successor public.learning_objectives%ROWTYPE;
  m jsonb := p_payload->'metadata'; k jsonb := p_payload->'knowledge'; label text;
  parts text[]; ref_id text; new_id uuid; change_info jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Only admins can create PCS revisions'; END IF;
  IF p_bump IS NULL OR p_bump NOT IN ('major','minor') OR coalesce(btrim(p_reason),'')='' OR length(p_reason)>4000
    OR NOT public.pcs_v2_valid(p_payload) OR m->>'status' IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Complete draft, revision bump and change reason required';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pathy-pcs-v2-editorial',0));
  SELECT * INTO prev FROM public.learning_objectives WHERE id=p_previous FOR UPDATE;
  IF NOT FOUND OR prev.pcs_version IS DISTINCT FROM '2.0' OR prev.status<>'published' OR prev.source_json IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'Published predecessor changed or is not available';
  END IF;
  label:=public.next_content_revision(prev.revision_label,p_bump);
  IF label IS NULL OR m->>'id' IS DISTINCT FROM prev.pcs_key OR m->>'version' IS DISTINCT FROM label
    OR (m - ARRAY['version','status','created_at','updated_at']) IS DISTINCT FROM ((prev.source_json->'metadata') - ARRAY['version','status','created_at','updated_at']) THEN
    RAISE EXCEPTION 'Stable identity, curriculum and next semantic version must match';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.topics t JOIN public.curriculum_topic_meta c ON c.topic_id=t.id
    JOIN public.subject_programs sp ON sp.subject_id=t.subject_id WHERE t.id=prev.topic_id AND c.review_status='approved'
    AND t.subject_id=(m->>'subject')::uuid AND sp.id=(m->>'program')::uuid) THEN RAISE EXCEPTION 'Curriculum no longer approved'; END IF;
  FOR ref_id IN SELECT jsonb_array_elements_text((p_payload#>'{relations,prerequisites}')||(p_payload#>'{relations,related}')||(p_payload#>'{relations,next}')) LOOP
    IF EXISTS(SELECT 1 FROM public.topics t LEFT JOIN public.curriculum_topic_meta c ON c.topic_id=t.id WHERE t.id::text=lower(ref_id) OR t.pcs_key=ref_id OR c.catalog_key=ref_id)
      OR EXISTS(SELECT 1 FROM public.learning_objectives l WHERE l.pcs_key=ref_id AND l.objective_type<>'knowledge') THEN
      RAISE EXCEPTION 'PCS relations cannot target topics or skills';
    END IF;
  END LOOP;
  SELECT array_agg(section ORDER BY section) INTO parts FROM unnest(ARRAY['knowledge','examples','typical_mistakes','relations','references']) section
    WHERE p_payload->section IS DISTINCT FROM prev.source_json->section;
  IF coalesce(cardinality(parts),0)=0 THEN RAISE EXCEPTION 'No substantive change'; END IF;
  -- Major/minor classification is an explicit editorial decision; record it.
  SELECT * INTO successor FROM public.learning_objectives WHERE revision_parent_id=prev.id AND pcs_version='2.0' FOR UPDATE;
  IF FOUND THEN
    IF successor.status='draft' AND successor.source_json=p_payload AND successor.revision_info->>'change_reason'=btrim(p_reason)
      AND successor.revision_info->>'author'=auth.uid()::text THEN
      RETURN jsonb_build_object('id',successor.id,'status','skipped','version',successor.revision_label);
    END IF;
    RAISE EXCEPTION 'A successor already exists; use its editorial workflow';
  END IF;
  change_info:=jsonb_build_object('origin','new_revision','author',auth.uid(),'created_at',now(),
    'change_reason',btrim(p_reason),'changed_sections',to_jsonb(parts),'rights_status','pending','bump',p_bump);
  INSERT INTO public.learning_objectives(topic_id,title,objective_type,status,is_public,pcs_key,pcs_version,version,
    source_json,theory,algorithm,created_by,revision_parent_id,revision_info)
  VALUES(prev.topic_id,k->>'question','knowledge','draft',false,prev.pcs_key,'2.0',prev.version+1,
    p_payload,k->>'rule',k->>'self_check',auth.uid(),prev.id,change_info) RETURNING id INTO new_id;
  RETURN jsonb_build_object('id',new_id,'status','created','version',label);
END;
$newrevision$;
REVOKE ALL ON FUNCTION public.pcs_create_revision(uuid,jsonb,jsonb,text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.pcs_create_revision(uuid,jsonb,jsonb,text,text) TO authenticated;
