-- Anime Power Index: functions, row level security, grants.
-- All writes that matter (votes, rankings, reviews) go through security-definer functions
-- that validate input. Clients never insert vote rows directly.

-- ───────────────────────── Helpers ─────────────────────────
create or replace function public.is_moderator()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where user_id = auth.uid() and role in ('moderator','admin'));
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (user_id) values (new.id) on conflict do nothing;
  insert into voter_reputation (user_id, universe_id) values (new.id, null) on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── Voting ─────────────────────────
-- Cast (or replace) a vote. p_winner = a version id, or null for "too close to call".
create or replace function public.cast_vote(
  p_a bigint, p_b bigint, p_winner bigint,
  p_dimension public.dimension default 'overall',
  p_decided_ms int default null,
  p_served_by text default 'sampler',
  p_known boolean default true
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid        uuid := auth.uid();
  lo         bigint := least(p_a, p_b);
  hi         bigint := greatest(p_a, p_b);
  res        vote_result;
  conf       double precision := 1;
  today_cnt  int;
  ver_cnt    int;
  gold       boolean;
  new_id     bigint;
  combatants int;
begin
  if uid is null then raise exception 'sign in to vote' using errcode = '28000'; end if;
  if p_a = p_b then raise exception 'a character cannot fight itself' using errcode = '22023'; end if;
  if p_winner is not null and p_winner not in (p_a, p_b) then
    raise exception 'winner must be one of the two characters' using errcode = '22023';
  end if;
  if p_served_by not in ('sampler','share','gold','compare') then p_served_by := 'sampler'; end if;

  select count(*) into combatants
    from character_versions v join characters c on c.id = v.character_id
   where v.id in (p_a, p_b) and (c.is_combatant or p_dimension in ('intelligence','battle_iq'));
  if combatants <> 2 then raise exception 'unknown or non-combat character' using errcode = '22023'; end if;

  -- Rate limits
  select count(*) into today_cnt from votes_pairwise
   where user_id = uid and created_at > now() - interval '1 day';
  if today_cnt >= 600 then raise exception 'daily vote limit reached' using errcode = '54000'; end if;

  select count(*) into ver_cnt from votes_pairwise
   where user_id = uid and created_at > now() - interval '1 day'
     and (a_version in (p_a, p_b) or b_version in (p_a, p_b));

  -- Per-vote confidence
  if p_decided_ms is not null and p_decided_ms < 400 then conf := conf * 0.05;
  elsif p_decided_ms is not null and p_decided_ms < 1000 then conf := conf * 0.3;
  end if;
  if not p_known then conf := conf * 0.3; end if;
  if ver_cnt >= 20 then conf := conf * 0.5; end if;

  res := case when p_winner is null then 'tie'::vote_result
              when p_winner = lo then 'a'::vote_result
              else 'b'::vote_result end;

  select exists (select 1 from gold_matchups g
                  where (g.winner_version = p_a and g.loser_version = p_b)
                     or (g.winner_version = p_b and g.loser_version = p_a)) into gold;

  update votes_pairwise set superseded = true
   where user_id = uid and a_version = lo and b_version = hi
     and dimension = p_dimension and conditions_id = 1 and not superseded;

  insert into votes_pairwise (user_id, a_version, b_version, dimension, result, decided_ms,
                              served_by, confidence, is_gold)
  values (uid, lo, hi, p_dimension, res, p_decided_ms, p_served_by, conf, gold)
  returning id into new_id;

  return jsonb_build_object('vote_id', new_id, 'confidence', conf)
         || public.pair_stats(p_a, p_b, p_dimension);
end $$;

-- Community split for a pair, oriented to the caller's (a, b) order.
create or replace function public.pair_stats(p_a bigint, p_b bigint, p_dimension public.dimension default 'overall')
returns jsonb language sql stable security definer set search_path = public as $$
  with v as (
    select result, (a_version = p_a) as a_first from votes_pairwise
     where a_version = least(p_a, p_b) and b_version = greatest(p_a, p_b)
       and dimension = p_dimension and status = 'counted' and not superseded
  )
  select jsonb_build_object(
    'a_wins', count(*) filter (where (result = 'a' and a_first) or (result = 'b' and not a_first)),
    'b_wins', count(*) filter (where (result = 'b' and a_first) or (result = 'a' and not a_first)),
    'ties',   count(*) filter (where result = 'tie'))
  from v;
$$;

-- Pick the next matchup: close ratings, high uncertainty, universes the voter knows.
-- About 1 in 15 signed-in matchups is a settled "gold" pair used to measure reliability.
create or replace function public.next_matchup(p_dimension public.dimension default 'overall')
returns table (a_version bigint, b_version bigint, served_by text)
language plpgsql volatile security definer set search_path = public as $$
declare
  uid     uuid := auth.uid();
  anchor  record;
  has_known boolean := false;
begin
  if uid is not null then
    select exists (select 1 from known_universes k where k.user_id = uid) into has_known;
    if random() < 1.0 / 15 then
      return query
        select case when random() < 0.5 then g.winner_version else g.loser_version end,
               case when random() < 0.5 then g.loser_version else g.winner_version end,
               'gold'::text
          from gold_matchups g
         where not exists (select 1 from votes_pairwise v
                            where v.user_id = uid
                              and v.a_version = least(g.winner_version, g.loser_version)
                              and v.b_version = greatest(g.winner_version, g.loser_version))
         order by random() limit 1;
      if found then return; end if;
    end if;
  end if;

  -- Anchor: weighted toward uncertain characters (wide range).
  select le.version_id, le.overall into anchor
    from leaderboard_entries le
    join characters c on c.id = le.character_id
   where c.is_combatant
     and (not has_known or c.universe_id in (select universe_id from known_universes where user_id = uid))
   order by random() * (1 + (le.overall_high - le.overall_low)) desc
   limit 1;
  if anchor is null then return; end if;

  return query
    select anchor.version_id, le.version_id, 'sampler'::text
      from leaderboard_entries le
      join characters c on c.id = le.character_id
     where c.is_combatant and le.version_id <> anchor.version_id
       and abs(le.overall - anchor.overall) < 15
       and (not has_known or c.universe_id in (select universe_id from known_universes where user_id = uid))
       and (uid is null or not exists (
             select 1 from votes_pairwise v
              where v.user_id = uid and v.created_at > now() - interval '30 days'
                and v.a_version = least(anchor.version_id, le.version_id)
                and v.b_version = greatest(anchor.version_id, le.version_id)))
     order by random() limit 1;
end $$;

create or replace function public.set_known_universes(p_ids bigint[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '28000'; end if;
  delete from known_universes where user_id = auth.uid();
  insert into known_universes (user_id, universe_id)
    select auth.uid(), u.id from universes u where u.id = any(p_ids);
end $$;

-- ───────────────────────── Rankings ─────────────────────────
-- p_items: [{"version_id": 1, "position": 0, "tier": "S"}, ...]
create or replace function public.save_ranking(
  p_id bigint, p_title text, p_kind public.ranking_kind,
  p_visibility public.visibility, p_items jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  rid bigint := p_id;
  slug text;
begin
  if uid is null then raise exception 'sign in to save rankings' using errcode = '28000'; end if;
  if jsonb_array_length(p_items) > 500 then raise exception 'too many items' using errcode = '22023'; end if;

  if rid is null then
    insert into rankings (user_id, title, kind, visibility)
    values (uid, p_title, p_kind, p_visibility) returning id into rid;
  else
    update rankings set title = p_title, kind = p_kind, visibility = p_visibility, updated_at = now()
     where id = rid and user_id = uid;
    if not found then raise exception 'ranking not found' using errcode = '42501'; end if;
  end if;

  delete from ranking_items where ranking_id = rid;
  insert into ranking_items (ranking_id, version_id, position, tier)
    select rid, (i->>'version_id')::bigint, (i->>'position')::int, nullif(i->>'tier','')
      from jsonb_array_elements(p_items) i
      join character_versions v on v.id = (i->>'version_id')::bigint
    on conflict do nothing;

  insert into ranking_revisions (ranking_id, items) values (rid, p_items);
  -- keep the latest 100 revisions per ranking
  delete from ranking_revisions where ranking_id = rid and id not in
    (select id from ranking_revisions where ranking_id = rid order by created_at desc, id desc limit 100);

  select share_slug into slug from rankings where id = rid;
  return jsonb_build_object('id', rid, 'share_slug', slug);
end $$;

-- Unlisted rankings are readable only by link; this is the only way to read them.
create or replace function public.get_ranking_by_slug(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id, 'title', r.title, 'kind', r.kind, 'visibility', r.visibility,
    'share_slug', r.share_slug, 'updated_at', r.updated_at, 'is_owner', r.user_id = auth.uid(),
    'author', (select handle from profiles where user_id = r.user_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object('version_id', i.version_id,
                       'position', i.position, 'tier', i.tier) order by i.position)
                       from ranking_items i where i.ranking_id = r.id), '[]'))
  from rankings r
  where r.share_slug = p_slug and (r.visibility <> 'private' or r.user_id = auth.uid());
$$;

-- ───────────────────────── Evidence review ─────────────────────────
create or replace function public.review_feat(p_id bigint, p_approve boolean,
                                              p_value_index numeric default null, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_moderator() then raise exception 'moderators only' using errcode = '42501'; end if;
  if p_approve and p_value_index is null then
    raise exception 'an approved feat needs a Power Index value' using errcode = '22023';
  end if;
  update feats set status = case when p_approve then 'approved'::evidence_status else 'rejected'::evidence_status end,
                   value_index = coalesce(p_value_index, value_index),
                   reviewed_by = auth.uid(), review_note = p_note
   where id = p_id and status = 'pending';
  if not found then raise exception 'feat not found or already reviewed' using errcode = '22023'; end if;
  insert into moderation_actions (moderator_id, action, target_type, target_id, reason)
  values (auth.uid(), case when p_approve then 'approve_feat' else 'reject_feat' end, 'feat', p_id::text, p_note);
end $$;

create or replace function public.resolve_brigade_alert(p_id bigint, p_confirm boolean)
returns void language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if not is_moderator() then raise exception 'moderators only' using errcode = '42501'; end if;
  select * into a from brigade_alerts where id = p_id and status = 'open';
  if a is null then raise exception 'alert not found' using errcode = '22023'; end if;
  update brigade_alerts set status = case when p_confirm then 'confirmed' else 'cleared' end where id = p_id;
  -- Confirmed: quarantined votes stay out. Cleared: they are counted again.
  if not p_confirm then
    update votes_pairwise set status = 'counted'
     where status = 'quarantined' and (created_at at time zone 'utc')::date = a.day
       and (a_version = a.version_id or b_version = a.version_id);
  end if;
  insert into moderation_actions (moderator_id, action, target_type, target_id)
  values (auth.uid(), case when p_confirm then 'confirm_brigade' else 'clear_brigade' end, 'brigade_alert', p_id::text);
end $$;

-- Privacy: everything we hold about the caller (NZ Privacy Act 2020 / GDPR access request).
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'profile',  (select to_jsonb(p) from profiles p where p.user_id = auth.uid()),
    'votes',    coalesce((select jsonb_agg(to_jsonb(v)) from votes_pairwise v where v.user_id = auth.uid()), '[]'),
    'rankings', coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('items',
                  (select jsonb_agg(to_jsonb(i)) from ranking_items i where i.ranking_id = r.id)))
                  from rankings r where r.user_id = auth.uid()), '[]'),
    'feats',    coalesce((select jsonb_agg(to_jsonb(f)) from feats f where f.submitted_by = auth.uid()), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from comments c where c.user_id = auth.uid()), '[]'));
