-- 0009: votes-only rankings, for everyone (the Fan Vote leaderboard) and for each person
-- (their ranking from their own votes), plus a side-by-side comparison of two people.
-- Individual votes stay private: only rankings computed from them are shown, and anyone can
-- hide their ranking.

-- Fan Vote leaderboard: the worker's votes-only fit, stored for every character with votes.
alter table public.leaderboard_entries
  add column if not exists fan_mu   double precision,
  add column if not exists fan_low  double precision,
  add column if not exists fan_high double precision,
  add column if not exists fan_n    int not null default 0,
  add column if not exists fan_rank int;

alter table public.profiles add column if not exists rankings_private boolean not null default false;

create or replace function public.set_rankings_private(p_private boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '28000'; end if;
  update profiles set rankings_private = p_private where user_id = auth.uid();
end $$;

-- One person's ranking from their own votes only: Elo, everyone starting at 1000, replayed in
-- the order they voted (three passes with a shrinking step so early votes are not overweighted).
-- Only main versions of characters they have voted on appear. Updates the moment they vote.
create or replace function public.personal_ranking(p_uid uuid, p_dimension public.dimension default 'overall')
returns table (version_id bigint, rating double precision, games int, wins int, losses int, ties int)
language plpgsql volatile security definer set search_path = public as $$
declare
  r      jsonb := '{}'::jsonb;
  v      record;
  ra     double precision; rb double precision; ea double precision; sa double precision;
  k      double precision;
  pass   int;
begin
  for pass in 1..3 loop
    k := 32.0 / pass;
    for v in
      select x.a_version as a, x.b_version as b, x.result::text as res
        from votes_pairwise x
        join character_versions va on va.id = x.a_version and va.is_default
        join character_versions vb on vb.id = x.b_version and vb.is_default
       where x.user_id = p_uid and x.dimension = p_dimension and not x.superseded
       order by x.created_at
    loop
      ra := coalesce((r->>v.a::text)::float8, 1000);
      rb := coalesce((r->>v.b::text)::float8, 1000);
      ea := 1 / (1 + power(10, (rb - ra) / 400));
      sa := case v.res when 'a' then 1 when 'b' then 0 else 0.5 end;
      r := r || jsonb_build_object(v.a::text, ra + k * (sa - ea), v.b::text, rb - k * (sa - ea));
    end loop;
  end loop;

  return query
    with tallies as (
      select s.vid,
             count(*)::int as games,
             count(*) filter (where s.won)::int as wins,
             count(*) filter (where s.lost)::int as losses,
             count(*) filter (where s.tie)::int as ties
        from (select x.a_version as vid, x.result = 'a' as won, x.result = 'b' as lost, x.result = 'tie' as tie
                from votes_pairwise x where x.user_id = p_uid and x.dimension = p_dimension and not x.superseded
              union all
              select x.b_version, x.result = 'b', x.result = 'a', x.result = 'tie'
                from votes_pairwise x where x.user_id = p_uid and x.dimension = p_dimension and not x.superseded) s
       group by s.vid)
    select (e.key)::bigint, round((e.value)::text::numeric, 1)::float8, t.games, t.wins, t.losses, t.ties
      from jsonb_each(r) e join tallies t on t.vid = (e.key)::bigint;
end $$;

-- Header for a person, or null if their rankings are hidden from this viewer.
create or replace function public.ranking_owner(p_handle text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('user_id', p.user_id, 'handle', p.handle, 'display_name', p.display_name,
                            'avatar_url', public.effective_avatar(p.user_id),
                            'is_owner', p.user_id = auth.uid(), 'private', p.rankings_private,
                            'votes', (select count(*) from votes_pairwise v where v.user_id = p.user_id and not v.superseded and v.dimension = 'overall'))
    from profiles p
   where lower(p.handle) = lower(p_handle)
     and (not p.rankings_private or p.user_id = auth.uid())
$$;

create or replace function public.get_vote_ranking(p_handle text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare o jsonb; rows jsonb;
begin
  o := public.ranking_owner(p_handle);
  if o is null then return null; end if;
  select coalesce(jsonb_agg(x order by x.rank), '[]'::jsonb) into rows from (
    select row_number() over (order by pr.rating desc, pr.wins desc, c.name) as rank,
           c.slug, c.name, c.image_url, u.name as universe, pr.rating, pr.games, pr.wins, pr.losses, pr.ties,
           le.fan_rank, le.rank as power_rank
      from public.personal_ranking((o->>'user_id')::uuid) pr
      join character_versions cv on cv.id = pr.version_id
      join characters c on c.id = cv.character_id
      join universes u on u.id = c.universe_id
      left join leaderboard_entries le on le.version_id = pr.version_id) x;
  return (o - 'user_id') || jsonb_build_object('rows', rows);
end $$;

-- How often two orderings agree, over every pair of characters both have ranked (0–100).
create or replace function public.order_agreement(p_a jsonb, p_b jsonb)
returns jsonb language sql immutable set search_path = public as $$
  with a as (select key, value::text::float8 as r from jsonb_each(p_a)),
       b as (select key, value::text::float8 as r from jsonb_each(p_b)),
       both_ranked as (select a.key, a.r as ra, b.r as rb from a join b using (key)),
       pairs as (select sign(x.ra - y.ra) * sign(x.rb - y.rb) as s
                   from both_ranked x join both_ranked y on x.key < y.key)
  select jsonb_build_object('shared', (select count(*) from both_ranked),
                            'pairs', (select count(*) from pairs where s <> 0),
                            'agreement', (select round(100.0 * count(*) filter (where s > 0) / nullif(count(*) filter (where s <> 0), 0)) from pairs))
$$;

-- PlayStation-style comparison of two people (or one person and the crowd when p_b is null).
create or replace function public.compare_rankings(p_a text, p_b text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  oa jsonb; ob jsonb;
  ra jsonb := '{}'; rb jsonb := '{}'; crowd jsonb;
  rows jsonb;
begin
  oa := public.ranking_owner(p_a);
  ob := public.ranking_owner(p_b);
  if oa is null or ob is null then return null; end if;

  select coalesce(jsonb_object_agg(version_id::text, rating), '{}') into ra from public.personal_ranking((oa->>'user_id')::uuid);
  select coalesce(jsonb_object_agg(version_id::text, rating), '{}') into rb from public.personal_ranking((ob->>'user_id')::uuid);
  select coalesce(jsonb_object_agg(le.version_id::text, le.fan_mu), '{}') into crowd
    from leaderboard_entries le where le.fan_mu is not null and le.fan_n > 0;

  with ar as (select (key)::bigint as vid, value::text::float8 as rating, rank() over (order by value::text::float8 desc) as rnk from jsonb_each(ra)),
       br as (select (key)::bigint as vid, value::text::float8 as rating, rank() over (order by value::text::float8 desc) as rnk from jsonb_each(rb)),
       ids as (select vid from ar union select vid from br)
  select coalesce(jsonb_agg(jsonb_build_object(
           'slug', c.slug, 'name', c.name, 'image_url', c.image_url, 'universe', u.name,
           'a_rank', ar.rnk, 'b_rank', br.rnk, 'a_rating', ar.rating, 'b_rating', br.rating,
           'fan_rank', le.fan_rank, 'gap', abs(ar.rnk - br.rnk))
           order by coalesce(least(ar.rnk, br.rnk), 999), c.name), '[]')
    into rows
    from ids
    left join ar on ar.vid = ids.vid
    left join br on br.vid = ids.vid
    join character_versions cv on cv.id = ids.vid
    join characters c on c.id = cv.character_id
    join universes u on u.id = c.universe_id
    left join leaderboard_entries le on le.version_id = ids.vid;

  return jsonb_build_object(
    'a', oa - 'user_id', 'b', ob - 'user_id',
    'together', public.order_agreement(ra, rb),
    'a_vs_crowd', public.order_agreement(ra, crowd),
    'b_vs_crowd', public.order_agreement(rb, crowd),
    'rows', rows);
end $$;

revoke execute on function public.set_rankings_private(boolean), public.personal_ranking(uuid, public.dimension),
  public.ranking_owner(text), public.get_vote_ranking(text), public.order_agreement(jsonb, jsonb),
  public.compare_rankings(text, text)
  from public, anon, authenticated;
grant execute on function public.set_rankings_private(boolean) to authenticated;
grant execute on function public.get_vote_ranking(text)        to anon, authenticated;
grant execute on function public.compare_rankings(text, text)  to anon, authenticated;
