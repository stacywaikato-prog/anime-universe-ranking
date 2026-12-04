-- Contact form: copyright takedowns, bug reports and other messages to the site's moderators.
-- Rows are written only by the server (service role) after its own checks; moderators read them.

create table if not exists public.contact_requests (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('takedown', 'bug', 'other')),
  name        text check (char_length(name) <= 100),
  email       text not null check (char_length(email) between 3 and 200),
  message     text not null check (char_length(message) between 10 and 4000),
  page_url    text check (char_length(page_url) <= 500),
  sender_hash text not null,                      -- salted hash of the sender's IP, for rate limiting only
  status      text not null default 'open' check (status in ('open', 'done'))
);
create index if not exists contact_requests_open_idx on public.contact_requests (status, created_at);
create index if not exists contact_requests_sender_idx on public.contact_requests (sender_hash, created_at);

alter table public.contact_requests enable row level security;
create policy mod_read_contact on public.contact_requests for select using ((select public.is_moderator()));
revoke insert, update, delete, truncate on public.contact_requests from anon, authenticated;

-- Called by /api/contact with the service key. Returns the new id.
create or replace function public.submit_contact(
  p_kind text, p_name text, p_email text, p_message text, p_page_url text, p_sender_hash text)
returns bigint language plpgsql security definer set search_path = public as $$
declare new_id bigint;
begin
  if (select count(*) from contact_requests where sender_hash = p_sender_hash and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'You can send 3 messages an hour. Try again later.' using errcode = '54000';
  end if;
  if (select count(*) from contact_requests where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'The contact form is busy. Try again in an hour.' using errcode = '54000';
  end if;
  insert into contact_requests (kind, name, email, message, page_url, sender_hash)
  values (p_kind, nullif(btrim(p_name), ''), btrim(p_email), btrim(p_message), nullif(btrim(p_page_url), ''), p_sender_hash)
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.set_contact_status(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'not allowed' using errcode = '42501'; end if;
  update contact_requests set status = p_status where id = p_id;
  insert into moderation_actions (moderator_id, action, target_type, target_id, reason)
  values (auth.uid(), 'contact_' || p_status, 'contact_request', p_id::text, null);
end $$;

revoke execute on function public.submit_contact(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_contact(text, text, text, text, text, text) to service_role;
revoke execute on function public.set_contact_status(bigint, text) from public, anon;
grant execute on function public.set_contact_status(bigint, text) to authenticated;
