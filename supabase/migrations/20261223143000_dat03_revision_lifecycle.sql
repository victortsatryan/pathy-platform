-- DAT-03.3: extend the existing PCS editorial RPC; no second PCS publisher.
ALTER TABLE public.learning_objectives DROP CONSTRAINT learning_objectives_status_check;
ALTER TABLE public.learning_objectives DROP CONSTRAINT learning_objectives_pcs_v2_intake_check;
ALTER TABLE public.learning_objectives ADD CONSTRAINT learning_objectives_status_check CHECK (
 CASE WHEN pcs_version='2.0' THEN status IN ('draft','review','approved','published','deprecated','archived')
 ELSE status IN ('draft','reviewed','published','archived') END
);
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
  IF m->>'version' !~ '^(1|[1-9][0-9]{0,8}[.](0|[1-9][0-9]{0,8}))$' OR m->>'status' NOT IN ('draft','review','approved','published','deprecated','archived') THEN RETURN false; END IF;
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
    coalesce(objective_type='knowledge' AND pcs_version='2.0' AND status IN ('draft','review','approved','published','deprecated','archived')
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
    OR NEW.id IS DISTINCT FROM OLD.id OR NEW.pcs_key IS DISTINCT FROM OLD.pcs_key OR NEW.topic_id IS DISTINCT FROM OLD.topic_id OR NEW.version IS DISTINCT FROM OLD.version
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
      OR (OLD.status='approved' AND NEW.status='published') OR (OLD.status='published' AND NEW.status='deprecated') OR (OLD.status='deprecated' AND NEW.status='archived')) THEN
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
CREATE OR REPLACE FUNCTION public.pcs_editorial_transition(p_id uuid, p_expected jsonb, p_next text, p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $editorial$
DECLARE
  v public.learning_objectives%ROWTYPE;
  ref_id text;
  prior public.learning_objectives%ROWTYPE;
  retired_payload jsonb;
  next_payload jsonb;
  event jsonb;
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Only admins can review PCS'; END IF;
  -- Serialize graph publication/deprecation, including checks of reverse links.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pathy-pcs-v2-editorial',0));
  SELECT * INTO v FROM public.learning_objectives WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR v.pcs_version IS DISTINCT FROM '2.0' OR v.objective_type IS DISTINCT FROM 'knowledge' THEN
    RAISE EXCEPTION 'PCS v2 knowledge not found';
  END IF;
  -- Retrying a committed action must not append another editorial event.
  IF v.status=p_next AND v.pcs_editorial->-1->>'to'=p_next
    AND v.pcs_editorial->-1->>'actor'=auth.uid()::text
    AND (p_expected #- '{metadata,status}')=(v.source_json #- '{metadata,status}')
    AND v.pcs_editorial->-1->>'from'=p_expected#>>'{metadata,status}'
    AND v.pcs_editorial->-1->>'note' IS NOT DISTINCT FROM p_note THEN
    RETURN jsonb_build_object('id',p_id,'status',p_next);
  END IF;
  IF p_expected IS DISTINCT FROM v.source_json THEN RAISE EXCEPTION 'PCS changed; reload before review'; END IF;
  IF NOT ((v.status='draft' AND p_next='review') OR (v.status='review' AND p_next IN ('draft','approved'))
    OR (v.status='approved' AND p_next='published') OR (v.status='published' AND p_next='deprecated') OR (v.status='deprecated' AND p_next='archived')) THEN
    RAISE EXCEPTION 'Invalid PCS editorial transition';
  END IF;
  IF NOT public.pcs_v2_valid(v.source_json) OR (p_next NOT IN ('deprecated','archived') AND NOT EXISTS (
    SELECT 1 FROM public.topics t JOIN public.curriculum_topic_meta c ON c.topic_id=t.id
    JOIN public.subject_programs p ON p.subject_id=t.subject_id
    WHERE t.id=v.topic_id AND c.review_status='approved'
    AND t.subject_id=(v.source_json#>>'{metadata,subject}')::uuid
    AND p.id=(v.source_json#>>'{metadata,program}')::uuid
    AND (v.source_json#>>'{metadata,subtopic}' IS NULL OR t.parent_topic_id=(v.source_json#>>'{metadata,topic}')::uuid)
  )) THEN RAISE EXCEPTION 'PCS curriculum or content is invalid'; END IF;
  IF p_next='approved' AND coalesce(btrim(p_note),'')='' THEN RAISE EXCEPTION 'Explicit rights and editorial confirmation required'; END IF;
  IF p_next='published' THEN
    IF v.pcs_editorial->-1->>'to' IS DISTINCT FROM 'approved'
      OR coalesce(btrim(v.pcs_editorial->-1->>'rights_basis'),'')=''
      OR v.pcs_editorial->-1->>'content_fingerprint' IS DISTINCT FROM md5((v.source_json #- '{metadata,status}')::text)
    THEN RAISE EXCEPTION 'Current content requires editorial approval'; END IF;
    FOR ref_id IN SELECT jsonb_array_elements_text((v.source_json#>'{relations,prerequisites}') || (v.source_json#>'{relations,related}') || (v.source_json#>'{relations,next}')) LOOP
      IF NOT EXISTS (SELECT 1 FROM public.learning_objectives r WHERE r.pcs_key=ref_id
        AND r.pcs_version='2.0' AND r.objective_type='knowledge' AND r.status='published' AND r.is_public) THEN
        RAISE EXCEPTION 'Unresolved published PCS relation: %',ref_id;
      END IF;
    END LOOP;
    IF v.revision_parent_id IS NOT NULL THEN
      SELECT * INTO prior FROM public.learning_objectives WHERE id=v.revision_parent_id FOR UPDATE;
      IF NOT FOUND OR prior.pcs_key IS DISTINCT FROM v.pcs_key OR prior.status<>'published' OR NOT prior.is_public THEN
        RAISE EXCEPTION 'Active predecessor changed; reload before publication';
      END IF;
      retired_payload:=jsonb_set(prior.source_json,'{metadata,status}',to_jsonb('deprecated'::text));
      UPDATE public.learning_objectives SET status='deprecated',is_public=false,source_json=retired_payload,
        pcs_editorial=pcs_editorial||jsonb_build_array(jsonb_build_object('from','published','to','deprecated',
          'actor',auth.uid(),'at',now(),'content_fingerprint',md5((retired_payload #- '{metadata,status}')::text),
          'note','Superseded by '||v.revision_label,'successor_id',v.id)),updated_at=now() WHERE id=prior.id;
    END IF;
  END IF;
  IF p_next='deprecated' AND coalesce(btrim(p_note),'')='' THEN RAISE EXCEPTION 'Withdrawal reason required'; END IF;
  IF p_next='deprecated' AND EXISTS (
    SELECT 1 FROM public.learning_objectives r WHERE r.pcs_version='2.0' AND r.status='published'
    AND ((r.source_json#>'{relations,prerequisites}') ? v.pcs_key OR (r.source_json#>'{relations,related}') ? v.pcs_key OR (r.source_json#>'{relations,next}') ? v.pcs_key)
  ) THEN RAISE EXCEPTION 'Published PCS still references this knowledge'; END IF;
  IF p_next='deprecated' AND EXISTS (SELECT 1 FROM public.learning_objectives r WHERE r.revision_parent_id=v.id AND r.status IN ('draft','review','approved')) THEN RAISE EXCEPTION 'Finish successor review before withdrawal'; END IF;
  next_payload := jsonb_set(v.source_json,'{metadata,status}',to_jsonb(p_next));
  event := jsonb_build_object('from',v.status,'to',p_next,'actor',auth.uid(),'at',now(),
    'content_fingerprint',md5((next_payload #- '{metadata,status}')::text),'note',p_note,
    'rights_basis',CASE WHEN p_next='approved' THEN btrim(p_note) ELSE NULL END);
  UPDATE public.learning_objectives SET status=p_next,is_public=(p_next='published'),
    source_json=next_payload,pcs_editorial=pcs_editorial || jsonb_build_array(event),updated_at=now()
  WHERE id=p_id;
  RETURN jsonb_build_object('id',p_id,'status',p_next);
END;
$editorial$;
REVOKE ALL ON FUNCTION public.pcs_editorial_transition(uuid,jsonb,text,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.pcs_editorial_transition(uuid,jsonb,text,text) TO authenticated;
