import type { Metadata } from 'next';
import Link from 'next/link';
import { TierBadge } from '@/components/ui';
import { defaultVersion, getRoster } from '@/lib/repo';
import { classOf, fmt } from '@/lib/scale';

export const metadata: Metadata = { title: 'Universes', description: 'Anime universes compared by their strongest character (ceiling) and their top ten (depth).' };
export const revalidate = 600;

export default async function Universes() {
  const { characters, universes } = await getRoster();
  const rows = universes.map((u) => {
    const cast = characters.filter((c) => c.universe.id === u.id && c.is_combatant)
      .map((c) => ({ c, v: defaultVersion(c) })).sort((a, b) => b.v.entry.overall - a.v.entry.overall);
    const top = cast.slice(0, 10);
    return {
      u, n: cast.length, best: cast[0],
      ceiling: cast[0]?.v.entry.overall ?? 0,
      depth: top.length ? top.reduce((s, x) => s + x.v.entry.overall, 0) / top.length : 0,
    };
  }).filter((r) => r.n > 0).sort((a, b) => b.ceiling - a.ceiling);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Universes</h1>
        <p className="mt-2 max-w-3xl text-muted">
          Two numbers, never merged. <strong className="text-ink">Ceiling</strong> is the strongest character&apos;s Overall score.
          {' '}<strong className="text-ink">Depth</strong> is the average of the top ten (or of everyone, for smaller casts here).
          Depth is only as good as the roster, so series with few characters listed look shallower than they are.
        </p>
      </header>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-faint">
            <tr><th scope="col" className="px-4 py-3">Universe</th><th scope="col" className="px-2 py-3">Cosmology</th>
              <th scope="col" className="px-2 py-3">Strongest</th><th scope="col" className="px-2 py-3 text-right">Ceiling</th>
              <th scope="col" className="px-2 py-3 text-right">Depth</th><th scope="col" className="px-4 py-3 text-right">Listed</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ u, n, best, ceiling, depth }) => (
              <tr key={u.id} className="hover:bg-raised">
                <th scope="row" className="px-4 py-2 text-left font-medium"><Link className="hover:text-accent" href={`/leaderboard?u=${u.slug}`}>{u.name}</Link></th>
                <td className="px-2 py-2 text-muted">{u.cosmology}</td>
                <td className="px-2 py-2"><Link className="hover:text-accent" href={`/c/${best.c.slug}`}>{best.c.name}</Link></td>
                <td className="px-2 py-2 text-right"><span className="mr-2 tabular">{fmt(ceiling, 0)}</span><TierBadge tier={classOf(ceiling)} /></td>
                <td className="px-2 py-2 text-right tabular">{fmt(depth, 0)}</td>
                <td className="px-4 py-2 text-right tabular text-muted">{n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
