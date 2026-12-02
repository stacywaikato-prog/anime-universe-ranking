-- 0008: matchups cover every pair of characters and never loop.
--
-- Pool: each combatant character's main (default) version, so one entry per character and a
-- character can never face itself. Every pair in the pool can be served.
-- Order: pairs you have never been shown come first; once you have seen them all, the pair
-- you saw longest ago comes back first. Pairs you voted on (this question) never come back.
-- Within unseen pairs it is a weighted draw that favours close and uncertain fights, but every
-- pair has a chance. Signed-out visitors pass the pairs they have seen this session (p_exclude).

create table if not exists public.matchup_seen (
  user_id   uuid not null references auth.users(id) on delete cascade,
  dimension public.dimension not null,
  a_version bigint not null references public.character_versions(id) on delete cascade,
  b_version bigint not null references public.character_versions(id) on delete cascade,
  seen_at   timestamptz not null default now(),
  primary key (user_id, dimension, a_version, b_version),
  check (a_version < b_version)
);
create index if not exists matchup_seen_a_idx on public.matchup_seen (a_version);
create index if not exists matchup_seen_b_idx on public.matchup_seen (b_version);
alter table public.matchup_seen enable row level security;  -- private bookkeeping: no client access
revoke all on public.matchup_seen from anon, authenticated;

drop function if exists public.next_matchup(public.dimension);

create or replace function public.next_matchup(p_dimension public.dimension default 'overall', p_exclude text[] default '{}')
returns table (a_version bigint, b_version bigint, served_by text)
language plpgsql volatile security definer set search_path = public as $$
declare
  uid       uuid := auth.uid();
  has_known boolean := false;
  pick_a    bigint;
  pick_b    bigint;
  how       text := 'sampler';
begin
  if uid is not null then
    select exists (select 1 from known_universes k where k.user_id = uid) into has_known;
  end if;
  p_exclude := coalesce(p_exclude[1:500], '{}');

  -- 1 in 15 signed-in requests: a calibration ("gold") pair, if one is unseen and unvoted.
  if uid is not null and random() < 1.0 / 15 then
    with pool as (
      select cv.id from character_versions cv join characters c on c.id = cv.character_id
       where cv.is_default and c.is_combatant
         and (not has_known or c.universe_id in (select universe_id from known_universes where user_id = uid)))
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
         and (not has_known or c.universe_id in (select universe_id from known_universes where user_id = uid)))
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
