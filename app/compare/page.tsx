import type { Metadata } from 'next';
import Link from 'next/link';
import { Radar } from '@/components/charts';
import { CompareVote } from '@/components/compare-vote';
import { Avatar, ConfidenceBadge, TierBadge } from '@/components/ui';
import { defaultVersion, getPairStats, getRoster } from '@/lib/repo';
import { fmt, sigmaOf, winProbability } from '@/lib/scale';
import { DIMENSIONS, DIMENSION_LABELS } from '@/lib/types';

type SP = Promise<{ a?: string; b?: string; av?: string; bv?: string }>;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  const { characters } = await getRoster();
  const a = characters.find((c) => c.slug === sp.a), b = characters.find((c) => c.slug === sp.b);
  if (!a || !b) return { title: 'Compare characters' };
  return {
    title: `${a.name} vs ${b.name}`,
    description: `Who wins, ${a.name} or ${b.name}? Side-by-side power dimensions, predicted odds and the community vote.`,
    alternates: { canonical: `/compare?a=${a.slug}&b=${b.slug}` },
  };
}

export default async function Compare({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { characters } = await getRoster();
  const fighters = characters.filter((c) => c.is_combatant).sort((x, y) => x.name.localeCompare(y.name));
  const a = fighters.find((c) => c.slug === sp.a);
  const b = fighters.find((c) => c.slug === sp.b);
  const av = a && (a.versions.find((v) => v.key === sp.av) ?? defaultVersion(a));
  const bv = b && (b.versions.find((v) => v.key === sp.bv) ?? defaultVersion(b));

  const picker = (
    <form className="card grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto]" aria-label="Choose two characters">
      <label className="space-y-1"><span className="label">Character A</span>
        <select className="input" name="a" defaultValue={sp.a ?? ''} required>
          <option value="" disabled>Choose…</option>
          {fighters.map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.universe.name})</option>)}
        </select></label>
      <label className="space-y-1"><span className="label">Character B</span>
        <select className="input" name="b" defaultValue={sp.b ?? ''} required>
          <option value="" disabled>Choose…</option>
          {fighters.map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.universe.name})</option>)}
        </select></label>
      <button className="btn-primary self-end" type="submit">Compare</button>
    </form>
  );

  if (!a || !b || !av || !bv || a.id === b.id) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold tracking-tight">Compare</h1>
        <p className="text-muted">Pick two characters to see every dimension side by side, the predicted odds and how the community voted.</p>
        {picker}
      </div>
    );
  }

  const pa = { mu: av.entry.overall, sigma: sigmaOf(av.entry.overall_low, av.entry.overall_high) };
  const pb = { mu: bv.entry.overall, sigma: sigmaOf(bv.entry.overall_low, bv.entry.overall_high) };
  const p = winProbability(pa, pb);
  const stats = await getPairStats(av.id, bv.id);
  const total = stats ? stats.a_wins + stats.b_wins + stats.ties : 0;

  const versionLinks = (c: typeof a, cur: typeof av, param: 'av' | 'bv') => c.versions.length > 1 && (
    <div className="flex flex-wrap justify-center gap-1">
      {c.versions.map((v) => {
        const q = new URLSearchParams({ a: a.slug, b: b.slug, av: param === 'av' ? v.key : av.key, bv: param === 'bv' ? v.key : bv.key });
        return <Link key={v.id} href={`/compare?${q}`} aria-current={v.id === cur.id ? 'page' : undefined}
          className="chip aria-[current=page]:border-accent aria-[current=page]:text-ink">{v.label}</Link>;
      })}
    </div>
  );

  const head = (c: typeof a, v: typeof av, param: 'av' | 'bv') => (
    <div className="flex flex-col items-center gap-2 text-center">
      <Avatar name={c.name} src={c.image_url} size={96} />
      <Link href={`/c/${c.slug}`} className="text-lg font-semibold hover:text-accent">{c.name}</Link>
      <span className="text-xs text-muted">{c.universe.name}</span>
      <TierBadge tier={v.entry.tier} />
      {versionLinks(c, v, param)}
    </div>
  );

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">{a.name} vs {b.name}</h1>
      <section className="card p-6">
        <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-4">
          {head(a, av, 'av')}
          <div className="self-center text-center">
            <div className="text-3xl font-bold tabular">{Math.round(p * 100)}%</div>
            <div className="text-xs text-muted">chance {a.name.split(' ')[0]} wins</div>
          </div>
          {head(b, bv, 'bv')}
        </div>
        <div className="mt-6 h-3 overflow-hidden rounded-full bg-raised" role="img" aria-label={`Predicted: ${a.name} ${Math.round(p * 100)}%, ${b.name} ${Math.round((1 - p) * 100)}%`}>
          <div className="h-full bg-accent" style={{ width: `${p * 100}%` }} />
        </div>
        <p className="mt-2 text-xs text-faint">Prediction from current scores and their uncertainty. Standard conditions: strongest canon versions, bloodlusted, no prep.</p>
      </section>

      <section className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <div>
          <Radar dims={av.entry.dimensions} compare={bv.entry.dimensions} />
          <p className="text-xs text-muted"><span className="text-accent">Solid</span>: {a.name} · <span className="text-[#7aa7ff]">dashed</span>: {b.name}</p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-faint">
              <tr><th scope="col" className="px-4 py-3 text-left">Dimension</th><th scope="col" className="px-2 py-3 text-right">{a.name}</th>
                <th scope="col" className="px-4 py-3 text-right">{b.name}</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {DIMENSIONS.map((d) => {
                const x = av.entry.dimensions[d], y = bv.entry.dimensions[d];
                const overlap = x.low <= y.high && y.low <= x.high;
                return (
                  <tr key={d}>
                    <th scope="row" className="px-4 py-2 text-left font-medium">{DIMENSION_LABELS[d]}</th>
                    <td className={`px-2 py-2 text-right tabular ${!overlap && x.mu > y.mu ? 'font-semibold text-accent' : ''}`}>
                      {fmt(x.mu, 0)} <span className="text-xs text-faint">({fmt(x.low, 0)}–{fmt(x.high, 0)})</span></td>
                    <td className={`px-4 py-2 text-right tabular ${!overlap && y.mu > x.mu ? 'font-semibold text-accent' : ''}`}>
                      {fmt(y.mu, 0)} <span className="text-xs text-faint">({fmt(y.low, 0)}–{fmt(y.high, 0)})</span></td>
                  </tr>
                );
              })}
              <tr><th scope="row" className="px-4 py-2 text-left font-medium">Confidence</th>
                <td className="px-2 py-2 text-right"><ConfidenceBadge value={av.entry.confidence} /></td>
                <td className="px-4 py-2 text-right"><ConfidenceBadge value={bv.entry.confidence} /></td></tr>
            </tbody>
          </table>
          <p className="px-4 py-2 text-xs text-faint">Highlighted where the likely ranges do not overlap.</p>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="text-xl font-semibold">Community vote</h2>
        {stats && total > 0 ? (
          <p className="mt-2 text-muted">{total} weighted votes so far: {a.name} {Math.round(100 * stats.a_wins / total)}%,
            {' '}{b.name} {Math.round(100 * stats.b_wins / total)}%, too close {Math.round(100 * stats.ties / total)}%.</p>
        ) : <p className="mt-2 text-muted">No votes on this exact matchup yet.</p>}
        <CompareVote a={{ id: av.id, name: a.name }} b={{ id: bv.id, name: b.name }} />
      </section>
      {picker}
    </div>
  );
}
