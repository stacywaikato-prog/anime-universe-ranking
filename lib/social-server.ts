import 'server-only';
import { IS_LIVE } from './config';
import { supabaseServer } from './supabase/server';
import type { Comparison, Profile, Thread, ThreadSummary, VoteRanking } from './social';

// Run as the signed-in viewer so "is this mine?" and moderator views come out right.
export async function getProfile(handle: string): Promise<Profile | null> {
  if (!IS_LIVE) return null;
  const { data, error } = await (await supabaseServer()).rpc('get_profile', { p_handle: handle });
  if (error) throw new Error(`profile query failed: ${error.message}`);
  return data as Profile | null;
}

export async function getMyHandle(): Promise<string | null> {
  if (!IS_LIVE) return null;
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data } = await db.from('profiles').select('handle').eq('user_id', user.id).maybeSingle();
  return data?.handle ?? null;
}

export async function forumList(category: string | null, page = 0): Promise<ThreadSummary[]> {
  if (!IS_LIVE) return [];
  const { data, error } = await (await supabaseServer()).rpc('forum_list', {
    p_category: category, p_limit: 30, p_offset: page * 30,
  });
  if (error) throw new Error(`forum query failed: ${error.message}`);
  return (data ?? []) as ThreadSummary[];
}

export async function forumThread(id: number): Promise<Thread | null> {
  if (!IS_LIVE) return null;
  const { data, error } = await (await supabaseServer()).rpc('forum_thread', { p_id: id });
  if (error) throw new Error(`thread query failed: ${error.message}`);
  return data as Thread | null;
}

export async function forumByUser(handle: string): Promise<{ id: number; title: string; category: string; reply_count: number; created_at: string }[]> {
  if (!IS_LIVE) return [];
  const { data } = await (await supabaseServer()).rpc('forum_by_user', { p_handle: handle });
  return data ?? [];
}

export async function getVoteRanking(handle: string): Promise<VoteRanking | null> {
  if (!IS_LIVE) return null;
  const { data, error } = await (await supabaseServer()).rpc('get_vote_ranking', { p_handle: handle });
  if (error) throw new Error(`ranking query failed: ${error.message}`);
  return data as VoteRanking | null;
}

export async function compareRankings(a: string, b: string): Promise<Comparison | null> {
  if (!IS_LIVE) return null;
  const { data, error } = await (await supabaseServer()).rpc('compare_rankings', { p_a: a, p_b: b });
  if (error) throw new Error(`comparison query failed: ${error.message}`);
  return data as Comparison | null;
}