$$;

-- ───────────────────────── Row level security ─────────────────────────
alter table public.universes            enable row level security;
alter table public.characters           enable row level security;
alter table public.character_versions   enable row level security;
alter table public.abilities            enable row level security;
alter table public.feats                enable row level security;
alter table public.dimension_scores     enable row level security;
alter table public.rating_runs          enable row level security;
alter table public.score_history        enable row level security;
alter table public.leaderboard_entries  enable row level security;
alter table public.profiles             enable row level security;
alter table public.voter_reputation     enable row level security;
alter table public.known_universes      enable row level security;
alter table public.matchup_conditions   enable row level security;
alter table public.gold_matchups        enable row level security;
alter table public.votes_pairwise       enable row level security;
alter table public.rankings             enable row level security;
alter table public.ranking_items        enable row level security;
alter table public.ranking_revisions    enable row level security;
alter table public.comments             enable row level security;
alter table public.reports              enable row level security;
alter table public.moderation_actions   enable row level security;
alter table public.brigade_alerts       enable row level security;
alter table public.external_signals     enable row level security;

-- Public read
create policy read_all on public.universes           for select using (true);
create policy read_all on public.characters          for select using (true);
create policy read_all on public.character_versions  for select using (true);
create policy read_all on public.abilities           for select using (true);
create policy read_all on public.dimension_scores    for select using (true);
create policy read_all on public.rating_runs         for select using (true);
create policy read_all on public.score_history       for select using (true);
create policy read_all on public.leaderboard_entries for select using (true);
create policy read_all on public.matchup_conditions  for select using (true);
create policy read_all on public.external_signals    for select using (true);
-- gold_matchups: no policy = invisible to clients (they would reveal the answer key)

