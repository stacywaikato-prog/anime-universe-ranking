-- 0007: deleting an account keeps its votes (they shape the global ranking) but cuts every
-- link to the person. Everything else they made is deleted.
--
-- How: votes are re-keyed to a fresh random voter id that exists nowhere else, so the
-- model still treats them as one voter (needed for its per-voter bias term) but nobody can
-- trace them back. That id's last trust score is kept so the votes keep the same weight.

create table if not exists public.retired_voters (
  voter_id    uuid primary key,
  trust_score double precision not null check (trust_score between 0 and 1),
  retired_at  timestamptz not null default now()
);
alter table public.retired_voters enable row level security;  -- no policies: invisible to clients
revoke all on public.retired_voters from anon, authenticated;

-- Votes no longer cascade-delete with the account.
alter table public.votes_pairwise drop constraint if exists votes_pairwise_user_id_fkey;

create or replace function public.retire_account_data()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  tomb  uuid := gen_random_uuid();
  trust double precision;
begin
  select trust_score into trust from profiles where user_id = old.id;
  update votes_pairwise set user_id = tomb where user_id = old.id;
  if found then
    insert into retired_voters (voter_id, trust_score) values (tomb, coalesce(trust, 0.3));
  end if;
  -- Evidence: approved feats are part of the published scores and stay (already unlinked by
  -- ON DELETE SET NULL); anything still pending or rejected is deleted.
  delete from feats where submitted_by = old.id and status <> 'approved';
  -- Profile, rankings, forum threads and posts, comments, reports, reputation and series
  -- preferences are removed by their ON DELETE CASCADE foreign keys.
  return old;
end $$;
revoke execute on function public.retire_account_data() from public, anon, authenticated;

drop trigger if exists on_auth_user_deleted on auth.users;
create trigger on_auth_user_deleted before delete on auth.users
  for each row execute function public.retire_account_data();
