'use client';
/**
 * Browser-side writes. Live mode calls the Supabase RPCs (validated server-side, RLS enforced).
 * Demo mode keeps votes and rankings in this browser only, and says so in the UI.
 */
import { IS_LIVE } from './config';
import { supabaseBrowser } from './supabase/browser';
import type { Dimension, Ranking, RankingItem, VersionRef } from './types';

export type VoteResult = { a_wins: number; b_wins: number; ties: number; confidence?: number };
export class NeedsSignIn extends Error {}

/**
 * True when the database refused because nobody is signed in: either our own "sign in first"
 * error, or Postgres refusing a signed-out visitor permission to call the function at all.
 */
export function isSignInError(error: { code?: string; message?: string }) {
  return error.code === '28000' || (error.code === '42501' && /permission denied for function/i.test(error.message ?? ''));
}

export type SignInReason = 'vote' | 'post' | 'reply' | 'report' | 'rank' | 'feat';
/** Send a signed-out visitor to the sign-in screen, then back to this page afterwards. */
export function goToSignIn(reason: SignInReason) {
  const next = window.location.pathname + window.location.search;
  window.location.assign(`/signin?next=${encodeURIComponent(next)}&reason=${reason}`);
}

const LS = {
  get<T>(key: string, fallback: T): T {
    try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  },
};

type LocalVote = { a: number; b: number; winner: number | null; dimension: Dimension; at: number };

export async function castVote(a: number, b: number, winner: number | null, opts: {
  dimension?: Dimension; decidedMs?: number; servedBy?: 'sampler' | 'share' | 'gold' | 'compare'; known?: boolean;
} = {}): Promise<VoteResult> {
  const dimension = opts.dimension ?? 'overall';
  if (IS_LIVE) {
    const { data, error } = await supabaseBrowser().rpc('cast_vote', {
      p_a: a, p_b: b, p_winner: winner, p_dimension: dimension, p_decided_ms: opts.decidedMs ?? null,
      p_served_by: opts.servedBy ?? 'sampler', p_known: opts.known ?? true,
    });
    if (error) {
      if (isSignInError(error)) throw new NeedsSignIn(error.message);
      throw new Error(error.message);
    }
    return data as VoteResult;
  }
  const votes = LS.get<LocalVote[]>('api.votes', []).filter(
    (v) => !(v.dimension === dimension && ((v.a === a && v.b === b) || (v.a === b && v.b === a))),
  );
  votes.push({ a, b, winner, dimension, at: Date.now() });
  LS.set('api.votes', votes.slice(-5000));
  return {
    a_wins: winner === a ? 1 : 0, b_wins: winner === b ? 1 : 0, ties: winner === null ? 1 : 0,
  };
}

export function localVoteCount() {
  return LS.get<LocalVote[]>('api.votes', []).length;
}

/** Next pair to judge. Live: server sampler (close ratings, high uncertainty, known universes, gold checks). */
// ───────────── Matchups ─────────────
// Every pair of characters can come up. A pair is not shown again until every other pair has been
// shown (then the oldest returns first), and pairs you voted on never return. Signed-in users are
// tracked on the server; this browser also remembers what it has shown, for signed-out visitors.
const pairKey = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
const seenKey = (d: Dimension) => `api.seen.${d}`;
const SEEN_CAP = 500;

function rememberSeen(d: Dimension, a: number, b: number) {
  const key = pairKey(a, b);
  const list = LS.get<string[]>(seenKey(d), []).filter((k) => k !== key);
  list.push(key);
  LS.set(seenKey(d), list.slice(-SEEN_CAP));
}

export type Matchup = { a: VersionRef; b: VersionRef; servedBy: 'sampler' | 'gold' };

/** Next fight, or null when every possible pair has been voted on. Throws if the server can't be reached. */
export async function nextMatchup(pool: VersionRef[], dimension: Dimension = 'overall', known: number[] = []): Promise<Matchup | null> {
  const byId = new Map(pool.map((v) => [v.id, v]));
  const seen = LS.get<string[]>(seenKey(dimension), []);

  if (IS_LIVE) {
    // Retry once if the server picks someone this page doesn't know about yet (roster cache is a few minutes behind).
    const exclude = [...seen];
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data, error } = await supabaseBrowser().rpc('next_matchup', { p_dimension: dimension, p_exclude: exclude.slice(-SEEN_CAP) });
      if (error) throw new Error('Could not load the next fight. Check your connection and try again.');
      const row = (data as { a_version: number; b_version: number; served_by: 'sampler' | 'gold' }[] | null)?.[0];
      if (!row) return seen.length ? retryWithoutLocalMemory(dimension, pool) : null;
      const a = byId.get(row.a_version), b = byId.get(row.b_version);
      if (a && b) { rememberSeen(dimension, a.id, b.id); return { a, b, servedBy: row.served_by }; }
      exclude.push(pairKey(row.a_version, row.b_version));
    }
    throw new Error('Could not load the next fight. Refresh the page and try again.');
  }

  // Demo mode: the same rules, in the browser.
  const candidates = known.length ? pool.filter((v) => known.includes(v.universe_id)) : pool;
  const voted = new Set(LS.get<LocalVote[]>('api.votes', []).filter((v) => v.dimension === dimension).map((v) => pairKey(v.a, v.b)));
  const seenAt = new Map(seen.map((k, i) => [k, i]));  // older = smaller index
  let best: { a: VersionRef; b: VersionRef; rank: number; age: number } | null = null;
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i], b = candidates[j], key = pairKey(a.id, b.id);
      if (voted.has(key)) continue;
      const age = seenAt.has(key) ? seenAt.get(key)! : -1;  // unseen (-1) beats any seen pair
      const weight = (0.35 + Math.exp(-Math.abs(a.overall - b.overall) / 12)) * (1 + (a.sigma + b.sigma) / 20);
      const rank = -Math.log(1 - Math.random()) / weight;
      if (!best || age < best.age || (age === best.age && rank < best.rank)) best = { a, b, rank, age };
    }
  }
  if (!best) return null;
  rememberSeen(dimension, best.a.id, best.b.id);
  return Math.random() < 0.5 ? { a: best.a, b: best.b, servedBy: 'sampler' } : { a: best.b, b: best.a, servedBy: 'sampler' };
}