-- Feats: approved are public; own pending visible to submitter; moderators see all.
create policy read_feats on public.feats for select
  using (status = 'approved' or submitted_by = auth.uid() or public.is_moderator());
create policy submit_feat on public.feats for insert to authenticated
  with check (submitted_by = auth.uid() and status = 'pending' and reviewed_by is null and value_index is null);

-- Own rows only
create policy own_profile    on public.profiles         for select using (user_id = auth.uid());
create policy own_handle     on public.profiles         for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_reputation on public.voter_reputation for select using (user_id = auth.uid());
create policy own_known      on public.known_universes  for select using (user_id = auth.uid());
create policy own_votes      on public.votes_pairwise   for select using (user_id = auth.uid());

-- Rankings: public ones listed; own always; unlisted only through get_ranking_by_slug().
create policy read_rankings on public.rankings for select
  using (visibility = 'public' or user_id = auth.uid());
create policy delete_own_ranking on public.rankings for delete to authenticated using (user_id = auth.uid());
create policy read_ranking_items on public.ranking_items for select
  using (exists (select 1 from public.rankings r where r.id = ranking_id
                  and (r.visibility = 'public' or r.user_id = auth.uid())));
create policy read_own_revisions on public.ranking_revisions for select
  using (exists (select 1 from public.rankings r where r.id = ranking_id and r.user_id = auth.uid()));

