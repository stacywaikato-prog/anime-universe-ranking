-- 0010: hourly refit via Supabase's own timer (pg_cron), which asks GitHub to run the rating workflow.
-- GitHub's built-in schedule is best-effort and often skips runs on quiet repos.
-- The GitHub token lives in Supabase Vault as 'github_dispatch_token'; until it exists this does nothing.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.trigger_refit()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare tok text;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'github_dispatch_token' limit 1;
  if tok is null or tok = '' then return; end if;
  perform net.http_post(
    url     := 'https://api.github.com/repos/stacywaikato-prog/anime-universe-ranking/actions/workflows/rate.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || tok,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'anime-power-index-refit',
      'Content-Type', 'application/json'),
    body    := jsonb_build_object('ref', 'main'));
end $$;
revoke execute on function private.trigger_refit() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'hourly-refit';
select cron.schedule('hourly-refit', '17 * * * *', 'select private.trigger_refit()');
