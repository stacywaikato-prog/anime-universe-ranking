// Types and browser-side calls for profiles and the forum. Reads that need the session
// on the server live in lib/social-server.ts.
import { supabaseBrowser } from './supabase/browser';
import { isSignInError, NeedsSignIn } from './client';

export const FAVOURITE_KINDS = [
  ['anime', 'Anime'],
  ['manga', 'Manga'],
  ['manhwa', 'Manhwa'],
  ['manhua', 'Manhua'],
] as const;
export type FavouriteKind = (typeof FAVOURITE_KINDS)[number][0];
export type Favourites = Partial<Record<FavouriteKind, string[]>>;

export const FORUM_CATEGORIES = [
  ['general', 'General'],
  ['matchups', 'Matchups'],
  ['rankings', 'Rankings'],
  ['recommendations', 'Recommendations'],
  ['site', 'Site feedback'],
] as const;
export type ForumCategory = (typeof FORUM_CATEGORIES)[number][0];
export const categoryLabel = (c: string) => FORUM_CATEGORIES.find(([k]) => k === c)?.[1] ?? c;

export type Author = { handle: string; display_name: string | null; avatar_url: string | null; role: string } | null;
export const authorName = (a: Author) => a?.display_name || a?.handle || 'Deleted account';

export type Profile = {
  handle: string; display_name: string | null; avatar_url: string | null; bio: string | null;
  favourites: Favourites; role: string; joined: string; is_owner: boolean;
  avatar_character_id?: number | null; signin_avatar_url?: string | null;
  votes: number; ties: number; posts: number;
  top_picks: { slug: string; name: string; image_url: string | null; universe: string; wins: number }[];
  recent: { at: string; result: 'a' | 'b' | 'tie'; a_name: string; a_slug: string; b_name: string; b_slug: string }[] | null;
};

export type ThreadSummary = {
  id: number; category: string; title: string; excerpt: string; reply_count: number;
  locked: boolean; pinned: boolean; created_at: string; last_post_at: string; author: Author;
};
export type Post = { id: number; body: string | null; status: string; created_at: string; author: Author; is_mine: boolean };
export type Thread = Omit<ThreadSummary, 'excerpt' | 'reply_count' | 'last_post_at'> & {
  body: string; status: string; is_mine: boolean; can_moderate: boolean; posts: Post[];
};

/** Turn a database error into something a person can act on. */
function fail(error: { code?: string; message: string }): never {
  if (isSignInError(error)) throw new NeedsSignIn(error.message);
  if (error.code === '23505') throw new Error('That handle is taken. Try another.');
  if (error.code === '23514') throw new Error('Check the lengths: titles need 3–120 characters, posts up to 5,000.');
  throw new Error(error.message);
}

export async function updateProfile(p: { handle: string; display_name: string; bio: string; favourites: Favourites }) {
  const { error } = await supabaseBrowser().rpc('update_profile', {
    p_handle: p.handle, p_display_name: p.display_name, p_bio: p.bio, p_favourites: p.favourites,
  });
  if (error) fail(error);
}

export async function setAvatar(characterId: number | null) {
  const { error } = await supabaseBrowser().rpc('set_avatar', { p_character_id: characterId });
  if (error) fail(error);
}

export type RankOwner = { handle: string; display_name: string | null; avatar_url: string | null; is_owner: boolean; private: boolean; votes: number };
export type VoteRanking = RankOwner & {
  rows: { rank: number; slug: string; name: string; image_url: string | null; universe: string; rating: number;
          games: number; wins: number; losses: number; ties: number; fan_rank: number | null; power_rank: number | null }[];
};
export type Agreement = { shared: number; pairs: number; agreement: number | null };
export type Comparison = {
  a: RankOwner; b: RankOwner; together: Agreement; a_vs_crowd: Agreement; b_vs_crowd: Agreement;
  rows: { slug: string; name: string; image_url: string | null; universe: string; a_rank: number | null; b_rank: number | null;
          a_rating: number | null; b_rating: number | null; fan_rank: number | null; gap: number | null }[];
};

export async function setRankingsPrivate(value: boolean) {
  const { error } = await supabaseBrowser().rpc('set_rankings_private', { p_private: value });
  if (error) fail(error);
}

export async function createThread(category: ForumCategory, title: string, body: string): Promise<number> {
  const { data, error } = await supabaseBrowser().rpc('forum_create_thread', { p_category: category, p_title: title, p_body: body });
  if (error) fail(error);
  return data as number;
}

export async function replyToThread(thread: number, body: string) {
  const { error } = await supabaseBrowser().rpc('forum_reply', { p_thread: thread, p_body: body });
  if (error) fail(error);
}

export async function setForumStatus(kind: 'thread' | 'post', id: number, status: 'visible' | 'hidden' | 'deleted') {
  const { error } = await supabaseBrowser().rpc('forum_set_status', { p_kind: kind, p_id: id, p_status: status });
  if (error) fail(error);
}

export async function setThreadFlags(id: number, locked: boolean, pinned: boolean) {
  const { error } = await supabaseBrowser().rpc('forum_set_flags', { p_thread: id, p_locked: locked, p_pinned: pinned });
  if (error) fail(error);
}

export async function reportContent(kind: 'forum_thread' | 'forum_post', id: number, reason: string) {
  const db = supabaseBrowser();
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new NeedsSignIn('Sign in to report.');
  const { error } = await db.from('reports').insert({ reporter_id: user.id, target_type: kind, target_id: String(id), reason });
  if (error) fail(error);
}

export function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  const units: [number, string][] = [[31536000, 'y'], [2592000, 'mo'], [86400, 'd'], [3600, 'h'], [60, 'm']];
  for (const [n, u] of units) if (s >= n) return `${Math.floor(s / n)}${u} ago`;
  return 'just now';
}
