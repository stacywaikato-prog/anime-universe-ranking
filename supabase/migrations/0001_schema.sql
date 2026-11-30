-- Anime Power Index: core schema
-- Runs on Supabase Postgres (auth schema, auth.uid(), roles anon/authenticated/service_role).

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────── Canon ─────────────────────────
create table public.universes (
  id            bigint generated always as identity primary key,
  slug          text not null unique,
  name          text not null,
  cosmology     text not null default 'single universe',
  anilist_media text
);

create table public.characters (
  id             bigint generated always as identity primary key,
  universe_id    bigint not null references public.universes(id) on delete cascade,
  slug           text not null unique,
  name           text not null,
  aliases        text[] not null default '{}',
  is_combatant   boolean not null default true,
  anilist_search text,
  anilist_id     int,
  image_url      text,
  description    text not null default '',
  personality    text not null default '',
  story          text not null default '',
  tags           text[] not null default '{}',
  popularity     int,              -- AniList favourites; display only, never feeds power
  created_at     timestamptz not null default now()
);
create index characters_universe_idx on public.characters(universe_id);
create index characters_name_trgm on public.characters using gin (name extensions.gin_trgm_ops);

create table public.character_versions (
  id           bigint generated always as identity primary key,
  character_id bigint not null references public.characters(id) on delete cascade,
  key          text not null,
  label        text not null,
  is_default   boolean not null default false,
  unique (character_id, key)
);
create unique index one_default_version on public.character_versions(character_id) where is_default;

create table public.abilities (
  id         bigint generated always as identity primary key,
  version_id bigint not null references public.character_versions(id) on delete cascade,
  name       text not null
);

create type public.dimension as enum
  ('overall','attack','speed','durability','intelligence','battle_iq','hax','reality','immortality');

create type public.evidence_status as enum ('pending','approved','rejected');

create table public.feats (
  id           bigint generated always as identity primary key,
  version_id   bigint not null references public.character_versions(id) on delete cascade,
  dimension    public.dimension not null,
  description  text not null check (char_length(description) between 10 and 1000),
  source_ref   text not null check (char_length(source_ref) between 2 and 200),  -- "Manga ch. 190", "LN vol. 4"
  source_url   text,
  value_index  numeric check (value_index between 0 and 100),                     -- Power Index the feat supports
  status       public.evidence_status not null default 'pending',
  submitted_by uuid references auth.users(id) on delete set null,
  reviewed_by  uuid references auth.users(id) on delete set null,
  review_note  text,
  created_at   timestamptz not null default now()
);
create index feats_version_idx on public.feats(version_id, dimension) where status = 'approved';
create index feats_queue_idx on public.feats(created_at) where status = 'pending';

-- ───────────────────────── Scores ─────────────────────────
create type public.score_source as enum ('evidence','community','posterior');

create table public.dimension_scores (
  version_id  bigint not null references public.character_versions(id) on delete cascade,
  dimension   public.dimension not null,
  source      public.score_source not null,
  mu          double precision not null,     -- Power Index 0-100
  sigma       double precision not null,     -- Power Index units
  n_votes     int not null default 0,
  computed_at timestamptz not null default now(),
  primary key (version_id, dimension, source)
);

create table public.rating_runs (
  id          bigint generated always as identity primary key,
  model       text not null,
  params      jsonb not null default '{}',
  n_votes     int not null default 0,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);

create table public.score_history (
  run_id      bigint not null references public.rating_runs(id) on delete cascade,
  version_id  bigint not null references public.character_versions(id) on delete cascade,
  dimension   public.dimension not null,
  mu          double precision not null,
  sigma       double precision not null,
  rank        int,
  computed_at timestamptz not null default now(),
  primary key (run_id, version_id, dimension)
);
create index score_history_version_idx on public.score_history(version_id, dimension, computed_at);

-- Denormalised read model, rewritten by the worker after each refit.
create table public.leaderboard_entries (
  version_id       bigint primary key references public.character_versions(id) on delete cascade,
  character_id     bigint not null references public.characters(id) on delete cascade,
  rank             int,                 -- null for non-combatants
  overall          double precision not null,
  overall_low      double precision not null,
  overall_high     double precision not null,
  power_rating     double precision not null,
  community_rating double precision,
  lore_rating      double precision not null,
  lore_gap         double precision,
  confidence       double precision not null,
  dispute          text not null,
  tier             text not null,
  rank_change_7d   int,
  n_votes          int not null default 0,
  dimensions       jsonb not null,      -- {dimension: {mu, low, high, power, community}}
  updated_at       timestamptz not null default now()
);
create index leaderboard_rank_idx on public.leaderboard_entries(rank);

-- ───────────────────────── People ─────────────────────────
create type public.user_role as enum ('member','moderator','admin');

create table public.profiles (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  handle      text unique check (handle ~ '^[a-zA-Z0-9_]{3,24}$'),
  role        public.user_role not null default 'member',
  trust_score double precision not null default 0.3 check (trust_score between 0 and 1),
  strikes     int not null default 0,
  created_at  timestamptz not null default now()
);

create table public.voter_reputation (
  user_id     uuid not null references auth.users(id) on delete cascade,
  universe_id bigint references public.universes(id) on delete cascade,  -- null = overall
  accuracy    double precision not null default 0.6,
  n_gold      int not null default 0,
  updated_at  timestamptz not null default now(),
  unique nulls not distinct (user_id, universe_id)
);

