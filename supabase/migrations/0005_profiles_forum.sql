-- 0005: public profiles (name, avatar, bio, favourite series), vote stats, and a forum.
-- Pattern as before: tables are read-only to clients; every write goes through a
-- security-definer function that checks the caller, validates input and rate-limits.

-- ───────────────────────── Profiles ─────────────────────────
alter table public.profiles
  add column if not exists display_name text check (char_length(display_name) between 1 and 40),
  add column if not exists avatar_url   text check (avatar_url ~ '^https://'),
  add column if not exists bio          text check (char_length(bio) <= 300),
  add column if not exists favourites   jsonb not null default '{}'::jsonb;

-- A readable default handle from the sign-in name: "Stacy W" -> stacy_w_3f9a1c
create or replace function public.default_handle(p_name text, p_id uuid)
returns text language sql immutable as $$
  select coalesce(nullif(left(trim(both '_' from lower(regexp_replace(coalesce(p_name, ''), '[^a-zA-Z0-9]+', '_', 'g'))), 16), ''), 'fighter')
         || '_' || substr(md5(p_id::text), 1, 6)
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nm   text  := coalesce(meta->>'full_name', meta->>'name', meta->>'user_name', meta->>'preferred_username');
  av   text  := coalesce(meta->>'avatar_url', meta->>'picture');
  h    text  := default_handle(nm, new.id);
begin
  if char_length(h) < 3 then h := 'fighter_' || substr(md5(new.id::text), 1, 6); end if;
  insert into profiles (user_id, handle, display_name, avatar_url)
  values (new.id, h, nullif(left(nm, 40), ''), case when av like 'https://%' then av end)
  on conflict (user_id) do nothing;
  insert into voter_reputation (user_id, universe_id) values (new.id, null) on conflict do nothing;
  return new;
end $$;

