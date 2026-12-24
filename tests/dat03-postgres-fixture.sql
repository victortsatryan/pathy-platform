
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      CREATE FUNCTION public.has_role(u uuid,r text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT u='10000000-0000-4000-8000-000000000005'::uuid AND r='admin' $$;
      CREATE TABLE public.subject_programs(id uuid PRIMARY KEY,subject_id uuid);
      CREATE TABLE public.topics(id uuid PRIMARY KEY,subject_id uuid,parent_topic_id uuid,pcs_key text);
      CREATE TABLE public.curriculum_topic_meta(topic_id uuid PRIMARY KEY,catalog_key text,review_status text);
      CREATE TABLE public.learning_objectives(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),topic_id uuid NOT NULL,title text NOT NULL,
        objective_type text NOT NULL DEFAULT 'skill',status text NOT NULL DEFAULT 'draft',
        is_public boolean NOT NULL DEFAULT true,pcs_key text,pcs_version text,version int NOT NULL DEFAULT 1,
        source_json jsonb,theory text,algorithm text,created_by uuid,updated_at timestamptz DEFAULT now(),
        CONSTRAINT learning_objectives_status_check CHECK(status IN ('draft','reviewed','published','archived')));
      CREATE UNIQUE INDEX learning_objectives_pcs_key_topic_uniq ON public.learning_objectives(topic_id,pcs_key) WHERE pcs_key IS NOT NULL;
      CREATE FUNCTION public.pcs_import(payload jsonb,mode text DEFAULT 'update') RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT jsonb_build_object('legacy',true,'mode',mode) $$;
      GRANT EXECUTE ON FUNCTION public.pcs_import(jsonb,text) TO authenticated;
      INSERT INTO public.subject_programs VALUES ('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000008','20000000-0000-4000-8000-000000000001');
      INSERT INTO public.topics VALUES ('10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',NULL,NULL),('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001',NULL,NULL);
      INSERT INTO public.curriculum_topic_meta VALUES ('10000000-0000-4000-8000-000000000003','synthetic-topic','approved'),('10000000-0000-4000-8000-000000000004','unapproved-topic','draft');
      INSERT INTO public.learning_objectives(id,topic_id,title,objective_type,status,is_public,pcs_key) VALUES ('10000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000003','Existing pilot','skill','published',true,'legacy-pilot');
      
\ir ../supabase/migrations/20261223092000_dat02_pcs_v2_intake.sql
CREATE TABLE public.materials(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),subject_id uuid NOT NULL,program_id uuid,topic_id uuid,learning_objective_id uuid,
 title text NOT NULL,description text,material_type text NOT NULL,source_name text,source_url text,content_text text,video_url text,image_url text,
 difficulty int NOT NULL DEFAULT 1,estimated_time_minutes int,language text NOT NULL DEFAULT 'ru',is_public boolean NOT NULL DEFAULT true,
 created_by uuid,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),grade text,license_type text,license_note text,
 file_url text,status text NOT NULL DEFAULT 'draft',extractor_metadata jsonb,
 CONSTRAINT materials_status_check CHECK(status IN ('draft','reviewed','published','archived')));
 CREATE TABLE public.tasks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),subject_id uuid NOT NULL,topic_id uuid,task_key text UNIQUE NOT NULL,prompt text NOT NULL,answer_type text NOT NULL DEFAULT 'single',
 options jsonb NOT NULL DEFAULT '[]',correct_answer jsonb,explanation text,difficulty text NOT NULL DEFAULT 'medium',exam_section text,
 tags text[] NOT NULL DEFAULT '{}',source_url text,is_published boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),task_type text,learning_objective_id uuid,title text,source_name text,estimated_time_minutes int,program_id uuid,exam_task_number int);
 CREATE TABLE public.material_topic_links(material_id uuid REFERENCES materials(id),topic_id uuid,link_type text,link_source text,linked_by uuid,linked_at timestamptz,PRIMARY KEY(material_id,topic_id));
 CREATE TABLE public.lesson_materials(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),material_id uuid REFERENCES materials(id));
 CREATE TABLE public.lesson_tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid REFERENCES tasks(id));
 INSERT INTO public.materials(id,subject_id,program_id,topic_id,title,material_type,content_text,status,is_public,extractor_metadata)
 VALUES ('10000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','Synthetic material','theory','Original text','published',true,'{"unit_id":"synthetic-unit","unit_key":"synthetic-root","source_sha256":"synthetic-provenance"}');
 INSERT INTO public.tasks(id,subject_id,program_id,topic_id,task_key,prompt,correct_answer,is_published)
 VALUES ('10000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','synthetic-task','Original question','"old answer"',true);
 INSERT INTO public.material_topic_links VALUES ('10000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000003','explains','explicit_admin','10000000-0000-4000-8000-000000000005',now());
 INSERT INTO public.lesson_materials(material_id) VALUES ('10000000-0000-4000-8000-000000000010');
 INSERT INTO public.lesson_tasks(task_id) VALUES ('10000000-0000-4000-8000-000000000011');
