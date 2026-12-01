-- 0006: use any character's art as your profile picture (instead of your Google/Discord photo).
alter table public.profiles
  add column if not exists avatar_character_id bigint references public.characters(id) on delete set null;
create index if not exists profiles_avatar_character_idx on public.profiles (avatar_character_id);

-- The picture shown for a person: chosen character art, else their sign-in photo.
create or replace function public.effective_avatar(p_uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(c.image_url, p.avatar_url)
    from profiles p left join characters c on c.id = p.avatar_character_id
   where p.user_id = p_uid
$$;

create or replace function public.set_avatar(p_character_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if p_character_id is not null and not exists (select 1 from characters where id = p_character_id and image_url is not null) then
    raise exception 'unknown character' using errcode = '22023';
  end if;
  update profiles set avatar_character_id = p_character_id where user_id = auth.uid();
end $$;

create or replace function public.author_json(p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('handle', handle, 'display_name', display_name,
                            'avatar_url', public.effective_avatar(p_uid), 'role', role)
    from profiles where user_id = p_uid
$$;

-- get_profile: return the effective avatar, plus what the owner needs to edit it.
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
    'handle', p.handle, 'display_name', p.display_name, 'avatar_url', public.effective_avatar(p.user_id), 'bio', p.bio,
    'favourites', p.favourites, 'role', p.role, 'joined', p.created_at, 'is_owner', own,
    'avatar_character_id', case when own then p.avatar_character_id end,
    'signin_avatar_url', case when own then p.avatar_url end,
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

revoke execute on function public.effective_avatar(uuid), public.set_avatar(bigint), public.author_json(uuid), public.get_profile(text)
  from public, anon, authenticated;
grant execute on function public.set_avatar(bigint)  to authenticated;
grant execute on function public.get_profile(text)   to anon, authenticated;
