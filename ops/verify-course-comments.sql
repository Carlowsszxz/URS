-- Read-only deployment check: no learner names, emails, or comment contents are returned.
SELECT jsonb_build_object(
    'comment_columns_ready', (SELECT count(*) = 2 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'comments'
          AND column_name IN ('parent_comment_id', 'image_url')),
    'comments_rls_enabled', (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.comments'::regclass),
    'comments_delete_grant_ready', has_table_privilege('authenticated', 'public.comments', 'DELETE'),
    'comments_delete_policy_ready', EXISTS (SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'comments'
          AND policyname = 'course_comments_delete_own' AND cmd = 'DELETE'
          AND roles = ARRAY['authenticated']::name[]),
    'likes_rls_enabled', (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.comment_likes'::regclass),
    'image_bucket_ready', EXISTS (SELECT 1 FROM storage.buckets
        WHERE id = 'comment-images' AND public AND file_size_limit = 5242880
          AND allowed_mime_types @> ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
    'upload_guard_ready', EXISTS (SELECT 1 FROM pg_policies
        WHERE schemaname = 'storage' AND tablename = 'objects'
          AND policyname = 'course_comment_images_upload_guard' AND permissive = 'RESTRICTIVE'),
    'thread_triggers_ready', (SELECT count(*) = 2 FROM pg_trigger
        WHERE tgrelid = 'public.comments'::regclass AND NOT tgisinternal
          AND tgname IN ('validate_course_comment', 'sync_course_comment_count')),
    'post_counts_match', NOT EXISTS (SELECT 1 FROM public.posts AS post
        WHERE post.comments_count IS DISTINCT FROM (SELECT count(*) FROM public.comments WHERE post_id = post.id)),
    'existing_comments', (SELECT count(*) FROM public.comments)
) AS course_comments_setup;
