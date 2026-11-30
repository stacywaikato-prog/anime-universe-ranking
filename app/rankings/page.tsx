import type { Metadata } from 'next';
import Link from 'next/link';
import { MyRankings } from '@/components/my-rankings';
import { getPublicRankings, getRoster } from '@/lib/repo';

export const metadata: Metadata = { title: 'Rankings', description: 'Build your own anime power ranking or tier list, keep it private or share it.' };
export const revalidate = 300;

export default async function Rankings() {
  const [pub, roster] = await Promise.all([getPublicRankings(), getRoster()]);
  const names = new Map(roster.characters.flatMap((c) => c.versions.map((v) => [v.id, c.name] as const)));
  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Rankings</h1>
          <p className="mt-2 max-w-2xl text-muted">Drag characters into your own order, or drop them into tiers. Every saved ranking also counts
            (lightly) toward the global index.</p>
        </div>
        <Link href="/rankings/edit" className="btn-primary">New ranking</Link>
      </header>
      <section>
        <h2 className="mb-3 text-xl font-semibold">Yours</h2>
        <MyRankings />
      </section>
      {roster.live && (
        <section>
          <h2 className="mb-3 text-xl font-semibold">Recent public rankings</h2>
          {pub.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {pub.map((r) => (
                <li key={r.id}><Link href={`/r/${r.share_slug}`} className="card block p-4 hover:border-accent">
                  <span className="block font-semibold">{r.title}</span>
                  <span className="block text-xs text-faint">{r.kind === 'tier' ? 'Tier list' : 'Ranking'} · {r.items.length} characters</span>
                  <span className="mt-1 block truncate text-sm text-muted">
                    {[...r.items].sort((a, b) => a.position - b.position).slice(0, 5).map((i) => names.get(i.version_id)).join(', ')}
                  </span>
                </Link></li>
              ))}
            </ul>
          ) : <p className="text-sm text-faint">No public rankings yet.</p>}
        </section>
      )}
    </div>
  );
}
