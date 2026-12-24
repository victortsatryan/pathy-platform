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

-- Content revisions share one administrative state machine. Old published
-- baseline content is protected; initial legacy intake remains compatible
-- until LIB-01. No existing row content or publication state is rewritten.
CREATE FUNCTION public.content_revision_fingerprint(p jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $fp$
 SELECT md5((p-ARRAY['status','is_public','is_published','revision_state','revision_events','updated_at'])::text)
$fp$;

ALTER TABLE public.materials ADD COLUMN revision_state text,
 ADD COLUMN revision_events jsonb NOT NULL DEFAULT '[]'::jsonb,
 ADD CONSTRAINT materials_revision_lifecycle_check CHECK (jsonb_typeof(revision_events)='array' AND (
   (revision_state IS NULL AND revision_parent_id IS NULL AND revision_events='[]'::jsonb)
   OR (revision_state IN ('draft','review','approved','published','deprecated','archived') AND ((revision_state='published' AND status='published' AND is_public)
      OR (revision_state IN ('draft','review','approved','deprecated','archived') AND NOT is_public AND status=CASE WHEN revision_state IN ('deprecated','archived') THEN 'archived' WHEN revision_state IN ('review','approved') THEN 'reviewed' ELSE 'draft' END)))));
CREATE UNIQUE INDEX materials_one_published_revision ON public.materials((coalesce(revision_root_id,id))) WHERE status='published' AND is_public;
CREATE OR REPLACE FUNCTION public.materials_revision_identity_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $guard$
DECLARE writer name; protected boolean; old_state text; next_state text; event jsonb;
BEGIN
 SELECT pg_catalog.pg_get_userbyid(proowner) INTO writer FROM pg_catalog.pg_proc
 WHERE oid='public.content_revision_transition(text,uuid,text,text,text,text)'::regprocedure;
 IF TG_OP='DELETE' THEN
   IF OLD.status IN ('published','archived') OR OLD.revision_state IS NOT NULL OR OLD.revision_parent_id IS NOT NULL THEN
     RAISE EXCEPTION 'Published or managed revision cannot be deleted';
   END IF;
   RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN
   IF NEW.revision_state IS NOT NULL OR NEW.revision_parent_id IS NOT NULL OR NEW.revision_events<>'[]'::jsonb THEN
     IF current_user IS DISTINCT FROM writer OR NEW.revision_state IS DISTINCT FROM 'draft' OR NEW.revision_events<>'[]'::jsonb THEN
       RAISE EXCEPTION 'Use the content revision writer';
     END IF;
   END IF;
   RETURN NEW;
 END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.revision_root_id IS DISTINCT FROM OLD.revision_root_id
 OR NEW.revision_parent_id IS DISTINCT FROM OLD.revision_parent_id OR NEW.revision_label IS DISTINCT FROM OLD.revision_label
 OR NEW.revision_info IS DISTINCT FROM OLD.revision_info THEN RAISE EXCEPTION 'Revision identity and provenance cannot be rewritten'; END IF;
 protected:=(OLD.status IN ('published','archived') OR OLD.revision_state IS NOT NULL OR OLD.revision_parent_id IS NOT NULL);
 IF protected OR NEW.revision_state IS NOT NULL OR NEW.revision_events IS DISTINCT FROM OLD.revision_events THEN
   IF current_user IS DISTINCT FROM writer THEN
     IF (to_jsonb(NEW)-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'updated_at') THEN RAISE EXCEPTION 'Use the content revision writer'; END IF;

   -- LIB-02's pre-existing, source-bound topic assignment is a technical
   -- catalog action on an unused legacy root. Keep it working until the
   -- curriculum binding writer is version-aware; no source/content edits.
   ELSIF OLD.revision_state IS NULL AND OLD.revision_parent_id IS NULL AND NEW.revision_state IS NULL
     AND OLD.status='published' AND OLD.is_public AND NEW.status=OLD.status AND NEW.is_public=OLD.is_public
     AND NEW.revision_events=OLD.revision_events AND auth.uid() IS NOT NULL
     AND coalesce(public.has_role(auth.uid(),'admin'),false)
     AND (to_jsonb(NEW)-ARRAY['topic_id','extractor_metadata','updated_at'])=(to_jsonb(OLD)-ARRAY['topic_id','extractor_metadata','updated_at'])
     AND (coalesce(NEW.extractor_metadata,'{}'::jsonb)-ARRAY['topic_assignment','topic_assignment_history'])=(coalesce(OLD.extractor_metadata,'{}'::jsonb)-ARRAY['topic_assignment','topic_assignment_history'])
     AND NOT EXISTS(SELECT 1 FROM public.lesson_materials WHERE material_id=OLD.id)
     AND NOT EXISTS(SELECT 1 FROM public.materials WHERE revision_parent_id=OLD.id) THEN
     RETURN NEW;
   ELSIF ((OLD.status IN ('published','archived')) OR OLD.revision_state IN ('review','approved','published','deprecated','archived')) AND
     public.content_revision_fingerprint(to_jsonb(NEW)) IS DISTINCT FROM public.content_revision_fingerprint(to_jsonb(OLD)) THEN
     RAISE EXCEPTION 'Reviewed or published revision is immutable';
   END IF;
   IF current_user=writer AND (NEW.revision_state IS DISTINCT FROM OLD.revision_state OR NEW.revision_events IS DISTINCT FROM OLD.revision_events OR NEW.status IS DISTINCT FROM OLD.status OR NEW.is_public IS DISTINCT FROM OLD.is_public) THEN
     old_state:=coalesce(OLD.revision_state,CASE WHEN OLD.status='published' AND OLD.is_public THEN 'published' WHEN OLD.status='archived' THEN 'archived' ELSE 'draft' END);
     next_state:=coalesce(NEW.revision_state,CASE WHEN NEW.status='published' AND NEW.is_public THEN 'published' WHEN NEW.status='archived' THEN 'archived' ELSE 'draft' END);
     event:=NEW.revision_events->-1;
     IF NEW.revision_state IS NULL OR jsonb_array_length(NEW.revision_events)<>jsonb_array_length(OLD.revision_events)+1
       OR (NEW.revision_events-(jsonb_array_length(NEW.revision_events)-1)) IS DISTINCT FROM OLD.revision_events
       OR event->>'from' IS DISTINCT FROM old_state OR event->>'to' IS DISTINCT FROM next_state
       OR auth.uid() IS NULL OR event->>'actor' IS DISTINCT FROM auth.uid()::text
       OR event->>'fingerprint' IS DISTINCT FROM public.content_revision_fingerprint(to_jsonb(NEW))
     THEN RAISE EXCEPTION 'Editorial decision required for revision lifecycle'; END IF;
   END IF;
 END IF;
 RETURN NEW;
END;
$guard$;
DROP TRIGGER materials_revision_identity_guard ON public.materials;
CREATE TRIGGER materials_revision_identity_guard BEFORE INSERT OR UPDATE OR DELETE ON public.materials
FOR EACH ROW EXECUTE FUNCTION public.materials_revision_identity_guard();

ALTER TABLE public.tasks ADD COLUMN revision_state text,
 ADD COLUMN revision_events jsonb NOT NULL DEFAULT '[]'::jsonb,
 ADD CONSTRAINT tasks_revision_lifecycle_check CHECK (jsonb_typeof(revision_events)='array' AND (
   (revision_state IS NULL AND revision_parent_id IS NULL AND revision_events='[]'::jsonb)
   OR (revision_state IN ('draft','review','approved','published','deprecated','archived') AND (is_published=(revision_state='published')))));
CREATE UNIQUE INDEX tasks_one_published_revision ON public.tasks((coalesce(revision_root_id,id))) WHERE is_published;
CREATE OR REPLACE FUNCTION public.tasks_revision_identity_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $guard$
DECLARE writer name; protected boolean; old_state text; next_state text; event jsonb;
BEGIN
 SELECT pg_catalog.pg_get_userbyid(proowner) INTO writer FROM pg_catalog.pg_proc
 WHERE oid='public.content_revision_transition(text,uuid,text,text,text,text)'::regprocedure;
 IF TG_OP='DELETE' THEN
   IF OLD.is_published OR OLD.revision_state IS NOT NULL OR OLD.revision_parent_id IS NOT NULL THEN
     RAISE EXCEPTION 'Published or managed revision cannot be deleted';
   END IF;
   RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN
   IF NEW.revision_state IS NOT NULL OR NEW.revision_parent_id IS NOT NULL OR NEW.revision_events<>'[]'::jsonb THEN
     IF current_user IS DISTINCT FROM writer OR NEW.revision_state IS DISTINCT FROM 'draft' OR NEW.revision_events<>'[]'::jsonb THEN
       RAISE EXCEPTION 'Use the content revision writer';
     END IF;
   END IF;
   RETURN NEW;
 END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.revision_root_id IS DISTINCT FROM OLD.revision_root_id
 OR NEW.revision_parent_id IS DISTINCT FROM OLD.revision_parent_id OR NEW.revision_label IS DISTINCT FROM OLD.revision_label
 OR NEW.revision_info IS DISTINCT FROM OLD.revision_info THEN RAISE EXCEPTION 'Revision identity and provenance cannot be rewritten'; END IF;
 protected:=(OLD.is_published OR OLD.revision_state IS NOT NULL OR OLD.revision_parent_id IS NOT NULL);
 IF protected OR NEW.revision_state IS NOT NULL OR NEW.revision_events IS DISTINCT FROM OLD.revision_events THEN
   IF current_user IS DISTINCT FROM writer THEN
     IF (to_jsonb(NEW)-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'updated_at') THEN RAISE EXCEPTION 'Use the content revision writer'; END IF;

   ELSIF ((OLD.is_published) OR OLD.revision_state IN ('review','approved','published','deprecated','archived')) AND
     public.content_revision_fingerprint(to_jsonb(NEW)) IS DISTINCT FROM public.content_revision_fingerprint(to_jsonb(OLD)) THEN
     RAISE EXCEPTION 'Reviewed or published revision is immutable';
   END IF;
   IF current_user=writer AND (NEW.revision_state IS DISTINCT FROM OLD.revision_state OR NEW.revision_events IS DISTINCT FROM OLD.revision_events OR NEW.is_published IS DISTINCT FROM OLD.is_published) THEN
     old_state:=coalesce(OLD.revision_state,CASE WHEN OLD.is_published THEN 'published' ELSE 'draft' END);
     next_state:=coalesce(NEW.revision_state,CASE WHEN NEW.is_published THEN 'published' ELSE 'draft' END);
     event:=NEW.revision_events->-1;
     IF NEW.revision_state IS NULL OR jsonb_array_length(NEW.revision_events)<>jsonb_array_length(OLD.revision_events)+1
       OR (NEW.revision_events-(jsonb_array_length(NEW.revision_events)-1)) IS DISTINCT FROM OLD.revision_events
       OR event->>'from' IS DISTINCT FROM old_state OR event->>'to' IS DISTINCT FROM next_state
       OR auth.uid() IS NULL OR event->>'actor' IS DISTINCT FROM auth.uid()::text
       OR event->>'fingerprint' IS DISTINCT FROM public.content_revision_fingerprint(to_jsonb(NEW))
     THEN RAISE EXCEPTION 'Editorial decision required for revision lifecycle'; END IF;
   END IF;
 END IF;
 RETURN NEW;
END;
$guard$;
DROP TRIGGER tasks_revision_identity_guard ON public.tasks;
CREATE TRIGGER tasks_revision_identity_guard BEFORE INSERT OR UPDATE OR DELETE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.tasks_revision_identity_guard();
-- Keep the source-unit identity and dedup keys on root rows. Successors
-- retain actual source provenance; adapters select the root then active row.
DROP INDEX IF EXISTS public.materials_extractor_unit_unique;
DROP INDEX IF EXISTS public.uniq_extractor_unit_key;
DROP INDEX IF EXISTS public.uniq_materials_dedup;
CREATE UNIQUE INDEX materials_extractor_unit_unique ON public.materials ((extractor_metadata->>'unit_id')) WHERE extractor_metadata->>'unit_id' IS NOT NULL AND revision_root_id IS NULL;
CREATE UNIQUE INDEX uniq_extractor_unit_key ON public.materials ((extractor_metadata->>'unit_key')) WHERE extractor_metadata IS NOT NULL AND extractor_metadata ? 'unit_key' AND revision_root_id IS NULL;
CREATE UNIQUE INDEX uniq_materials_dedup ON public.materials (subject_id,COALESCE(topic_id,'00000000-0000-0000-0000-000000000000'::uuid),lower(title),COALESCE(source_url,'')) WHERE extractor_metadata IS NULL AND revision_root_id IS NULL;

CREATE FUNCTION public.content_revision_transition(p_kind text,p_id uuid,p_expected_state text,p_fingerprint text,p_next text,p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $transition$
DECLARE root_id uuid; parent_id uuid; state text; prior_state text; payload jsonb; prior_payload jsonb;
 events jsonb; event jsonb; fp text; prior_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Only admins can review content revisions'; END IF;
 IF p_kind NOT IN ('material','task') OR p_kind IS NULL OR p_next IS NULL OR p_expected_state IS NULL OR p_fingerprint IS NULL THEN RAISE EXCEPTION 'Invalid revision request'; END IF;
 IF p_kind='material' THEN SELECT coalesce(revision_root_id,id) INTO root_id FROM public.materials WHERE id=p_id;
 ELSE SELECT coalesce(revision_root_id,id) INTO root_id FROM public.tasks WHERE id=p_id; END IF;
 IF root_id IS NULL THEN RAISE EXCEPTION 'Revision not found'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pathy-content-revision:'||p_kind||':'||root_id,0));
 IF p_kind='material' THEN
  SELECT to_jsonb(m),coalesce(revision_state,CASE WHEN status='published' AND is_public THEN 'published' WHEN status='archived' THEN 'archived' ELSE 'draft' END),revision_parent_id,revision_events
   INTO payload,state,parent_id,events FROM public.materials m WHERE id=p_id FOR UPDATE;
 ELSE
  SELECT to_jsonb(t),coalesce(revision_state,CASE WHEN is_published THEN 'published' ELSE 'draft' END),revision_parent_id,revision_events
   INTO payload,state,parent_id,events FROM public.tasks t WHERE id=p_id FOR UPDATE;
 END IF;
 IF payload IS NULL THEN RAISE EXCEPTION 'Revision not found'; END IF;
 fp:=public.content_revision_fingerprint(payload);
 IF fp IS DISTINCT FROM p_fingerprint THEN RAISE EXCEPTION 'Content changed; reload before review'; END IF;
 IF state=p_next AND events->-1->>'from'=p_expected_state AND events->-1->>'to'=p_next
 AND events->-1->>'actor'=auth.uid()::text AND events->-1->>'note' IS NOT DISTINCT FROM p_note THEN
  RETURN jsonb_build_object('id',p_id,'state',state,'fingerprint',fp);
 END IF;
 IF state IS DISTINCT FROM p_expected_state OR NOT ((state='draft' AND p_next='review') OR (state='review' AND p_next IN ('draft','approved')) OR (state='approved' AND p_next='published') OR (state='published' AND p_next='deprecated') OR (state='deprecated' AND p_next='archived')) THEN
  RAISE EXCEPTION 'Invalid editorial transition';
 END IF;
 IF p_next IN ('approved','deprecated') AND coalesce(btrim(p_note),'')='' THEN RAISE EXCEPTION 'Explicit rights or withdrawal reason required'; END IF;
 IF p_next='published' THEN
  IF events->-1->>'to' IS DISTINCT FROM 'approved' OR events->-1->>'fingerprint' IS DISTINCT FROM fp OR coalesce(btrim(events->-1->>'note'),'')='' THEN RAISE EXCEPTION 'Current content requires approval'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.topics t JOIN public.curriculum_topic_meta c ON c.topic_id=t.id WHERE t.subject_id=(payload->>'subject_id')::uuid AND c.review_status='approved'
    AND (t.id=(payload->>'topic_id')::uuid OR (p_kind='material' AND EXISTS(SELECT 1 FROM public.material_topic_links l WHERE l.material_id IN (p_id,parent_id) AND l.topic_id=t.id AND l.link_source='explicit_admin')))) THEN RAISE EXCEPTION 'Approved curriculum topic required'; END IF;
  IF payload->>'program_id' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.subject_programs p WHERE p.id=(payload->>'program_id')::uuid AND p.subject_id=(payload->>'subject_id')::uuid) THEN RAISE EXCEPTION 'Program mismatch'; END IF;
  IF p_kind='task' AND (coalesce(btrim(payload->>'prompt'),'')='' OR coalesce(btrim(payload->>'answer_type'),'')='' OR payload->'correct_answer' IS NULL OR payload->'correct_answer'='null'::jsonb OR payload->'correct_answer'='""'::jsonb OR payload->'correct_answer'='[]'::jsonb OR payload->'correct_answer'='{}'::jsonb) THEN RAISE EXCEPTION 'Validated task and answer key required'; END IF;
  IF p_kind='material' AND coalesce(btrim(payload->>'content_text'),'')='' AND coalesce(btrim(payload->>'file_url'),'')='' AND coalesce(btrim(payload->>'video_url'),'')='' AND coalesce(btrim(payload->>'source_url'),'')='' THEN RAISE EXCEPTION 'Resource content required'; END IF;
  IF parent_id IS NOT NULL THEN
   IF p_kind='material' THEN
    SELECT to_jsonb(m),coalesce(revision_state,CASE WHEN status='published' AND is_public THEN 'published' ELSE 'draft' END) INTO prior_payload,prior_state FROM public.materials m WHERE id=parent_id AND coalesce(revision_root_id,id)=root_id FOR UPDATE;
   ELSE
    SELECT to_jsonb(t),coalesce(revision_state,CASE WHEN is_published THEN 'published' ELSE 'draft' END) INTO prior_payload,prior_state FROM public.tasks t WHERE id=parent_id AND coalesce(revision_root_id,id)=root_id FOR UPDATE;
   END IF;
   IF prior_state IS DISTINCT FROM 'published' THEN RAISE EXCEPTION 'Active predecessor changed'; END IF;
   event:=jsonb_build_object('from','published','to','deprecated','actor',auth.uid(),'at',now(),'note','Superseded','successor_id',p_id,'fingerprint',public.content_revision_fingerprint(prior_payload));
   IF p_kind='material' THEN
    UPDATE public.materials SET status='archived',is_public=false,revision_state='deprecated',revision_events=revision_events||jsonb_build_array(event),updated_at=now() WHERE id=parent_id;
    -- Preserve explicit curriculum associations of the exact predecessor.
    INSERT INTO public.material_topic_links(material_id,topic_id,link_type,link_source,linked_by,linked_at)
      SELECT p_id,topic_id,link_type,link_source,linked_by,linked_at FROM public.material_topic_links WHERE material_id=parent_id ON CONFLICT DO NOTHING;
   ELSE
    UPDATE public.tasks SET is_published=false,revision_state='deprecated',revision_events=revision_events||jsonb_build_array(event),updated_at=now() WHERE id=parent_id;
   END IF;
  END IF;
 END IF;
 IF p_next='deprecated' THEN
  IF p_kind='material' THEN SELECT id INTO prior_id FROM public.materials WHERE revision_parent_id=p_id AND revision_state IN ('draft','review','approved');
  ELSE SELECT id INTO prior_id FROM public.tasks WHERE revision_parent_id=p_id AND revision_state IN ('draft','review','approved'); END IF;
  IF prior_id IS NOT NULL THEN RAISE EXCEPTION 'Finish successor review before withdrawal'; END IF;
 END IF;
 event:=jsonb_build_object('from',state,'to',p_next,'actor',auth.uid(),'at',now(),'note',p_note,'fingerprint',fp);
 IF p_kind='material' THEN
  UPDATE public.materials SET status=CASE WHEN p_next='published' THEN 'published' WHEN p_next IN ('deprecated','archived') THEN 'archived' WHEN p_next IN ('review','approved') THEN 'reviewed' ELSE 'draft' END,
   is_public=(p_next='published'),revision_state=p_next,revision_events=revision_events||jsonb_build_array(event),updated_at=now() WHERE id=p_id;
 ELSE UPDATE public.tasks SET is_published=(p_next='published'),revision_state=p_next,revision_events=revision_events||jsonb_build_array(event),updated_at=now() WHERE id=p_id; END IF;
 RETURN jsonb_build_object('id',p_id,'state',p_next,'fingerprint',fp);