-- Backfill accounts made before this migration.
update public.profiles p
   set display_name = coalesce(p.display_name, nullif(left(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'), 40), '')),
       avatar_url   = coalesce(p.avatar_url, case when coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture') like 'https://%'
                                                  then coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture') end),
       handle       = coalesce(p.handle, public.default_handle(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'), p.user_id))
  from auth.users u
 where u.id = p.user_id;

-- Edit your own profile. Favourites: {anime:[], manga:[], manhwa:[], manhua:[]}, up to 10 titles each.
create or replace function public.update_profile(p_handle text, p_display_name text, p_bio text, p_favourites jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  kind text;
  favs jsonb := '{}'::jsonb;
  list jsonb;
begin
  if uid is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if p_handle !~ '^[a-zA-Z0-9_]{3,24}$' then raise exception 'Handle must be 3–24 letters, numbers or _' using errcode = '22023'; end if;
  if char_length(coalesce(p_bio, '')) > 300 then raise exception 'Bio is limited to 300 characters' using errcode = '22023'; end if;
  foreach kind in array array['anime', 'manga', 'manhwa', 'manhua'] loop
    -- trimmed, de-duplicated (case-insensitive), in the order the user gave
    select coalesce(jsonb_agg(t order by ord), '[]'::jsonb) into list
      from (select distinct on (lower(btrim(x))) left(btrim(x), 80) as t, ord
              from jsonb_array_elements_text(coalesce(p_favourites->kind, '[]'::jsonb)) with ordinality as e(x, ord)
             where btrim(x) <> ''
             order by lower(btrim(x)), ord) s;
    if jsonb_array_length(list) > 10 then raise exception 'Up to 10 % titles', kind using errcode = '22023'; end if;
    favs := favs || jsonb_build_object(kind, list);
  end loop;
  update profiles
     set handle = p_handle,
         display_name = nullif(left(btrim(coalesce(p_display_name, '')), 40), ''),
         bio = nullif(btrim(coalesce(p_bio, '')), ''),
         favourites = favs
   where user_id = uid;
end $$;

-- Public profile by handle. Vote detail (recent votes) only for the owner.
create or replace function public.get_profile(p_handle text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  p   profiles;
  own boolean;
  res jsonb;
begin
  select * into p from profiles where lower(handle) = lower(p_handle);
  if not found then return null; end if;
  own := p.user_id = auth.uid();
  select jsonb_build_object(
    'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url, 'bio', p.bio,
    'favourites', p.favourites, 'role', p.role, 'joined', p.created_at, 'is_owner', own,
    'votes', (select count(*) from votes_pairwise v where v.user_id = p.user_id and not v.superseded),
    'ties',  (select count(*) from votes_pairwise v where v.user_id = p.user_id and not v.superseded and v.result = 'tie'),
    'posts', (select count(*) from forum_posts f where f.user_id = p.user_id and f.status = 'visible')
           + (select count(*) from forum_threads t where t.user_id = p.user_id and t.status = 'visible'),
    'top_picks', coalesce((
      select jsonb_agg(x order by x.wins desc, x.name)
        from (select c.slug, c.name, c.image_url, u.name as universe, count(*) as wins
                from votes_pairwise v
                join character_versions cv on cv.id = case v.result when 'a' then v.a_version else v.b_version end
                join characters c on c.id = cv.character_id
                join universes u on u.id = c.universe_id
               where v.user_id = p.user_id and not v.superseded and v.result in ('a', 'b')
               group by c.slug, c.name, c.image_url, u.name
               order by count(*) desc, c.name
               limit 6) x), '[]'::jsonb),
    'recent', case when own then coalesce((
      select jsonb_agg(r order by r.at desc)
        from (select v.created_at as at, v.result::text as result,
                     ca.name as a_name, ca.slug as a_slug, cb.name as b_name, cb.slug as b_slug
                from votes_pairwise v
                join character_versions va on va.id = v.a_version join characters ca on ca.id = va.character_id
                join character_versions vb on vb.id = v.b_version join characters cb on cb.id = vb.character_id
               where v.user_id = p.user_id and not v.superseded
               order by v.created_at desc limit 10) r), '[]'::jsonb) end
  ) into res;
  return res;
end $$;

-- ───────────────────────── Forum ─────────────────────────
create table if not exists public.forum_threads (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  category     text not null check (category in ('general', 'matchups', 'rankings', 'recommendations', 'site')),
  title        text not null check (char_length(title) between 3 and 120),
  body         text not null check (char_length(body) between 1 and 5000),
  status       text not null default 'visible' check (status in ('visible', 'hidden', 'deleted')),
  locked       boolean not null default false,
  pinned       boolean not null default false,
  reply_count  int not null default 0,
  created_at   timestamptz not null default now(),
  last_post_at timestamptz not null default now()
);
create index if not exists forum_threads_list_idx on public.forum_threads (status, category, pinned desc, last_post_at desc);
create index if not exists forum_threads_user_idx on public.forum_threads (user_id, created_at);

create table if not exists public.forum_posts (
  id         bigint generated always as identity primary key,
  thread_id  bigint not null references public.forum_threads(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 5000),
  status     text not null default 'visible' check (status in ('visible', 'hidden', 'deleted')),
  created_at timestamptz not null default now()
);
create index if not exists forum_posts_thread_idx on public.forum_posts (thread_id, created_at);
create index if not exists forum_posts_user_idx on public.forum_posts (user_id, created_at);

alter table public.forum_threads enable row level security;
alter table public.forum_posts enable row level security;
create policy read_threads on public.forum_threads for select
  using (status = 'visible' or user_id = (select auth.uid()) or (select public.is_moderator()));
create policy read_posts on public.forum_posts for select
  using (status = 'visible' or user_id = (select auth.uid()) or (select public.is_moderator()));
revoke insert, update, delete, truncate on public.forum_threads, public.forum_posts from anon, authenticated;

create or replace function public.author_json(p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('handle', handle, 'display_name', display_name, 'avatar_url', avatar_url, 'role', role)
    from profiles where user_id = p_uid
$$;

create or replace function public.forum_create_thread(p_category text, p_title text, p_body text)
returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_id bigint;
begin
  if uid is null then raise exception 'sign in to post' using errcode = '28000'; end if;
  if (select strikes from profiles where user_id = uid) >= 3 then raise exception 'posting is disabled on this account' using errcode = '42501'; end if;
  if (select count(*) from forum_threads where user_id = uid and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You can start 5 threads a day. Try again tomorrow.' using errcode = '54000';
  end if;
  insert into forum_threads (user_id, category, title, body)
  values (uid, p_category, btrim(p_title), btrim(p_body)) returning id into new_id;
  return new_id;
end $$;

create or replace function public.forum_reply(p_thread bigint, p_body text)
returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t forum_threads; new_id bigint;
begin
  if uid is null then raise exception 'sign in to reply' using errcode = '28000'; end if;
  if (select strikes from profiles where user_id = uid) >= 3 then raise exception 'posting is disabled on this account' using errcode = '42501'; end if;
  select * into t from forum_threads where id = p_thread for update;
  if not found or t.status <> 'visible' then raise exception 'thread not found' using errcode = 'P0002'; end if;
  if t.locked then raise exception 'This thread is locked' using errcode = '42501'; end if;
  if (select count(*) from forum_posts where user_id = uid and created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'Slow down: up to 10 replies every 10 minutes.' using errcode = '54000';
  end if;
  insert into forum_posts (thread_id, user_id, body) values (p_thread, uid, btrim(p_body)) returning id into new_id;
  update forum_threads set reply_count = reply_count + 1, last_post_at = now() where id = p_thread;
  return new_id;
end $$;

-- Authors delete their own; moderators hide or restore anything, and can lock or pin threads.
create or replace function public.forum_set_status(p_kind text, p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); owner uuid; mod boolean := public.is_moderator();
begin
  if uid is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if p_kind not in ('thread', 'post') or p_status not in ('visible', 'hidden', 'deleted') then
    raise exception 'bad request' using errcode = '22023';
  end if;
  if p_kind = 'thread' then select user_id into owner from forum_threads where id = p_id;
  else select user_id into owner from forum_posts where id = p_id; end if;
  if owner is null then raise exception 'not found' using errcode = 'P0002'; end if;
  if not mod and not (owner = uid and p_status = 'deleted') then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_kind = 'thread' then update forum_threads set status = p_status where id = p_id;
  else
    update forum_posts set status = p_status where id = p_id;
    update forum_threads t set reply_count = (select count(*) from forum_posts where thread_id = t.id and status = 'visible')
     where t.id = (select thread_id from forum_posts where id = p_id);
  end if;
  if mod and owner <> uid then
    insert into moderation_actions (moderator_id, action, target_type, target_id, reason)
    values (uid, 'forum_' || p_status, 'forum_' || p_kind, p_id::text, null);
  end if;
end $$;

create or replace function public.forum_set_flags(p_thread bigint, p_locked boolean, p_pinned boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'not allowed' using errcode = '42501'; end if;
  update forum_threads set locked = p_locked, pinned = p_pinned where id = p_thread;
end $$;

create or replace function public.forum_list(p_category text default null, p_limit int default 30, p_offset int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select t.id, t.category, t.title, left(t.body, 200) as excerpt, t.reply_count, t.locked, t.pinned,
           t.created_at, t.last_post_at, public.author_json(t.user_id) as author
      from forum_threads t
     where t.status = 'visible' and (p_category is null or t.category = p_category)
     order by t.pinned desc, t.last_post_at desc
     limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)) x
$$;

create or replace function public.forum_thread(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t forum_threads; mod boolean := public.is_moderator();
begin
  select * into t from forum_threads where id = p_id;
  if not found or (t.status <> 'visible' and not mod) then return null; end if;
  return jsonb_build_object(
    'id', t.id, 'category', t.category, 'title', t.title, 'body', t.body, 'locked', t.locked, 'pinned', t.pinned,
    'status', t.status, 'created_at', t.created_at, 'author', public.author_json(t.user_id),
    'is_mine', t.user_id = auth.uid(), 'can_moderate', mod,
    'posts', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'body', case when p.status = 'visible' or mod then p.body end, 'status', p.status,
        'created_at', p.created_at, 'author', public.author_json(p.user_id), 'is_mine', p.user_id = auth.uid())
        order by p.created_at)
      from forum_posts p where p.thread_id = t.id and (p.status <> 'deleted' or mod)), '[]'::jsonb));
end $$;

-- Recent forum activity by one user, for their profile.
create or replace function public.forum_by_user(p_handle text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select t.id, t.title, t.category, t.reply_count, t.created_at
      from forum_threads t join profiles p on p.user_id = t.user_id
     where lower(p.handle) = lower(p_handle) and t.status = 'visible'
     order by t.created_at desc limit 5) x
$$;

-- Reports can now point at forum content too (reports.target_type is free text; the moderate page lists them).

-- ───────────────────────── Grants ─────────────────────────
-- Default privileges can still hand new functions to everyone, so revoke explicitly, then grant.
revoke execute on function public.default_handle(text, uuid), public.author_json(uuid), public.handle_new_user(),
  public.update_profile(text, text, text, jsonb), public.get_profile(text),
  public.forum_create_thread(text, text, text), public.forum_reply(bigint, text),
  public.forum_set_status(text, bigint, text), public.forum_set_flags(bigint, boolean, boolean),
  public.forum_list(text, int, int), public.forum_thread(bigint), public.forum_by_user(text)
  from public, anon, authenticated;
grant execute on function public.update_profile(text, text, text, jsonb)      to authenticated;
grant execute on function public.get_profile(text)                            to anon, authenticated;
grant execute on function public.forum_create_thread(text, text, text)        to authenticated;
grant execute on function public.forum_reply(bigint, text)                    to authenticated;
grant execute on function public.forum_set_status(text, bigint, text)         to authenticated;
grant execute on function public.forum_set_flags(bigint, boolean, boolean)    to authenticated;
grant execute on function public.forum_list(text, int, int)                   to anon, authenticated;
grant execute on function public.forum_thread(bigint)                         to anon, authenticated;
grant execute on function public.forum_by_user(text)                          to anon, authenticated;
alter function public.default_handle(text, uuid) set search_path = public;

-- Data export now includes forum threads and posts.
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'profile',  (select to_jsonb(p) from profiles p where p.user_id = auth.uid()),
    'votes',    coalesce((select jsonb_agg(to_jsonb(v)) from votes_pairwise v where v.user_id = auth.uid()), '[]'),
    'rankings', coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('items',
                  (select jsonb_agg(to_jsonb(i)) from ranking_items i where i.ranking_id = r.id)))
                  from rankings r where r.user_id = auth.uid()), '[]'),
    'feats',    coalesce((select jsonb_agg(to_jsonb(f)) from feats f where f.submitted_by = auth.uid()), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from comments c where c.user_id = auth.uid()), '[]'),
    'forum_threads', coalesce((select jsonb_agg(to_jsonb(t)) from forum_threads t where t.user_id = auth.uid()), '[]'),
    'forum_posts',   coalesce((select jsonb_agg(to_jsonb(p)) from forum_posts p where p.user_id = auth.uid()), '[]'));
$$;
