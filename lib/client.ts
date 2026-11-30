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
      if (error.code === '28000') throw new NeedsSignIn(error.message);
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
export async function nextMatchup(pool: VersionRef[], dimension: Dimension = 'overall', known: number[] = []):
  Promise<{ a: VersionRef; b: VersionRef; servedBy: 'sampler' | 'gold' } | null> {
  const byId = new Map(pool.map((v) => [v.id, v]));
  if (IS_LIVE) {
    const { data } = await supabaseBrowser().rpc('next_matchup', { p_dimension: dimension });
    const row = (data as { a_version: number; b_version: number; served_by: 'sampler' | 'gold' }[] | null)?.[0];
    const a = row && byId.get(row.a_version), b = row && byId.get(row.b_version);
    if (a && b) return { a, b, servedBy: row.served_by };
  }
  // Demo (or fallback): same idea in the browser.
  const candidates = known.length ? pool.filter((v) => known.includes(v.universe_id)) : pool;
  if (candidates.length < 2) return null;
  const weights = candidates.map((v) => Math.random() * (1 + v.sigma));
  const a = candidates[weights.indexOf(Math.max(...weights))];
  const seen = new Set(LS.get<LocalVote[]>('api.votes', []).filter((v) => v.dimension === dimension)
    .flatMap((v) => (v.a === a.id ? [v.b] : v.b === a.id ? [v.a] : [])));
  const near = candidates.filter((v) => v.id !== a.id && !seen.has(v.id) && Math.abs(v.overall - a.overall) < 15);
  const list = near.length ? near : candidates.filter((v) => v.id !== a.id);
  const b = list[Math.floor(Math.random() * list.length)];
  return Math.random() < 0.5 ? { a, b, servedBy: 'sampler' } : { a: b, b: a, servedBy: 'sampler' };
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
      if (error.code === '28000') throw new NeedsSignIn(error.message);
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

export async function setKnownUniverses(ids: number[]) {
  if (IS_LIVE) {
    const { error } = await supabaseBrowser().rpc('set_known_universes', { p_ids: ids });
    if (error) throw new Error(error.message);
  }
  LS.set('api.known', ids);
}

export function localKnownUniverses(): number[] {
  return LS.get<number[]>('api.known', []);
}

export async function rankingHistory(id: string | number): Promise<{ at: string; items: RankingItem[] }[]> {
  if (!IS_LIVE) return localRankingHistory(String(id));
  const { data } = await supabaseBrowser().from('ranking_revisions').select('items, created_at')
    .eq('ranking_id', Number(id)).order('created_at', { ascending: false }).limit(100);
  return (data ?? []).map((r: { items: RankingItem[]; created_at: string }) => ({ at: r.created_at, items: r.items }));
}
