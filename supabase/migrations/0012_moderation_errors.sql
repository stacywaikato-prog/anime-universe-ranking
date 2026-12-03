-- 0012: automatic moderation for the forum, strikes, and error logging for alerts.
--
-- Automod (runs on every new thread and reply):
--   * blocked words (slurs) are refused, with a message saying why
--   * accounts younger than 3 days can't post links (stops most spam bots)
--   * 3 reports from different people hide a post until a moderator looks at it
-- Strikes: a moderator hiding someone's post gives them a strike; restoring it takes one away.
-- At 3 strikes posting is switched off (already enforced in forum_create_thread / forum_reply).

-- ───────────────────────── Blocked words ─────────────────────────
create table if not exists public.blocked_terms (
  term     text primary key check (term = lower(term) and char_length(term) between 2 and 40),
  added_at timestamptz not null default now()
);
alter table public.blocked_terms enable row level security;
create policy mod_read_terms on public.blocked_terms for select using ((select public.is_moderator()));
revoke insert, update, delete, truncate on public.blocked_terms from anon, authenticated;

-- A starting list of slurs. Moderators add or remove words on the Moderate page.
insert into public.blocked_terms (term) values
  ('nigger'), ('nigga'), ('niggers'), ('faggot'), ('faggots'), ('kike'), ('chink'), ('spic'), ('tranny'), ('retard'), ('retards')
on conflict do nothing;

-- The first blocked word found in a text (whole words, any case), or null.
create or replace function public.blocked_word_in(p_text text)
returns text language sql stable security definer set search_path = public as $$
  select term from blocked_terms where p_text ~* ('\m' || term || '\M') limit 1
$$;

