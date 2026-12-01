-- 0004: RLS evaluated once per query instead of once per row, plus indexes for
-- foreign keys that are filtered or joined on. Behaviour is unchanged.

-- RLS: wrap auth.uid() / is_moderator() in a scalar subquery (Supabase lint 0003)
alter policy read_feats on public.feats
  using (status = 'approved' or submitted_by = (select auth.uid()) or (select public.is_moderator()));
alter policy submit_feat on public.feats
  with check (submitted_by = (select auth.uid()) and status = 'pending' and reviewed_by is null and value_index is null);
alter policy own_profile on public.profiles using (user_id = (select auth.uid()));
alter policy own_handle on public.profiles
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy own_reputation on public.voter_reputation using (user_id = (select auth.uid()));
alter policy own_known on public.known_universes using (user_id = (select auth.uid()));
alter policy own_votes on public.votes_pairwise using (user_id = (select auth.uid()));
alter policy read_rankings on public.rankings
  using (visibility = 'public' or user_id = (select auth.uid()));
alter policy delete_own_ranking on public.rankings using (user_id = (select auth.uid()));
alter policy read_ranking_items on public.ranking_items
  using (exists (select 1 from public.rankings r where r.id = ranking_items.ranking_id
                   and (r.visibility = 'public' or r.user_id = (select auth.uid()))));
alter policy read_own_revisions on public.ranking_revisions
  using (exists (select 1 from public.rankings r where r.id = ranking_revisions.ranking_id
                   and r.user_id = (select auth.uid())));
alter policy write_comment on public.comments
  with check (user_id = (select auth.uid()) and status = 'visible');
alter policy delete_own_comment on public.comments using (user_id = (select auth.uid()));
alter policy file_report on public.reports
  with check (reporter_id = (select auth.uid()) and status = 'open');
alter policy read_comments on public.comments using (status = 'visible' or (select public.is_moderator()));

-- Foreign-key indexes on hot paths (lint 0001). Cascading deletes from auth.users
-- (account deletion) otherwise scan these tables in full.
create index if not exists votes_pairwise_b_version_idx on public.votes_pairwise (b_version);
create index if not exists ranking_items_version_idx    on public.ranking_items (version_id);
create index if not exists comments_user_idx            on public.comments (user_id);
create index if not exists reports_reporter_idx         on public.reports (reporter_id);
create index if not exists feats_submitted_by_idx       on public.feats (submitted_by);
create index if not exists known_universes_universe_idx on public.known_universes (universe_id);
create index if not exists leaderboard_character_idx    on public.leaderboard_entries (character_id);
create index if not exists abilities_version_idx        on public.abilities (version_id);
create index if not exists voter_reputation_universe_idx on public.voter_reputation (universe_id);