\ir ../supabase/migrations/20261223135000_dat03_revision_identity.sql
\ir ../supabase/migrations/20261223143000_dat03_revision_lifecycle.sql
ALTER TABLE public.lesson_materials ADD COLUMN lesson_id uuid,ADD COLUMN order_index int,ADD COLUMN is_required bool,ADD COLUMN user_id uuid;
ALTER TABLE public.lesson_tasks ADD COLUMN lesson_id uuid,ADD COLUMN order_index int,ADD COLUMN is_required bool,ADD COLUMN user_id uuid,ADD COLUMN points int;
CREATE TABLE public.student_profiles(id uuid PRIMARY KEY,user_id uuid);
CREATE TABLE public.student_subjects(id uuid PRIMARY KEY,student_profile_id uuid,subject_id uuid);
CREATE TABLE public.lessons(id uuid PRIMARY KEY,user_id uuid,subject_id uuid,status text);
CREATE TABLE public.lesson_results(lesson_id uuid);
CREATE TABLE public.task_attempts(lesson_id uuid);
CREATE TABLE public.diagnostic_tests(id uuid PRIMARY KEY,subject_id uuid,program_id uuid,diagnostic_type text,is_public bool);
CREATE TABLE public.diagnostic_test_tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),diagnostic_test_id uuid,task_id uuid,order_index int,points int);
CREATE TABLE public.diagnostic_sessions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,student_profile_id uuid,student_subject_id uuid,diagnostic_test_id uuid,subject_id uuid,program_id uuid,diagnostic_type text,status text,started_at timestamptz DEFAULT now(),completed_at timestamptz,score numeric,max_score numeric,score_percent int,summary text);
CREATE TABLE public.diagnostic_answers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),diagnostic_session_id uuid,task_id uuid,student_answer text,is_correct bool,points_awarded int,max_points int,checked_by text,mistake_type text,mistake_description text,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
CREATE TABLE public.diagnostic_topic_results(diagnostic_session_id uuid,student_profile_id uuid,subject_id uuid,topic_id uuid,score int,max_score int,score_percent int,correct_count int,wrong_count int,detected_weaknesses text);
CREATE TABLE public.student_topic_progress(student_profile_id uuid,subject_id uuid,topic_id uuid,program_id uuid,mastery_score int DEFAULT 0,practice_score int,diagnostic_score int,status text,attempts_count int DEFAULT 0,mistakes_count int DEFAULT 0,last_activity_at timestamptz,UNIQUE(student_profile_id,topic_id));
CREATE TABLE public.student_progress_history(student_profile_id uuid,user_id uuid,subject_id uuid,topic_id uuid,old_score int,new_score int,source text,source_ref_id uuid);
CREATE TABLE public.student_mistakes(student_profile_id uuid,subject_id uuid,topic_id uuid,task_id uuid,mistake_type text,mistake_description text,source text);
INSERT INTO public.student_profiles VALUES('10000000-0000-4000-8000-000000000020','10000000-0000-4000-8000-000000000006');
INSERT INTO public.diagnostic_tests VALUES('10000000-0000-4000-8000-000000000021','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','entry',true);
INSERT INTO public.diagnostic_test_tasks(diagnostic_test_id,task_id,order_index,points) VALUES('10000000-0000-4000-8000-000000000021','10000000-0000-4000-8000-000000000011',1,2);
INSERT INTO public.lessons VALUES('10000000-0000-4000-8000-000000000022','10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','planned'),('10000000-0000-4000-8000-000000000023','10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','planned');
\ir ../supabase/migrations/20261223150000_dat03_history.sql
GRANT SELECT,UPDATE,DELETE ON public.materials,public.tasks TO authenticated
