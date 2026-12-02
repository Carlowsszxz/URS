-- Incident repair for URS (fpgatsvmogyjiziilmhy), Auth v2.199.0.
-- HISTORICAL ONLY: the approved infrastructure upgrade has now applied these
-- managed migrations. This rejected manual repair must not be rerun.
-- Verified missing columns: expires_at and link_token_hash.
-- Exact additive changes from Supabase Auth v2.199.0 migrations:
-- https://github.com/supabase/auth/blob/v2.199.0/migrations/20260831180000_add_expires_at_to_one_time_tokens.up.sql
-- https://github.com/supabase/auth/blob/v2.199.0/migrations/20260911120000_add_link_token_hash_to_one_time_tokens.up.sql
-- No users, tokens, policies, grants, or migration history are modified.
-- If the managed schema rejects this operation, stop and contact Supabase
-- support to reconcile its Auth migrations. Do not change ownership or roles.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table auth.one_time_tokens
    add column if not exists expires_at timestamptz;

alter table auth.one_time_tokens
    add column if not exists link_token_hash text;

do $$ begin
  begin
    create index if not exists one_time_tokens_link_token_hash_hash_idx
      on auth.one_time_tokens using hash (link_token_hash);
  exception when others then
    create index if not exists one_time_tokens_link_token_hash_hash_idx
      on auth.one_time_tokens using btree (link_token_hash);
  end;
end $$;

commit;