-- Comments and reports
create policy read_comments on public.comments for select using (status = 'visible' or public.is_moderator());
create policy write_comment on public.comments for insert to authenticated
  with check (user_id = auth.uid() and status = 'visible');
create policy delete_own_comment on public.comments for delete to authenticated using (user_id = auth.uid());
create policy hide_comment on public.comments for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());
create policy file_report on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open');
create policy mod_reports on public.reports for select using (public.is_moderator());
create policy mod_update_reports on public.reports for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());
create policy mod_actions on public.moderation_actions for select using (public.is_moderator());
create policy mod_alerts on public.brigade_alerts for select using (public.is_moderator());

-- ───────────────────────── Grants ─────────────────────────
-- Supabase grants anon/authenticated full table privileges by default. Strip them back to reads,
-- then grant only the writes the policies above are meant to allow.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert on public.feats, public.comments, public.reports to authenticated;
grant update (handle) on public.profiles to authenticated;
grant update (status) on public.comments, public.reports to authenticated;
grant delete on public.rankings, public.comments to authenticated;
revoke select on public.gold_matchups from anon, authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant execute on function public.cast_vote(bigint,bigint,bigint,public.dimension,int,text,boolean) to authenticated;
grant execute on function public.next_matchup(public.dimension)        to anon, authenticated;
grant execute on function public.pair_stats(bigint,bigint,public.dimension) to anon, authenticated;
grant execute on function public.set_known_universes(bigint[])          to authenticated;
grant execute on function public.save_ranking(bigint,text,public.ranking_kind,public.visibility,jsonb) to authenticated;
grant execute on function public.get_ranking_by_slug(text)              to anon, authenticated;
grant execute on function public.review_feat(bigint,boolean,numeric,text) to authenticated;
grant execute on function public.resolve_brigade_alert(bigint,boolean)  to authenticated;
grant execute on function public.export_my_data()                       to authenticated;
grant execute on function public.is_moderator()                         to anon, authenticated;

-- Partitions do not inherit the parent's row level security, so each one is locked down:
-- clients only ever reach votes through votes_pairwise (RLS: own rows) and the RPCs.
create or replace function public.create_vote_partition(month date)
returns void language plpgsql security definer set search_path = public as $$
declare
  start_d date := date_trunc('month', month);
  end_d   date := (date_trunc('month', month) + interval '1 month')::date;
  name    text := format('votes_pairwise_%s', to_char(start_d, 'YYYY_MM'));
begin
  execute format('create table if not exists public.%I partition of public.votes_pairwise for values from (%L) to (%L)',
                 name, start_d, end_d);
  execute format('alter table public.%I enable row level security', name);
  execute format('revoke all on public.%I from anon, authenticated', name);
end $$;
revoke all on function public.create_vote_partition(date) from public, anon, authenticated;
alter table public.votes_pairwise_default enable row level security;
revoke all on public.votes_pairwise_default from anon, authenticated;

-- Monthly vote partitions: this month and next now; the rating worker keeps one month ahead.
select public.create_vote_partition(now()::date);
select public.create_vote_partition((now() + interval '1 month')::date);
