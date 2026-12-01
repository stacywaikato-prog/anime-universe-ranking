import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Avatar } from '@/components/ui';
import { allRefs, getRankingBySlug } from '@/lib/repo';
import { TIERS } from '@/lib/types';

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const r = await getRankingBySlug((await params).slug);
  if (!r) return { title: 'Ranking not found' };
  return { title: r.title, description: `${r.kind === 'tier' ? 'Tier list' : 'Power ranking'} of ${r.items.length} anime characters.`,
           robots: r.visibility === 'public' ? undefined : { index: false } };
}

export default async function SharedRanking({ params }: { params: Params }) {
  const r = await getRankingBySlug((await params).slug);
  if (!r) notFound();
  const pool = await allRefs({ allVersions: true });
  const byId = new Map(pool.map((p) => [p.id, p]));
  const global = new Map(pool.filter((p) => p.is_default).sort((a, b) => b.overall - a.overall).map((p, i) => [p.id, i + 1]));
  const items = [...r.items].sort((a, b) => a.position - b.position).filter((i) => byId.has(i.version_id));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{r.title}</h1>
        <p className="mt-1 text-sm text-muted">{r.author ? `By ${r.author} · ` : ''}{r.kind === 'tier' ? 'Tier list' : 'Ranking'} · updated {new Date(r.updated_at).toLocaleDateString()}</p>
        {r.is_owner && <Link className="btn-ghost mt-3" href={`/rankings/edit?id=${r.id}`}>Edit</Link>}
      </header>
      {r.kind === 'ordered' ? (
        <ol className="card divide-y divide-rule">
          {items.map((i, n) => {
            const v = byId.get(i.version_id)!;
            const g = global.get(v.id);
            return (
              <li key={i.version_id} className="flex items-center gap-3 px-4 py-2">
                <span className="w-7 text-right font-semibold tabular text-muted">{n + 1}</span>
                <Avatar name={v.name} src={v.image_url} size={28} />
                <Link className="flex-1 hover:text-accent" href={`/c/${v.slug}`}>{v.name}</Link>
                {g && <span className="text-xs text-faint">global #{g}</span>}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="space-y-2">
          {TIERS.map((t) => {
            const inT = items.filter((i) => i.tier === t);
            return (
              <section key={t} className="card flex gap-3 p-3">
                <h2 className="w-10 shrink-0 text-lg font-bold">{t}</h2>
                <ul className="flex flex-wrap gap-2">
                  {inT.map((i) => { const v = byId.get(i.version_id)!; return (
                    <li key={v.id}><Link href={`/c/${v.slug}`} className="chip hover:text-ink">{v.name}</Link></li>); })}
                  {!inT.length && <li className="text-sm text-faint">—</li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      <Link className="btn-primary" href="/rankings/edit">Make your own</Link>
    </div>
  );
}
