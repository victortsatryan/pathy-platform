-- Fail closed: never merge or delete historical lessons to satisfy uniqueness.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.lessons WHERE learning_path_item_id IS NOT NULL
    GROUP BY learning_path_item_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'DAT-01: duplicate lessons for learning_path_item_id; reconcile history before migration';
  END IF;
END $$;

-- A replanned path creates new items; rescheduled/completed lessons retain their
-- item and history. Deleting an item may SET NULL without colliding here.
CREATE UNIQUE INDEX lessons_one_per_path_item
  ON public.lessons (learning_path_item_id) WHERE learning_path_item_id IS NOT NULL;

-- Table and column INSERT grants are independent in PostgreSQL.
REVOKE INSERT ON public.lessons FROM PUBLIC, anon, authenticated;
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT attname FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.lessons'::regclass AND attnum > 0 AND NOT attisdropped
  LOOP
    EXECUTE format('REVOKE INSERT (%I) ON public.lessons FROM PUBLIC, anon, authenticated', c.attname);
  END LOOP;
END $$;