create or replace function public.automod_check(p_uid uuid, p_text text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if public.blocked_word_in(p_text) is not null then
    raise exception 'Your post contains a word that isn''t allowed here. Check the forum rules and try again.' using errcode = '22023';
  end if;
  if p_text ~* '(https?://|www\.)'
     and (select created_at from profiles where user_id = p_uid) > now() - interval '3 days' then
    raise exception 'New accounts can post links after 3 days. This helps keep spam out.' using errcode = '22023';
  end if;
end $$;

create or replace function public.add_blocked_term(p_term text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into blocked_terms (term) values (lower(btrim(p_term))) on conflict do nothing;
end $$;

create or replace function public.remove_blocked_term(p_term text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from blocked_terms where term = lower(btrim(p_term));
end $$;

-- ───────────────────────── Forum writes, now with automod ─────────────────────────
create or replace function public.forum_create_thread(p_category text, p_title text, p_body text)
returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_id bigint;
begin
  if uid is null then raise exception 'sign in to post' using errcode = '28000'; end if;
  if (select strikes from profiles where user_id = uid) >= 3 then raise exception 'Posting is switched off on this account after 3 strikes.' using errcode = '42501'; end if;
  if (select count(*) from forum_threads where user_id = uid and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You can start 5 threads a day. Try again tomorrow.' using errcode = '54000';
  end if;
  perform public.automod_check(uid, coalesce(p_title, '') || ' ' || coalesce(p_body, ''));
  insert into forum_threads (user_id, category, title, body)
  values (uid, p_category, btrim(p_title), btrim(p_body)) returning id into new_id;
  return new_id;
end $$;

create or replace function public.forum_reply(p_thread bigint, p_body text)
returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t forum_threads; new_id bigint;
begin
  if uid is null then raise exception 'sign in to reply' using errcode = '28000'; end if;
  if (select strikes from profiles where user_id = uid) >= 3 then raise exception 'Posting is switched off on this account after 3 strikes.' using errcode = '42501'; end if;
  select * into t from forum_threads where id = p_thread for update;
  if not found or t.status <> 'visible' then raise exception 'thread not found' using errcode = 'P0002'; end if;
  if t.locked then raise exception 'This thread is locked' using errcode = '42501'; end if;
  if (select count(*) from forum_posts where user_id = uid and created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'Slow down: up to 10 replies every 10 minutes.' using errcode = '54000';
  end if;
  perform public.automod_check(uid, coalesce(p_body, ''));
  insert into forum_posts (thread_id, user_id, body) values (p_thread, uid, btrim(p_body)) returning id into new_id;
  update forum_threads set reply_count = reply_count + 1, last_post_at = now() where id = p_thread;
  return new_id;
end $$;

-- Moderator hide = strike; restore = strike removed. Authors deleting their own posts: no strike.
create or replace function public.forum_set_status(p_kind text, p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); owner uuid; old_status text; mod boolean := public.is_moderator();
begin
  if uid is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if p_kind not in ('thread', 'post') or p_status not in ('visible', 'hidden', 'deleted') then
    raise exception 'bad request' using errcode = '22023';
  end if;
  if p_kind = 'thread' then select user_id, status into owner, old_status from forum_threads where id = p_id;
  else select user_id, status into owner, old_status from forum_posts where id = p_id; end if;
  if owner is null then raise exception 'not found' using errcode = 'P0002'; end if;
  if not mod and not (owner = uid and p_status = 'deleted') then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_kind = 'thread' then update forum_threads set status = p_status where id = p_id;
  else
    update forum_posts set status = p_status where id = p_id;
    update forum_threads t set reply_count = (select count(*) from forum_posts where thread_id = t.id and status = 'visible')
     where t.id = (select thread_id from forum_posts where id = p_id);
  end if;
  if mod and owner <> uid then
    if p_status = 'hidden' and old_status <> 'hidden' then
      update profiles set strikes = strikes + 1 where user_id = owner;
    elsif p_status = 'visible' and old_status = 'hidden' then
      update profiles set strikes = greatest(strikes - 1, 0) where user_id = owner;
    end if;
    update reports set status = 'actioned' where target_type = 'forum_' || p_kind and target_id = p_id::text and status = 'open';
    insert into moderation_actions (moderator_id, action, target_type, target_id, reason)
    values (uid, 'forum_' || p_status, 'forum_' || p_kind, p_id::text, null);
  end if;
end $$;

-- ───────────────────────── 3 reports = hidden for review ─────────────────────────
create or replace function public.auto_hide_reported()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.target_type not in ('forum_thread', 'forum_post') or new.target_id !~ '^\d+$' then return new; end if;
  select count(distinct reporter_id) into n from reports
   where target_type = new.target_type and target_id = new.target_id and status = 'open';
  if n >= 3 then
    if new.target_type = 'forum_thread' then
      update forum_threads set status = 'hidden' where id = new.target_id::bigint and status = 'visible';
    else
      update forum_posts set status = 'hidden' where id = new.target_id::bigint and status = 'visible';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists on_report_auto_hide on public.reports;
create trigger on_report_auto_hide after insert on public.reports for each row execute function public.auto_hide_reported();

-- ───────────────────────── Errors, for alerts ─────────────────────────
create table if not exists public.error_events (
  fingerprint text primary key,
  source      text not null check (source in ('server', 'browser', 'worker')),
  message     text not null,
  detail      text,
  url         text,
  count       int not null default 1,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  alerted_at  timestamptz
);
create index if not exists error_events_recent_idx on public.error_events (last_seen desc);
alter table public.error_events enable row level security;
create policy mod_read_errors on public.error_events for select using ((select public.is_moderator()));
revoke all on public.error_events from anon, authenticated;

-- Record an error; returns true when an alert should go out (first time, or not alerted in the last hour).
create or replace function public.log_error(p_fp text, p_source text, p_message text, p_detail text, p_url text)
returns boolean language plpgsql security definer set search_path = public as $$
declare should_alert boolean;
begin
  insert into error_events (fingerprint, source, message, detail, url)
  values (left(p_fp, 64), p_source, left(p_message, 500), left(p_detail, 4000), left(p_url, 500))
  on conflict (fingerprint) do update set count = error_events.count + 1, last_seen = now(),
    url = coalesce(excluded.url, error_events.url);
  update error_events set alerted_at = now()
   where fingerprint = left(p_fp, 64) and (alerted_at is null or alerted_at < now() - interval '1 hour')
  returning true into should_alert;
  -- keep the table small
  delete from error_events where last_seen < now() - interval '30 days';
  return coalesce(should_alert, false);
end $$;

revoke execute on function public.blocked_word_in(text), public.automod_check(uuid, text), public.add_blocked_term(text),
  public.remove_blocked_term(text), public.forum_create_thread(text, text, text), public.forum_reply(bigint, text),
  public.forum_set_status(text, bigint, text), public.auto_hide_reported(), public.log_error(text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.forum_create_thread(text, text, text) to authenticated;
grant execute on function public.forum_reply(bigint, text)             to authenticated;
grant execute on function public.forum_set_status(text, bigint, text)  to authenticated;
grant execute on function public.add_blocked_term(text)                to authenticated;
grant execute on function public.remove_blocked_term(text)             to authenticated;
-- log_error: only the website's server (service role) calls it.