create table public.known_universes (
  user_id     uuid not null references auth.users(id) on delete cascade,
  universe_id bigint not null references public.universes(id) on delete cascade,
  primary key (user_id, universe_id)
);

-- ───────────────────────── Voting ─────────────────────────
create table public.matchup_conditions (
  id          smallint primary key,
  label       text not null,
  description text not null
);
insert into public.matchup_conditions values
  (1, 'Standard', 'Strongest canon versions, bloodlusted, no prep, random location, win by any means.');

create table public.gold_matchups (
  winner_version bigint not null references public.character_versions(id) on delete cascade,
  loser_version  bigint not null references public.character_versions(id) on delete cascade,
  primary key (winner_version, loser_version)
);

create type public.vote_result as enum ('a','b','tie');
create type public.vote_status as enum ('counted','quarantined','rejected');

create table public.votes_pairwise (
  id            bigint generated always as identity,
  user_id       uuid not null references auth.users(id) on delete cascade,
  a_version     bigint not null references public.character_versions(id) on delete cascade,
  b_version     bigint not null references public.character_versions(id) on delete cascade,
  dimension     public.dimension not null default 'overall',
  conditions_id smallint not null default 1 references public.matchup_conditions(id),
  result        public.vote_result not null,
  decided_ms    int,
  served_by     text not null default 'sampler' check (served_by in ('sampler','share','gold','compare')),
  confidence    double precision not null default 1,   -- per-vote confidence, set by cast_vote()
  status        public.vote_status not null default 'counted',
  is_gold       boolean not null default false,
  superseded    boolean not null default false,        -- a newer vote by the same user on the same pair replaced it
  created_at    timestamptz not null default now(),
  primary key (id, created_at),
  check (a_version < b_version)                         -- pairs stored canonically
) partition by range (created_at);

-- Default partition catches everything; add monthly partitions with create_vote_partition().
create table public.votes_pairwise_default partition of public.votes_pairwise default;
create index votes_pair_idx on public.votes_pairwise(a_version, b_version, dimension);
create index votes_user_idx on public.votes_pairwise(user_id, created_at);
create index votes_created_brin on public.votes_pairwise using brin(created_at);

create or replace function public.create_vote_partition(month date)
returns void language plpgsql security definer set search_path = public as $$
declare
  start_d date := date_trunc('month', month);
  end_d   date := (date_trunc('month', month) + interval '1 month')::date;
  name    text := format('votes_pairwise_%s', to_char(start_d, 'YYYY_MM'));
begin
  execute format('create table if not exists public.%I partition of public.votes_pairwise for values from (%L) to (%L)',
                 name, start_d, end_d);
end $$;
revoke all on function public.create_vote_partition(date) from public, anon, authenticated;

-- ───────────────────────── Rankings ─────────────────────────
create type public.ranking_kind as enum ('ordered','tier');
create type public.visibility as enum ('private','unlisted','public');

create table public.rankings (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 80),
  kind       public.ranking_kind not null default 'ordered',
  visibility public.visibility not null default 'private',
  share_slug text not null unique default encode(extensions.gen_random_bytes(8), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rankings_user_idx on public.rankings(user_id);
create index rankings_public_idx on public.rankings(updated_at desc) where visibility = 'public';

create table public.ranking_items (
  ranking_id bigint not null references public.rankings(id) on delete cascade,
  version_id bigint not null references public.character_versions(id) on delete cascade,
  position   int not null,
  tier       text check (tier in ('S+','S','A','B','C','D')),
  primary key (ranking_id, version_id)
);

create table public.ranking_revisions (
  id         bigint generated always as identity primary key,
  ranking_id bigint not null references public.rankings(id) on delete cascade,
  items      jsonb not null,
  created_at timestamptz not null default now()
);
create index ranking_revisions_idx on public.ranking_revisions(ranking_id, created_at desc);

-- ───────────────────────── Safety ─────────────────────────
create table public.comments (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('character','matchup','ranking')),
  target_id   text not null,
  body        text not null check (char_length(body) between 1 and 2000),
  status      text not null default 'visible' check (status in ('visible','hidden')),
  created_at  timestamptz not null default now()
);
create index comments_target_idx on public.comments(target_type, target_id, created_at);

create table public.reports (
  id          bigint generated always as identity primary key,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null,
  target_id   text not null,
  reason      text not null check (char_length(reason) between 3 and 500),
  status      text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at  timestamptz not null default now()
);

create table public.moderation_actions (
  id           bigint generated always as identity primary key,
  moderator_id uuid references auth.users(id) on delete set null,  -- null = automated (worker)
  action       text not null,
  target_type  text not null,
  target_id    text not null,
  reason       text,
  created_at   timestamptz not null default now()
);

create table public.brigade_alerts (
  id         bigint generated always as identity primary key,
  version_id bigint not null references public.character_versions(id) on delete cascade,
  day        date not null,
  votes      int not null,
  baseline   double precision not null,
  z          double precision not null,
  status     text not null default 'open' check (status in ('open','cleared','confirmed')),
  created_at timestamptz not null default now(),
  unique (version_id, day)
);

create table public.external_signals (
  character_id   bigint not null references public.characters(id) on delete cascade,
  source         text not null,
  week           date not null,
  mentions       int not null default 0,
  debate_threads int not null default 0,
  primary key (character_id, source, week)
);
