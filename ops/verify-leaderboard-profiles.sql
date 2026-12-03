-- Run with supabase db query --remote=<project> --file <this file> --yes.
-- CLI's --read-only parser rejects DO/SET; SQL enforces a read-only transaction.
-- Uses transaction-local claims/roles. No rows are inserted, changed or deleted.
BEGIN TRANSACTION READ ONLY;
DO $test$
DECLARE
    participants uuid[];
    expected_signature text;
BEGIN
    SELECT array_agg(user_id ORDER BY user_id) INTO participants FROM (
        SELECT user_id FROM public.trivia_scores UNION SELECT user_id FROM public.timeline_scores
        UNION SELECT user_id FROM public.game_scores UNION SELECT user_id FROM public.leaderboards
    ) AS players;
    PERFORM set_config('request.jwt.claim.sub', participants[1]::text, true);
    PERFORM set_config('rph.audit_players', array_to_json(participants)::text, true);
    SELECT md5(string_agg(jsonb_build_array(account.id,
        COALESCE(NULLIF(btrim(profile.full_name), ''), NULLIF(btrim(account.raw_user_meta_data->>'full_name'), ''), NULLIF(btrim(directory.full_name), '')),
        COALESCE(NULLIF(btrim(profile.avatar_url), ''), NULLIF(btrim(account.raw_user_meta_data->>'avatar_url'), ''), NULLIF(btrim(directory.avatar_url), ''))
    )::text, '' ORDER BY account.id)) INTO expected_signature
    FROM auth.users account
    LEFT JOIN public.user_profiles profile ON profile.id = account.id
    LEFT JOIN public.users directory ON directory.id = account.id
    WHERE account.id = ANY(participants);
    PERFORM set_config('rph.audit_expected', expected_signature, true);
    PERFORM set_config('rph.audit_nonparticipant', (
        SELECT id::text FROM auth.users WHERE NOT (id = ANY(participants)) LIMIT 1
    ), true);
END;
$test$;

SET LOCAL ROLE authenticated;
DO $test$
DECLARE
    participants uuid[];
    actual_signature text;
BEGIN
    SELECT array_agg(value::uuid) INTO participants
    FROM jsonb_array_elements_text(current_setting('rph.audit_players')::jsonb);
    SELECT md5(string_agg(jsonb_build_array(id, full_name, avatar_url)::text, '' ORDER BY id))
    INTO actual_signature FROM public.get_leaderboard_profiles(participants);
    IF actual_signature IS DISTINCT FROM current_setting('rph.audit_expected') THEN
        RAISE EXCEPTION 'Authenticated identities do not match current profile/account names';
    END IF;
    IF EXISTS (SELECT 1 FROM public.get_leaderboard_profiles(ARRAY[current_setting('rph.audit_nonparticipant')::uuid])) THEN
        RAISE EXCEPTION 'Nonparticipant account information was exposed';
    END IF;
    IF EXISTS (SELECT 1 FROM public.get_leaderboard_profiles(ARRAY['00000000-0000-0000-0000-000000000000'::uuid])) THEN
        RAISE EXCEPTION 'Unknown account returned an identity';
    END IF;
    BEGIN
        PERFORM public.get_leaderboard_profiles(array_fill(auth.uid(), ARRAY[101]));
        RAISE EXCEPTION 'Unbounded identity request was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    PERFORM set_config('request.jwt.claim.sub', '', true);
    BEGIN
        PERFORM public.get_leaderboard_profiles(ARRAY[]::uuid[]);
        RAISE EXCEPTION 'Identity lookup accepted missing authentication';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END;
$test$;

SET LOCAL ROLE anon;
DO $test$
BEGIN
    BEGIN
        PERFORM public.get_leaderboard_profiles(ARRAY[]::uuid[]);
        RAISE EXCEPTION 'Anonymous identity lookup was accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END;
$test$;
RESET ROLE;
ROLLBACK;

SELECT 'passed' AS authenticated_identity_match,
       'passed' AS nonparticipant_and_unknown_account_exclusion,
       'passed' AS request_size_limit,
       'passed' AS missing_session_and_anonymous_denial,
       (SELECT count(*) FROM (
           SELECT user_id FROM public.trivia_scores UNION SELECT user_id FROM public.timeline_scores
           UNION SELECT user_id FROM public.game_scores UNION SELECT user_id FROM public.leaderboards
       ) AS players) AS verified_players;
