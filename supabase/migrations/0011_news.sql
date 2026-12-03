-- 0011: anime and manga news, gathered from publishers' RSS feeds by the hourly worker.
-- We store the headline, a short excerpt and the link only; readers go to the publisher for the story.
create table if not exists public.news_items (
  id            bigint generated always as identity primary key,
  url           text not null unique check (url ~ '^https?://'),
  title         text not null check (char_length(title) between 1 and 300),
  summary       text check (char_length(summary) <= 400),
  source        text not null,
  published_at  timestamptz not null,
  fetched_at    timestamptz not null default now(),
  universe_ids  bigint[] not null default '{}',
  character_ids bigint[] not null default '{}'
);
create index if not exists news_items_recent_idx on public.news_items (published_at desc);
create index if not exists news_items_universes_idx on public.news_items using gin (universe_ids);
create index if not exists news_items_characters_idx on public.news_items using gin (character_ids);

alter table public.news_items enable row level security;
create policy read_news on public.news_items for select using (true);
revoke insert, update, delete, truncate on public.news_items from anon, authenticated;
