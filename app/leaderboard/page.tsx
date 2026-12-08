import type { Metadata } from 'next';
import Link from 'next/link';
import { BoardTabs } from '@/components/board-tabs';
import { Avatar, ClassScale, ConfidenceBadge, DisputeBadge, RankChange, ScoreRange, TierBadge } from '@/components/ui';
import { getRoster } from '@/lib/repo';
import { CONFIDENCE_TIP, DISPUTE_TIP, Tip } from '@/components/tooltip';
import { SITE_URL } from '@/lib/config';
import { ldJson } from '@/lib/seo';
import { CLASSES, classOf } from '@/lib/scale';
import { DIMENSIONS, DIMENSION_LABELS, type Dimension } from '@/lib/types';

export const metadata: Metadata = {
  title: 'Top 100 Strongest Anime Characters, Ranked',
  description: 'The top 100 anime fighters ranked by Overall Power or any single dimension, with likely ranges and dispute levels.',
};

type SP = Promise<{ d?: string; u?: string; t?: string; q?: string; v?: string }>;

export default async function Leaderboard({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const dim: Dimension = (DIMENSIONS as readonly string[]).includes(sp.d ?? '') ? (sp.d as Dimension) : 'overall';
  const roster = await getRoster();
  const q = (sp.q ?? '').trim().toLowerCase();
  const allVersions = sp.v === 'all';

  const rows = roster.characters
    .filter((c) => c.is_combatant)
    .filter((c) => !sp.u || c.universe.slug === sp.u)
    .filter((c) => !q || c.name.toLowerCase().includes(q) || c.universe.name.toLowerCase().includes(q))
    .flatMap((c) => (allVersions ? c.versions : c.versions.filter((v) => v.is_default)).map((v) => ({ c, v, s: v.entry.dimensions[dim] })))
    .filter(({ s }) => !sp.t || classOf(s.mu) === sp.t)
    .sort((a, b) => b.s.mu - a.s.mu);

  return (
    <div className="space-y-6">
      {dim === 'overall' && !sp.u && !sp.t && !q && !allVersions && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson({
          '@context': 'https://schema.org', '@type': 'ItemList', name: 'Top 100 strongest anime characters',
          itemListOrder: 'https://schema.org/ItemListOrderDescending', numberOfItems: rows.length,
          itemListElement: rows.map(({ c }, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: `${SITE_URL}/c/${c.slug}` })),
        }) }} />
      )}
      <header className="space-y-4">
        <h1 className="text-5xl sm:text-6xl">Top 100</h1>
        <BoardTabs current="power" />
        <p className="text-muted">Power Index: canon evidence and fan votes combined. Sorted by {DIMENSION_LABELS[dim]}. The bar shows the score and its likely range (80%).</p>
      </header>

      <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5" role="search" aria-label="Filter the leaderboard">
        <label className="space-y-1"><span className="label">Search</span>
          <input className="input" name="q" defaultValue={sp.q} placeholder="Name or series" /></label>
        <label className="space-y-1"><span className="label">Dimension</span>
          <select className="input" name="d" defaultValue={dim}>
            {DIMENSIONS.map((d) => <option key={d} value={d}>{DIMENSION_LABELS[d]}</option>)}
          </select></label>
        <label className="space-y-1"><span className="label">Universe</span>
          <select className="input" name="u" defaultValue={sp.u ?? ''}>
            <option value="">All universes</option>
            {roster.universes.map((u) => <option key={u.slug} value={u.slug}>{u.name}</option>)}
          </select></label>
        <label className="space-y-1"><span className="label">Class</span>
          <select className="input" name="t" defaultValue={sp.t ?? ''}>
            <option value="">All classes</option>
            {[...CLASSES].reverse().map(([, n]) => <option key={n} value={n}>{n}</option>)}
          </select></label>
        <div className="flex items-end gap-2">
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="v" value="all" defaultChecked={allVersions} /> All versions
          </label>
          <button className="btn-primary ml-auto" type="submit">Apply</button>
        </div>
      </form>

      <p className="text-sm text-muted" role="status">{rows.length} result{rows.length === 1 ? '' : 's'}</p>

      {/* Table on wide screens */}
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">Characters ranked by {DIMENSION_LABELS[dim]}</caption>
          <thead className="bg-ink text-bg font-display text-base tracking-wide">
            <tr>
              <th scope="col" className="px-4 py-3 text-right">#</th>
              <th scope="col" className="px-2 py-3">Character</th>
              <th scope="col" className="px-2 py-3">Class</th>
              <th scope="col" className="px-2 py-3">{DIMENSION_LABELS[dim]}</th>
              <th scope="col" className="px-2 py-3" title="Change in rank over 7 days">7d</th>
              <th scope="col" className="px-2 py-3"><Tip id="tip-confidence" label="Confidence" tip={CONFIDENCE_TIP} /></th>
              <th scope="col" className="px-4 py-3"><Tip id="tip-dispute" label="Dispute" tip={DISPUTE_TIP} align="right" /></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {rows.map(({ c, v, s }, i) => (
              <tr key={v.id} className="hover:bg-raised">
                <td className={`font-display px-4 py-2 text-right text-2xl tabular ${i < 3 ? "text-accent" : "text-ink"}`}>{i + 1}</td>
                <td className="px-2 py-2">
                  <Link href={`/c/${c.slug}${v.is_default ? '' : `?v=${v.key}`}`} className="flex items-center gap-3">
                    <Avatar name={c.name} src={c.image_url} size={28} />
                    <span className="min-w-0">
                      <span className="block font-medium hover:text-accent">{c.name}</span>
                      <span className="block text-xs text-faint">{c.universe.name} · {v.label}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-2 py-2"><TierBadge tier={dim === 'overall' ? v.entry.tier : classOf(s.mu)} /></td>
                <td className="w-64 px-2 py-2"><ScoreRange compact mu={s.mu} low={s.low} high={s.high} /></td>
                <td className="px-2 py-2">{dim === 'overall' ? <RankChange change={v.entry.rank_change_7d} /> : '–'}</td>
                <td className="px-2 py-2"><ConfidenceBadge value={1 - (s.high - s.low) / 100} /></td>
                <td className="px-4 py-2"><DisputeBadge level={v.entry.dispute} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Cards on phones */}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted md:hidden">
        <Tip id="tip-confidence-m" label="Confidence" tip={CONFIDENCE_TIP} align="left" />
        <Tip id="tip-dispute-m" label="Dispute" tip={DISPUTE_TIP} />
      </p>
      <ol className="space-y-2 md:hidden">
        {rows.map(({ c, v, s }, i) => (
          <li key={v.id}>
            <Link href={`/c/${c.slug}${v.is_default ? '' : `?v=${v.key}`}`} className="card flex items-center gap-3 p-3">
              <span className="w-6 text-right text-sm font-semibold tabular text-muted">{i + 1}</span>
              <Avatar name={c.name} src={c.image_url} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block truncate text-xs text-faint">{c.universe.name}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <TierBadge tier={dim === 'overall' ? v.entry.tier : classOf(s.mu)} />
                  <ConfidenceBadge value={1 - (s.high - s.low) / 100} />
                  <DisputeBadge level={v.entry.dispute} />
                </span>
              </span>
              <span className="text-right">
                <span className="block text-lg font-semibold tabular">{Math.round(s.mu)}</span>
                <span className="block text-xs text-faint tabular">{Math.round(s.low)}–{Math.round(s.high)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <ClassScale />
      <p className="text-sm text-muted">Non-combat characters are listed separately on the <Link className="link" href="/icons">Icons list</Link>.</p>
    </div>
  );
}
