-- Run in the Supabase SQL Editor or with supabase db query --remote --file ops/course-comments.sql --yes.
-- Additive: preserves all existing comments and policies. Safe to run again.
BEGIN;

ALTER TABLE public.comments
    ADD COLUMN IF NOT EXISTS parent_comment_id integer REFERENCES public.comments(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS image_url text;

-- The existing read/own-insert policies were present but inactive on this table.
-- Activating them makes authenticated ownership checks effective for new comments.
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

-- A table DELETE grant alone is insufficient while RLS is enabled.
-- Keep this in sync with the focused repair in course-comment-delete-policy.sql.
GRANT DELETE ON public.comments TO authenticated;
DROP POLICY IF EXISTS course_comments_delete_own ON public.comments;
CREATE POLICY course_comments_delete_own ON public.comments
    FOR DELETE TO authenticated
    USING ((SELECT auth.uid()) = author_id);

CREATE INDEX IF NOT EXISTS course_comments_parent_comment_idx ON public.comments(parent_comment_id);
CREATE INDEX IF NOT EXISTS course_comments_post_created_idx ON public.comments(post_id, created_at);

-- Keep replies in the same post and one level deep, including direct API writes.
CREATE OR REPLACE FUNCTION public.validate_course_comment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
    IF auth.uid() IS NOT NULL THEN
        IF NEW.author_id IS DISTINCT FROM auth.uid()
            OR (TG_OP = 'UPDATE' AND OLD.author_id IS DISTINCT FROM auth.uid()) THEN
            RAISE EXCEPTION 'You can only write your own comments' USING ERRCODE = '42501';
        END IF;
    END IF;
    IF char_length(COALESCE(NEW.content, '')) > 500 THEN
        RAISE EXCEPTION 'Comments must be at most 500 characters' USING ERRCODE = '22023';
    END IF;
    IF btrim(COALESCE(NEW.content, '')) = '' AND NULLIF(NEW.image_url, '') IS NULL THEN
        RAISE EXCEPTION 'Add text or an image to your comment' USING ERRCODE = '22023';
    END IF;
    IF NEW.image_url IS NOT NULL AND NEW.image_url !~ '^https://' THEN
        RAISE EXCEPTION 'An image must have an HTTPS URL' USING ERRCODE = '22023';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.post_id IS DISTINCT FROM OLD.post_id OR NEW.parent_comment_id IS DISTINCT FROM OLD.parent_comment_id) THEN
        RAISE EXCEPTION 'A comment cannot be moved to another thread' USING ERRCODE = '22023';
    END IF;
    IF NEW.parent_comment_id IS NOT NULL THEN
        IF NEW.parent_comment_id = NEW.id OR NOT EXISTS (
            SELECT 1 FROM public.comments AS parent
            WHERE parent.id = NEW.parent_comment_id AND parent.post_id = NEW.post_id AND parent.parent_comment_id IS NULL
        ) THEN
            RAISE EXCEPTION 'Reply to a top-level comment in the same post' USING ERRCODE = '22023';
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS validate_course_comment ON public.comments;
CREATE TRIGGER validate_course_comment
    BEFORE INSERT OR UPDATE ON public.comments
    FOR EACH ROW EXECUTE FUNCTION public.validate_course_comment();

CREATE TABLE IF NOT EXISTS public.comment_likes (
    comment_id integer NOT NULL REFERENCES public.comments(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (comment_id, user_id)
);
CREATE INDEX IF NOT EXISTS course_comment_likes_user_idx ON public.comment_likes(user_id);
ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.comment_likes FROM anon;
GRANT SELECT, INSERT, DELETE ON public.comment_likes TO authenticated;

DROP POLICY IF EXISTS course_comment_likes_read ON public.comment_likes;
CREATE POLICY course_comment_likes_read ON public.comment_likes
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.comments WHERE comments.id = comment_likes.comment_id));
DROP POLICY IF EXISTS course_comment_likes_insert ON public.comment_likes;
CREATE POLICY course_comment_likes_insert ON public.comment_likes
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid() AND EXISTS (
        SELECT 1 FROM public.comments WHERE comments.id = comment_likes.comment_id
    ));
DROP POLICY IF EXISTS course_comment_likes_delete ON public.comment_likes;
CREATE POLICY course_comment_likes_delete ON public.comment_likes
    FOR DELETE TO authenticated USING (user_id = auth.uid());

-- The existing feed uses public image URLs. Uploads and cleanup remain owner-only.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('comment-images', 'comment-images', true, 5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS course_comment_images_upload ON storage.objects;
CREATE POLICY course_comment_images_upload ON storage.objects
    FOR INSERT TO authenticated WITH CHECK (
        bucket_id = 'comment-images' AND (storage.foldername(name))[1] = auth.uid()::text
    );
-- A pre-existing project policy allows authenticated uploads to every bucket.
-- This restrictive guard protects just the new bucket without changing other uploads.
DROP POLICY IF EXISTS course_comment_images_upload_guard ON storage.objects;
CREATE POLICY course_comment_images_upload_guard ON storage.objects AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (
        bucket_id <> 'comment-images' OR (storage.foldername(name))[1] = auth.uid()::text
    );
DROP POLICY IF EXISTS course_comment_images_delete ON storage.objects;
CREATE POLICY course_comment_images_delete ON storage.objects
    FOR DELETE TO authenticated USING (
        bucket_id = 'comment-images' AND (storage.foldername(name))[1] = auth.uid()::text
    );
DROP POLICY IF EXISTS course_comment_images_read ON storage.objects;
CREATE POLICY course_comment_images_read ON storage.objects
    FOR SELECT TO authenticated USING (bucket_id = 'comment-images');

-- Keep counts correct for concurrent inserts and cascading reply deletions.
CREATE OR REPLACE FUNCTION public.sync_course_comment_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    target_post_id public.comments.post_id%TYPE;
BEGIN
    IF TG_OP = 'DELETE' THEN target_post_id := OLD.post_id;
    ELSE target_post_id := NEW.post_id;
    END IF;
    PERFORM 1 FROM public.posts WHERE id = target_post_id FOR NO KEY UPDATE;
    UPDATE public.posts SET comments_count = (
        SELECT count(*) FROM public.comments WHERE post_id = target_post_id
    ) WHERE id = target_post_id;
    RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.sync_course_comment_count() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sync_course_comment_count ON public.comments;
CREATE TRIGGER sync_course_comment_count
    AFTER INSERT OR DELETE ON public.comments
    FOR EACH ROW EXECUTE FUNCTION public.sync_course_comment_count();

UPDATE public.posts SET comments_count = (
    SELECT count(*) FROM public.comments WHERE post_id = posts.id
);

NOTIFY pgrst, 'reload schema';
COMMIT;
