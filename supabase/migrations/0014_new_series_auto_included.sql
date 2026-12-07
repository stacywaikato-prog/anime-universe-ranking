-- Series added after someone picked "series I know" are included for them automatically,
-- so new characters reach every voter without them having to re-tick the list.

alter table public.universes add column if not exists added_at timestamptz not null default now();
-- Every series that existed before this change counts as already offered to everyone.
update public.universes set added_at = '2026-01-01' where added_at > '2026-01-01';
alter table public.known_universes add column if not exists set_at timestamptz not null default now();

create or replace function public.set_known_universes(p_ids bigint[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '28000'; end if;
  delete from known_universes where user_id = auth.uid();
  insert into known_universes (user_id, universe_id, set_at)
    select auth.uid(), u.id, now() from universes u where u.id = any(p_ids);
end $$;

create or replace function public.next_matchup(p_dimension public.dimension default 'overall', p_exclude text[] default '{}')
returns table (a_version bigint, b_version bigint, served_by text)
language plpgsql volatile security definer set search_path = public as $$
declare
  uid       uuid := auth.uid();
  has_known boolean := false;
  known_set_at timestamptz;
  pick_a    bigint;
  pick_b    bigint;
  how       text := 'sampler';
begin
  if uid is not null then
    select count(*) > 0, max(k.set_at) into has_known, known_set_at from known_universes k where k.user_id = uid;
  end if;
  p_exclude := coalesce(p_exclude[1:500], '{}');

  -- 1 in 15 signed-in requests: a calibration ("gold") pair, if one is unseen and unvoted.
  if uid is not null and random() < 1.0 / 15 then
    with pool as (
      select cv.id from character_versions cv join characters c on c.id = cv.character_id
       where cv.is_default and c.is_combatant
         and (not has_known or c.universe_id in (select universe_id from known_universes where user_id = uid)
              or c.universe_id in (select id from universes where added_at > known_set_at)))
    select least(g.winner_version, g.loser_version), greatest(g.winner_version, g.loser_version)
      into pick_a, pick_b
      from gold_matchups g
     where g.winner_version in (select id from pool) and g.loser_version in (select id from pool)
       and (least(g.winner_version, g.loser_version) || '-' || greatest(g.winner_version, g.loser_version)) <> all (p_exclude)
       and not exists (select 1 from votes_pairwise v where v.user_id = uid and v.dimension = p_dimension and not v.superseded
                         and v.a_version = least(g.winner_version, g.loser_version) and v.b_version = greatest(g.winner_version, g.loser_version))
       and not exists (select 1 from matchup_seen s where s.user_id = uid and s.dimension = p_dimension
                         and s.a_version = least(g.winner_version, g.loser_version) and s.b_version = greatest(g.winner_version, g.loser_version))
     order by random() limit 1;
    if pick_a is not null then how := 'gold'; end if;
  end if;

  if pick_a is null then
    -- Pool: one entry per combatant character (its main version), limited to known series if set.
    with pool as (
      select cv.id, le.overall, le.overall_high - le.overall_low as width
        from character_versions cv
        join characters c on c.id = cv.character_id
        join leaderboard_entries le on le.version_id = cv.id
       where cv.is_default and c.is_combatant
         and (not has_known or c.universe_id in (select universe_id from known_universes where user_id = uid)
              or c.universe_id in (select id from universes where added_at > known_set_at)))
    select x.id, y.id into pick_a, pick_b
      from pool x
      join pool y on x.id < y.id
      left join matchup_seen s on s.user_id = uid and s.dimension = p_dimension and s.a_version = x.id and s.b_version = y.id
     where (x.id || '-' || y.id) <> all (p_exclude)
       and (uid is null or not exists (
             select 1 from votes_pairwise v
              where v.user_id = uid and v.dimension = p_dimension and not v.superseded
                and v.a_version = x.id and v.b_version = y.id))
     order by s.seen_at nulls first,
              -- weighted random draw (exponential race): closer and more uncertain fights are likelier
              -ln(1 - random()) / ((0.35 + exp(-abs(x.overall - y.overall) / 12.0)) * (1 + (x.width + y.width) / 40.0))
     limit 1;
  end if;

  if pick_a is null then return; end if;  -- nothing left: every pair voted on (or excluded)

  if uid is not null then
    insert into matchup_seen (user_id, dimension, a_version, b_version, seen_at)
    values (uid, p_dimension, pick_a, pick_b, clock_timestamp())
    on conflict on constraint matchup_seen_pkey do update set seen_at = clock_timestamp();
  end if;

  -- Random sides so the stronger fighter isn't always on the left.
  if random() < 0.5 then
    return query select pick_a, pick_b, how;
  else
    return query select pick_b, pick_a, how;
  end if;
end $$;

revoke execute on function public.next_matchup(public.dimension, text[]) from public, anon, authenticated;
grant execute on function public.next_matchup(public.dimension, text[]) to anon, authenticated;
revoke execute on function public.set_known_universes(bigint[]) from public, anon;
grant execute on function public.set_known_universes(bigint[]) to authenticated;
