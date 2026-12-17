import 'server-only';
import { unstable_cache } from 'next/cache';
import { IS_LIVE } from './config';
import { supabasePublic } from './supabase/server';

export type NewsItem = {
  id: number; url: string; title: string; summary: string | null; source: string;
  published_at: string; universe_ids: number[]; character_ids: number[];
};

const COLS = 'id, url, title, summary, source, published_at, universe_ids, character_ids';

async function query(opts: { limit: number; universe?: number; character?: number; source?: string; page?: number }): Promise<NewsItem[]> {
  if (!IS_LIVE) return [];
  let q = supabasePublic().from('news_items').select(COLS).order('published_at', { ascending: false });
  if (opts.character) q = q.contains('character_ids', [opts.character]);
  else if (opts.universe) q = q.contains('universe_ids', [opts.universe]);
  if (opts.source) q = q.eq('source', opts.source);
  const from = (opts.page ?? 0) * opts.limit;
  const { data, error } = await q.range(from, from + opts.limit - 1);
  if (error) {
    if (process.env.NEXT_PHASE === 'phase-production-build') return [];
    throw new Error(`news query failed: ${error.message}`);
  }
  return (data ?? []) as NewsItem[];
}

// Cached with the roster: the hourly worker's refresh call clears both.
export const getNews = unstable_cache(query, ['news'], { revalidate: 900, tags: ['roster', 'news'] });

/** News for one character: stories naming them first, then stories about their series.
 *  News is an extra here, so a failed lookup leaves it out instead of taking the whole page down. */
export async function getCharacterNews(characterId: number, universeId: number, limit = 5): Promise<NewsItem[]> {
  const orNone = (e: unknown): NewsItem[] => {
    console.warn('character news skipped:', e instanceof Error ? e.message.slice(0, 200) : e);
    return [];
  };
  const [named, series] = await Promise.all([
    getNews({ limit, character: characterId }).catch(orNone),
    getNews({ limit, universe: universeId }).catch(orNone),
  ]);
  const seen = new Set<number>();
  return [...named, ...series].filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true))).slice(0, limit);
}

export function ago(iso: string) {
  const s = Math.max(60, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
