-- Repair existing course discussions without changing any comment data.
-- Run: supabase db query --remote --file ops/course-comment-delete-policy.sql --yes
BEGIN;

GRANT DELETE ON public.comments TO authenticated;
DROP POLICY IF EXISTS course_comments_delete_own ON public.comments;
CREATE POLICY course_comments_delete_own ON public.comments
    FOR DELETE TO authenticated
    USING ((SELECT auth.uid()) = author_id);

NOTIFY pgrst, 'reload schema';
COMMIT;
