-- Additive leaderboard identity bridge. Does not modify scores, profiles or RLS.
-- Only names/avatars of existing score participants are returned to signed-in users.
BEGIN;

CREATE OR REPLACE FUNCTION public.get_leaderboard_profiles(player_ids uuid[])
RETURNS TABLE (id uuid, full_name text, avatar_url text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Sign in to read leaderboard profiles' USING ERRCODE = '42501';
    END IF;
    IF COALESCE(cardinality(player_ids), 0) > 100 THEN
        RAISE EXCEPTION 'Request at most 100 leaderboard profiles' USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    SELECT account.id,
        COALESCE(NULLIF(btrim(profile.full_name), ''),
                 NULLIF(btrim(account.raw_user_meta_data->>'full_name'), ''),
                 NULLIF(btrim(directory.full_name), '')),
        COALESCE(NULLIF(btrim(profile.avatar_url), ''),
                 NULLIF(btrim(account.raw_user_meta_data->>'avatar_url'), ''),
                 NULLIF(btrim(directory.avatar_url), ''))
    FROM auth.users AS account
    LEFT JOIN public.user_profiles AS profile ON profile.id = account.id
    LEFT JOIN public.users AS directory ON directory.id = account.id
    WHERE account.id = ANY(player_ids)
      AND (EXISTS (SELECT 1 FROM public.trivia_scores AS score WHERE score.user_id = account.id)
        OR EXISTS (SELECT 1 FROM public.timeline_scores AS score WHERE score.user_id = account.id)
        OR EXISTS (SELECT 1 FROM public.game_scores AS score WHERE score.user_id = account.id)
        OR EXISTS (SELECT 1 FROM public.leaderboards AS score WHERE score.user_id = account.id));
END;
$function$;

REVOKE ALL ON FUNCTION public.get_leaderboard_profiles(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard_profiles(uuid[]) TO authenticated;
COMMENT ON FUNCTION public.get_leaderboard_profiles(uuid[]) IS
    'Authenticated, score-participant-only display names and avatars; no email, student ID, bio or auth metadata objects.';

COMMIT;