END;
$transition$;
REVOKE ALL ON FUNCTION public.content_revision_transition(text,uuid,text,text,text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.content_revision_transition(text,uuid,text,text,text,text) TO authenticated;

-- A single entry point for revisions of existing source/material/task roots.
-- Changed published content becomes a private successor; unchanged content
-- returns the active ID. Initial import remains with its existing adapter.
CREATE FUNCTION public.content_stage_revision(p_kind text,p_identity text,p_patch jsonb,p_reason text,p_bump text DEFAULT 'minor',p_expected_text text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $stage$
DECLARE root_id uuid; active_id uuid; successor_id uuid; new_id uuid:=gen_random_uuid();
 state text; current_payload jsonb; candidate jsonb; successor jsonb; label text; changes text[];
 allowed text[]; info jsonb; f text; v_mat public.materials%ROWTYPE; v_task public.tasks%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Only admins can stage content revisions'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('material','task') OR jsonb_typeof(p_patch) IS DISTINCT FROM 'object' OR p_bump IS NULL OR p_bump NOT IN ('major','minor') OR coalesce(btrim(p_reason),'')='' OR length(p_reason)>4000 THEN RAISE EXCEPTION 'Invalid revision request'; END IF;
 IF p_kind='material' THEN
  SELECT coalesce(revision_root_id,id) INTO root_id FROM public.materials WHERE id=p_identity::uuid;
  allowed:=ARRAY['description','content_text','title','material_type','source_name','source_url','video_url','image_url','difficulty','estimated_time_minutes','grade','license_type','license_note','file_url','language','extractor_metadata'];
 ELSE
  SELECT id INTO root_id FROM public.tasks WHERE task_key=p_identity AND revision_root_id IS NULL;
  allowed:=ARRAY['prompt','answer_type','options','correct_answer','explanation','difficulty','exam_section','tags','source_url','task_type','title','source_name','estimated_time_minutes','exam_task_number'];
 END IF;
 IF (p_patch-allowed-ARRAY['subject_id','program_id','topic_id','learning_objective_id'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Patch may change only content fields'; END IF;
 IF root_id IS NULL THEN RETURN jsonb_build_object('status','missing'); END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pathy-content-revision:'||p_kind||':'||root_id,0));
 IF p_kind='material' THEN
  SELECT to_jsonb(m),id,coalesce(revision_state,CASE WHEN status='published' AND is_public THEN 'published' WHEN status='archived' THEN 'archived' ELSE 'draft' END)
   INTO current_payload,active_id,state FROM public.materials m WHERE coalesce(revision_root_id,id)=root_id AND status='published' AND is_public FOR UPDATE;
  IF NOT FOUND THEN SELECT to_jsonb(m),id,coalesce(revision_state,CASE WHEN status='archived' THEN 'archived' ELSE 'draft' END) INTO current_payload,active_id,state FROM public.materials m WHERE id=root_id FOR UPDATE; END IF;
 ELSE
  SELECT to_jsonb(t),id,coalesce(revision_state,CASE WHEN is_published THEN 'published' ELSE 'draft' END)
   INTO current_payload,active_id,state FROM public.tasks t WHERE coalesce(revision_root_id,id)=root_id AND is_published FOR UPDATE;
  IF NOT FOUND THEN SELECT to_jsonb(t),id,coalesce(revision_state,'draft') INTO current_payload,active_id,state FROM public.tasks t WHERE id=root_id FOR UPDATE; END IF;
 END IF;
 IF current_payload IS NULL OR state NOT IN ('draft','published') THEN RAISE EXCEPTION 'No editable or active revision'; END IF;
 IF p_expected_text IS NOT NULL AND current_payload->>'content_text' IS DISTINCT FROM p_expected_text THEN RAISE EXCEPTION 'Source material changed; reload before staging'; END IF;
 FOREACH f IN ARRAY ARRAY['subject_id','program_id','topic_id','learning_objective_id'] LOOP
  IF p_patch ? f AND p_patch->f IS DISTINCT FROM current_payload->f THEN RAISE EXCEPTION 'Curriculum binding changes require the existing catalog editor'; END IF;
 END LOOP;
 p_patch:=p_patch-ARRAY['subject_id','program_id','topic_id','learning_objective_id'];
 candidate:=current_payload||p_patch;
 -- Normalize SQL types before comparing; keys and identifiers stay intact.
 IF p_kind='material' THEN v_mat:=jsonb_populate_record(NULL::public.materials,candidate); candidate:=to_jsonb(v_mat);
 ELSE v_task:=jsonb_populate_record(NULL::public.tasks,candidate); candidate:=to_jsonb(v_task); END IF;
 SELECT array_agg(k ORDER BY k) INTO changes FROM unnest(allowed) k WHERE candidate->k IS DISTINCT FROM current_payload->k;
 IF coalesce(cardinality(changes),0)=0 THEN RETURN jsonb_build_object('id',active_id,'active_id',active_id,'status','skipped','state',state,'fingerprint',public.content_revision_fingerprint(current_payload)); END IF;
 IF state='draft' THEN
  IF p_kind='material' THEN UPDATE public.materials SET description=v_mat.description,content_text=v_mat.content_text,title=v_mat.title,material_type=v_mat.material_type,source_name=v_mat.source_name,source_url=v_mat.source_url,video_url=v_mat.video_url,image_url=v_mat.image_url,difficulty=v_mat.difficulty,estimated_time_minutes=v_mat.estimated_time_minutes,grade=v_mat.grade,license_type=v_mat.license_type,license_note=v_mat.license_note,file_url=v_mat.file_url,language=v_mat.language,extractor_metadata=v_mat.extractor_metadata,updated_at=now() WHERE id=active_id RETURNING * INTO v_mat; candidate:=to_jsonb(v_mat);
  ELSE UPDATE public.tasks SET prompt=v_task.prompt,answer_type=v_task.answer_type,options=v_task.options,correct_answer=v_task.correct_answer,explanation=v_task.explanation,difficulty=v_task.difficulty,exam_section=v_task.exam_section,tags=v_task.tags,source_url=v_task.source_url,task_type=v_task.task_type,title=v_task.title,source_name=v_task.source_name,estimated_time_minutes=v_task.estimated_time_minutes,exam_task_number=v_task.exam_task_number,updated_at=now() WHERE id=active_id RETURNING * INTO v_task; candidate:=to_jsonb(v_task); END IF;
  RETURN jsonb_build_object('id',active_id,'active_id',active_id,'status','updated','state','draft','fingerprint',public.content_revision_fingerprint(candidate));
 END IF;
 label:=public.next_content_revision(current_payload->>'revision_label',p_bump);
 IF p_kind='material' THEN SELECT id,to_jsonb(m) INTO successor_id,successor FROM public.materials m WHERE revision_parent_id=active_id FOR UPDATE;
 ELSE SELECT id,to_jsonb(t) INTO successor_id,successor FROM public.tasks t WHERE revision_parent_id=active_id FOR UPDATE; END IF;
 IF successor_id IS NOT NULL THEN
  IF successor->>'revision_label' IS DISTINCT FROM label OR successor#>>'{revision_info,change_reason}' IS DISTINCT FROM btrim(p_reason)
    OR EXISTS(SELECT 1 FROM unnest(allowed) k WHERE successor->k IS DISTINCT FROM candidate->k) THEN RAISE EXCEPTION 'Conflicting successor already exists'; END IF;
  RETURN jsonb_build_object('id',successor_id,'active_id',active_id,'status','staged','state',successor->>'revision_state','fingerprint',public.content_revision_fingerprint(successor));
 END IF;
 info:=jsonb_build_object('origin','new_revision','author',auth.uid(),'created_at',now(),'change_reason',btrim(p_reason),'changed_sections',to_jsonb(changes),'rights_status','pending','bump',p_bump);
 candidate:=candidate||jsonb_build_object('id',new_id,'revision_root_id',root_id,'revision_parent_id',active_id,'revision_label',label,'revision_info',info,'revision_events','[]'::jsonb,'revision_state','draft','created_at',now(),'updated_at',now());
 IF p_kind='material' THEN
  v_mat:=jsonb_populate_record(NULL::public.materials,candidate||jsonb_build_object('status','draft','is_public',false,'created_by',auth.uid()));
  INSERT INTO public.materials SELECT v_mat.* RETURNING * INTO v_mat; candidate:=to_jsonb(v_mat);
 ELSE
  v_task:=jsonb_populate_record(NULL::public.tasks,candidate||jsonb_build_object('task_key',(current_payload->>'task_key')||'@rev:'||new_id,'is_published',false));
  INSERT INTO public.tasks SELECT v_task.* RETURNING * INTO v_task; candidate:=to_jsonb(v_task);
 END IF;
 RETURN jsonb_build_object('id',new_id,'active_id',active_id,'status','staged','state','draft','fingerprint',public.content_revision_fingerprint(candidate));
END;
$stage$;
REVOKE ALL ON FUNCTION public.content_stage_revision(text,text,jsonb,text,text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.content_stage_revision(text,text,jsonb,text,text,text) TO authenticated;
