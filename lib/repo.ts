import 'server-only';
import { unstable_cache } from 'next/cache';
import scores from '@/data/scores.json';
import seed from '@/data/seed.json';
import { IS_LIVE } from './config';
import { dailyHistory } from './history';
import { sigmaOf } from './scale';
import { supabasePublic, supabaseServer } from './supabase/server';
import type { Character, Entry, Feat, HistoryPoint, Ranking, Roster, Universe, VersionRef } from './types';

type SeedT = typeof seed;
type ScoresT = { generated_at: string; entries: Record<string, Entry> };

/** Demo mode: build the roster from data/seed.json + data/scores.json (evidence priors only). */
function demoRoster(): Roster {
  const s = seed as SeedT;
  const sc = scores as unknown as ScoresT;
  const universes: Universe[] = s.universes.map((u, i) => ({ id: i + 1, slug: u.slug, name: u.name, cosmology: u.cosmology }));
  const bySlug = new Map(universes.map((u) => [u.slug, u]));
  let vid = 0; // same enumeration order as worker/rate.py --json
  const characters: Character[] = s.characters.map((c, ci) => ({
    id: ci + 1,
    slug: c.slug,
    name: c.name,
    universe: bySlug.get(c.universe)!,
    is_combatant: c.is_combatant,
    image_url: (c as { image_url?: string | null }).image_url ?? null,
    description: c.description,
    personality: c.personality,
    story: c.story,
    abilities: c.abilities,
    tags: c.tags,
    popularity: (c as { popularity?: number | null }).popularity ?? null,
    versions: c.versions.map((v) => ({
      id: vid++,
      key: v.key,
      label: v.label,
      is_default: v.is_default,
      entry: sc.entries[`${c.slug}:${v.key}`],
    })),
  }));
  return { characters, universes, updatedAt: sc.generated_at, live: false };
}

type LiveRow = {
  id: number; slug: string; name: string; is_combatant: boolean; image_url: string | null;
  description: string; personality: string; story: string; tags: string[]; popularity: number | null;
  universe: Universe;
  versions: { id: number; key: string; label: string; is_default: boolean; entry: Entry | Entry[] | null; abilities: { name: string }[] }[];
};

async function liveRoster(): Promise<Roster> {
  const db = supabasePublic();
  const [{ data, error }, { data: univ }] = await Promise.all([
    db.from('characters').select(`id, slug, name, is_combatant, image_url, description, personality, story, tags, popularity,
        universe:universes(id, slug, name, cosmology),
        versions:character_versions(id, key, label, is_default, abilities(name), entry:leaderboard_entries(*))`),
    db.from('universes').select('id, slug, name, cosmology').order('name'),
  ]);
  if (error) throw new Error(`roster query failed: ${error.message}`);
  let updated = '';
  const characters: Character[] = (data as unknown as LiveRow[]).map((c) => {
    const versions = c.versions
      .map((v) => {
        const entry = (Array.isArray(v.entry) ? v.entry[0] : v.entry) as (Entry & { updated_at?: string }) | null;
        if (entry?.updated_at && entry.updated_at > updated) updated = entry.updated_at;
        return { id: v.id, key: v.key, label: v.label, is_default: v.is_default, entry: entry as Entry };
      })
      .filter((v) => v.entry) // versions the worker has not scored yet are hidden
      .sort((a, b) => Number(b.is_default) - Number(a.is_default) || b.entry.overall - a.entry.overall);
    const abilities = c.versions.find((v) => v.is_default)?.abilities.map((a) => a.name) ?? [];
    return { ...c, abilities, versions };
  }).filter((c) => c.versions.length);
  return { characters, universes: (univ ?? []) as Universe[], updatedAt: updated, live: true };
}

/** The whole roster, cached; the rating worker refreshes it via /api/revalidate after each refit. */
/** Live roster; during a build with the database unreachable, fall back to seed data so the
 *  deploy still succeeds (pages revalidate with live data within minutes). At runtime errors
 *  still throw, so a cached good page is kept rather than replaced with stale seed data. */
