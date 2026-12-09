-- READ ONLY; no answer keys, source text, student data, or secrets.
BEGIN TRANSACTION READ ONLY;
SELECT t.id, t.subject_id, t.is_public, c.review_status
FROM public.topics t LEFT JOIN public.curriculum_topic_meta c ON c.topic_id=t.id
WHERE t.id='cae9f1bd-11c0-413b-8df4-dc932d86a9e9';
SELECT id,topic_id,title,pcs_key,version,status,is_public FROM public.learning_objectives
WHERE topic_id='cae9f1bd-11c0-413b-8df4-dc932d86a9e9' AND status='published' AND is_public
ORDER BY id;
SELECT id,subject_id,topic_id,status,is_public FROM public.materials
WHERE id='732e8911-ee6f-440a-a334-47811427c84c';
SELECT material_id,topic_id,link_type,link_source FROM public.material_topic_links
WHERE material_id='732e8911-ee6f-440a-a334-47811427c84c'
  AND topic_id='cae9f1bd-11c0-413b-8df4-dc932d86a9e9';
SELECT id,subject_id,topic_id,learning_objective_id,is_published,exam_task_number FROM public.tasks
WHERE id='7555fbec-be84-49c4-a61d-7cd4bc6b9804';
SELECT count(*) AS historical_lessons, count(DISTINCT learning_path_item_id) AS distinct_path_items,
 count(*) FILTER (WHERE learning_path_item_id IS NOT NULL) AS nonnull_path_items
FROM public.lessons;
SELECT EXISTS (SELECT 1 FROM public.lessons WHERE learning_path_item_id IS NOT NULL
 GROUP BY learning_path_item_id HAVING count(*)>1) AS duplicate_path_items;
SELECT has_table_privilege('authenticated','public.lessons','INSERT') AS student_table_insert,
 has_any_column_privilege('authenticated','public.lessons','INSERT') AS student_column_insert,
 has_table_privilege('anon','public.lessons','INSERT') AS anon_table_insert,
 has_any_column_privilege('anon','public.lessons','INSERT') AS anon_column_insert;
COMMIT;