/** Live: everything this browser has seen is excluded. Start a new cycle (oldest first) instead of ending. */
async function retryWithoutLocalMemory(dimension: Dimension, pool: VersionRef[]): Promise<Matchup | null> {
  LS.set(seenKey(dimension), []);
  return nextMatchup(pool, dimension);
}

// ───────────── Rankings ─────────────
type LocalRanking = Ranking & { id: string };
const newId = () => Math.random().toString(36).slice(2, 10);

export async function listMyRankings(): Promise<Ranking[]> {
  if (IS_LIVE) {
    const db = supabaseBrowser();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return [];
    const { data } = await db.from('rankings')
      .select('id, title, kind, visibility, share_slug, updated_at, items:ranking_items(version_id, position, tier)')
      .eq('user_id', user.id).order('updated_at', { ascending: false });
    return (data ?? []) as Ranking[];
  }
  return LS.get<LocalRanking[]>('api.rankings', []);
}

export async function getMyRanking(id: string): Promise<Ranking | null> {
  return (await listMyRankings()).find((r) => String(r.id) === id) ?? null;
}

export async function saveRanking(r: { id: string | number | null; title: string; kind: Ranking['kind'];
  visibility: Ranking['visibility']; items: RankingItem[] }): Promise<{ id: string | number; share_slug: string }> {
  if (IS_LIVE) {
    const { data, error } = await supabaseBrowser().rpc('save_ranking', {
      p_id: r.id === null ? null : Number(r.id), p_title: r.title, p_kind: r.kind, p_visibility: r.visibility,
      p_items: r.items,
    });
    if (error) {
      if (isSignInError(error)) throw new NeedsSignIn(error.message);
      throw new Error(error.message);
    }
    return data as { id: number; share_slug: string };
  }
  const all = LS.get<LocalRanking[]>('api.rankings', []);
  const id = r.id === null ? newId() : String(r.id);
  const existing = all.find((x) => x.id === id);
  const saved: LocalRanking = {
    id, title: r.title, kind: r.kind, visibility: 'private', share_slug: existing?.share_slug ?? id,
    updated_at: new Date().toISOString(), items: r.items,
  };
  const history = LS.get<Record<string, { at: string; items: RankingItem[] }[]>>('api.ranking_history', {});
  history[id] = [{ at: saved.updated_at, items: r.items }, ...(history[id] ?? [])].slice(0, 100);
  LS.set('api.ranking_history', history);
  LS.set('api.rankings', [saved, ...all.filter((x) => x.id !== id)]);
  return { id, share_slug: saved.share_slug };
}

export function localRankingHistory(id: string) {
  return LS.get<Record<string, { at: string; items: RankingItem[] }[]>>('api.ranking_history', {})[id] ?? [];
}

export async function deleteRanking(id: string | number) {
  if (IS_LIVE) {
    const { error } = await supabaseBrowser().from('rankings').delete().eq('id', Number(id));
    if (error) throw new Error(error.message);
    return;
  }
  LS.set('api.rankings', LS.get<LocalRanking[]>('api.rankings', []).filter((x) => x.id !== String(id)));
}

// ───────────── Evidence, account ─────────────
export async function submitFeat(f: { version_id: number; dimension: Dimension; description: string;
  source_ref: string; source_url?: string }) {
  if (!IS_LIVE) throw new Error('Evidence submissions need the live site.');
  const db = supabaseBrowser();
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new NeedsSignIn('Sign in to submit evidence.');
  const { error } = await db.from('feats').insert({ ...f, source_url: f.source_url || null, submitted_by: user.id });
  if (error) throw new Error(error.message);
}

export async function signIn(provider: 'discord' | 'google', next = '/') {
  await supabaseBrowser().auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
  });
}

export async function signOut() {
  await supabaseBrowser().auth.signOut();
}

export async function setKnownUniverses(ids: number[], offered: number[] = []) {
  if (IS_LIVE) {
    const { error } = await supabaseBrowser().rpc('set_known_universes', { p_ids: ids });
    // Signed out: keep the choice in this browser only.
    if (error && !isSignInError(error)) throw new Error(error.message);
  }
  LS.set('api.known', ids);
  LS.set('api.known.offered', offered);
}

/**
 * The series this browser picked. Series added to the site after the pick (not in the list that
 * was offered at the time) count as picked, so new characters show up without re-ticking.
 */
export function localKnownUniverses(allIds: number[] = []): number[] {
  const known = LS.get<number[]>('api.known', []);
  if (!known.length) return known;
  const offered = new Set(LS.get<number[]>('api.known.offered', []));
  const added = offered.size ? allIds.filter((id) => !offered.has(id)) : [];
  return [...new Set([...known, ...added])];
}

export async function rankingHistory(id: string | number): Promise<{ at: string; items: RankingItem[] }[]> {
  if (!IS_LIVE) return localRankingHistory(String(id));
  const { data } = await supabaseBrowser().from('ranking_revisions').select('items, created_at')
    .eq('ranking_id', Number(id)).order('created_at', { ascending: false }).limit(100);
  return (data ?? []).map((r: { items: RankingItem[]; created_at: string }) => ({ at: r.created_at, items: r.items }));
}