async function rosterSafe(): Promise<Roster> {
  if (!IS_LIVE) return demoRoster();
  try {
    return await liveRoster();
  } catch (e) {
    if (process.env.NEXT_PHASE === 'phase-production-build') {
      console.warn('build: database unreachable, using seed data —', e);
      return demoRoster();
    }
    throw e;
  }
}

export const getRoster = unstable_cache(rosterSafe, ['roster'], {
  tags: ['roster'],
  revalidate: 600,
});

export const defaultVersion = (c: Character) => c.versions.find((v) => v.is_default) ?? c.versions[0];

export async function getCharacter(slug: string) {
  return (await getRoster()).characters.find((c) => c.slug === slug) ?? null;
}

export function toRef(c: Character, v = defaultVersion(c)): VersionRef {
  return {
    id: v.id, slug: c.slug, name: c.name, label: v.label, universe: c.universe.name, universe_id: c.universe.id,
    image_url: c.image_url, overall: v.entry.overall, sigma: sigmaOf(v.entry.overall_low, v.entry.overall_high),
    is_default: v.is_default,
  };
}

export async function allRefs(opts: { combatantsOnly?: boolean; allVersions?: boolean } = {}) {
  const { characters } = await getRoster();
  return characters
    .filter((c) => !opts.combatantsOnly || c.is_combatant)
    .flatMap((c) => (opts.allVersions ? c.versions : [defaultVersion(c)]).map((v) => toRef(c, v)))
    .sort((a, b) => b.overall - a.overall);
}

// ───────────── Live-only reads (demo mode returns empty) ─────────────
async function historyQuery(versionId: number): Promise<HistoryPoint[]> {
  if (!IS_LIVE) return [];
  const { data } = await supabasePublic().from('score_history')
    .select('computed_at, mu, rank').eq('version_id', versionId).eq('dimension', 'overall')
    .order('computed_at', { ascending: false }).limit(1000); // newest first, or the chart freezes once the limit fills
  return dailyHistory(data ?? []);
}

// Cached like the roster, so character pages (rendered per request for the script nonce) don't query it on every view.
export const getHistory = unstable_cache(historyQuery, ['score-history'], { tags: ['roster'], revalidate: 600 });

export async function getFeats(versionId: number): Promise<Feat[]> {
  if (!IS_LIVE) return [];
  const { data } = await (await supabaseServer()).from('feats')
    .select('id, dimension, description, source_ref, source_url, value_index, status, created_at')
    .eq('version_id', versionId).order('value_index', { ascending: false, nullsFirst: false });
  return (data ?? []) as Feat[];
}

export async function getPairStats(a: number, b: number) {
  if (!IS_LIVE) return null;
  const { data } = await supabasePublic().rpc('pair_stats', { p_a: a, p_b: b, p_dimension: 'overall' });
  return data as { a_wins: number; b_wins: number; ties: number } | null;
}

export async function getPublicRankings(limit = 30): Promise<Ranking[]> {
  if (!IS_LIVE) return [];
  const { data } = await supabasePublic().from('rankings')
    .select('id, title, kind, visibility, share_slug, updated_at, items:ranking_items(version_id, position, tier)')
    .eq('visibility', 'public').order('updated_at', { ascending: false }).limit(limit);
  return (data ?? []) as Ranking[];
}

export async function getRankingBySlug(slug: string): Promise<Ranking | null> {
  if (!IS_LIVE) return null;
  const { data } = await (await supabaseServer()).rpc('get_ranking_by_slug', { p_slug: slug });
  return (data as Ranking) ?? null;
}

export async function getViewer() {
  if (!IS_LIVE) return null;
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data: profile } = await db.from('profiles').select('handle, role, trust_score, rankings_private').eq('user_id', user.id).single();
  return { id: user.id, email: user.email ?? null, handle: profile?.handle ?? null,
           role: (profile?.role ?? 'member') as 'member' | 'moderator' | 'admin', trust: profile?.trust_score ?? 0.3,
           rankingsPrivate: (profile?.rankings_private ?? false) as boolean };
}
