-- Issue #48 / DAT-04: allow authenticated RLS-filtered readers to see the server-validation marker only.
-- Do not grant table SELECT, answer-key access, or client writes to the marker.
GRANT SELECT (validated_by_server) ON public.task_attempts TO authenticated;
