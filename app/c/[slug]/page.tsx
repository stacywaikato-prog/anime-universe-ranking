import { NewsList } from '@/components/news';
import { getCharacterNews } from '@/lib/news';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Radar, Sparkline } from '@/components/charts';
import { FeatForm } from '@/components/feat-form';
import { Avatar, ConfidenceBadge, DisputeBadge, ScoreRange, Stat, TierBadge } from '@/components/ui';
import { IS_LIVE, SITE_URL } from '@/lib/config';
import { defaultVersion, getCharacter, getFeats, getHistory, getRoster } from '@/lib/repo';
import { fmt, sigmaOf, winProbability } from '@/lib/scale';
import { DIMENSIONS, DIMENSION_HELP, DIMENSION_LABELS, LOG_SCALE } from '@/lib/types';

type Params = Promise<{ slug: string }>;
type SP = Promise<{ v?: string }>;

export const revalidate = 600;

export async function generateStaticParams() {
  // If the database is unreachable at build time, deploy anyway: pages render on first request.
  try {
    return (await getRoster()).characters.map((c) => ({ slug: c.slug }));
  } catch (e) {
    console.warn('prerender skipped:', e);
    return [];
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const c = await getCharacter((await params).slug);
  if (!c) return {};
  const v = defaultVersion(c);
  const rank = v.entry.rank ? `#${v.entry.rank}, ` : '';
  return {
    title: `${c.name} power level`,
    description: `${c.name} (${c.universe.name}): ${rank}${v.entry.tier} class, Overall ${Math.round(v.entry.overall)} (likely ${Math.round(v.entry.overall_low)}–${Math.round(v.entry.overall_high)}). ${c.description}`.slice(0, 300),
    alternates: { canonical: `/c/${c.slug}` },
  };
}

export default async function CharacterPage({ params, searchParams }: { params: Params; searchParams: SP }) {
  const { slug } = await params;
  const sp = await searchParams;
  const c = await getCharacter(slug);
  if (!c) notFound();
  const v = c.versions.find((x) => x.key === sp.v) ?? defaultVersion(c);
  const e = v.entry;
  const [history, feats, roster, news] = await Promise.all([getHistory(v.id), getFeats(v.id), getRoster(), getCharacterNews(c.id, c.universe.id)]);

  const me = { mu: e.overall, sigma: sigmaOf(e.overall_low, e.overall_high) };
  const others = roster.characters
    .filter((o) => o.is_combatant && o.id !== c.id)
    .map((o) => ({ o, ov: defaultVersion(o) }))
    .sort((a, b) => Math.abs(a.ov.entry.overall - e.overall) - Math.abs(b.ov.entry.overall - e.overall))
    .slice(0, 6)
    .sort((a, b) => b.ov.entry.overall - a.ov.entry.overall);

  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Person', name: c.name, description: c.description,
    url: `${SITE_URL}/c/${c.slug}`, ...(c.image_url ? { image: c.image_url } : {}),
    subjectOf: { '@type': 'CreativeWork', name: c.universe.name },
  };

  return (
    <article className="space-y-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <header className="flex flex-col gap-6 sm:flex-row">
        <Avatar name={c.name} src={c.image_url} size={200} eager />
        <div className="flex-1 space-y-3">
          <p className="text-sm text-muted"><Link className="link" href={`/leaderboard?u=${c.universe.slug}`}>{c.universe.name}</Link></p>
          <h1 className="text-5xl sm:text-6xl">{c.name}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {c.is_combatant ? <TierBadge tier={e.tier} /> : <span className="chip">Non-combat character</span>}
            {e.rank && v.is_default && <span className="chip">Rank #{e.rank}</span>}
            <DisputeBadge level={e.dispute} />
            {c.tags.includes('hidden-gem') && <span className="chip">Hidden gem</span>}
          </div>
          <p className="max-w-2xl text-lg leading-relaxed text-muted">{c.description}</p>
          {c.versions.length > 1 && (
            <nav aria-label="Versions" className="flex flex-wrap gap-2">
              {c.versions.map((x) => (
                <Link key={x.id} href={`/c/${c.slug}${x.is_default ? '' : `?v=${x.key}`}`}
                  aria-current={x.id === v.id ? 'page' : undefined}
                  className="chip cursor-pointer hover:bg-raised aria-[current=page]:bg-ink aria-[current=page]:text-bg">
                  {x.label}: {Math.round(x.entry.overall)}
                </Link>
              ))}
            </nav>
          )}
          {c.versions.length === 1 && <p className="text-sm text-faint">Version: {v.label}</p>}
        </div>
      </header>

      {!c.is_combatant && (
        <p className="card p-4 text-sm text-muted">
          {c.name} is an iconic character but not a fighter, so they are kept out of power rankings.
          The scores below are for reference; Intelligence and Battle IQ are the meaningful ones.
        </p>
      )}

      <section aria-labelledby="scores">
        <h2 id="scores" className="sr-only">Scores</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Overall" value={<>{fmt(e.overall, 0)} <span className="text-sm font-normal text-muted">({fmt(e.overall_low, 0)}–{fmt(e.overall_high, 0)})</span></>}
            hint="Posterior: evidence prior updated by weighted votes" />
          <Stat label="Power rating (evidence)" value={fmt(e.power_rating, 0)} hint="From canon feats and statements only" />
          <Stat label="Community rating" value={e.community_rating === null ? <span className="text-base text-muted">Not enough votes</span> : fmt(e.community_rating, 0)}
            hint="From weighted votes only" />
          <Stat label="Lore gap" value={e.lore_gap === null ? '—' : `${e.lore_gap > 0 ? '+' : ''}${fmt(e.lore_gap, 0)}`}
            hint="Community minus evidence. Above ±10 is flagged." />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
          <span>Confidence: <ConfidenceBadge value={e.confidence} /></span>
          <span>Lore rating: {fmt(e.lore_rating, 0)}/100</span>
          <span>{e.n_votes} votes and rankings counted</span>
          {c.popularity !== null && <span>Popularity: {c.popularity.toLocaleString()} AniList favourites (not used in power)</span>}
        </div>
      </section>

      <section className="grid gap-8 lg:grid-cols-[340px_1fr]" aria-labelledby="dims">
        <div>
          <h2 id="dims" className="mb-3 text-xl font-semibold">Dimensions</h2>
          <Radar dims={e.dimensions} />
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-ink text-bg font-display text-base tracking-wide">
              <tr><th scope="col" className="px-4 py-3">Dimension</th><th scope="col" className="px-2 py-3">Score (80% range)</th>
                <th scope="col" className="px-2 py-3">Evidence</th><th scope="col" className="px-4 py-3">Community</th></tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {DIMENSIONS.map((d) => {
                const s = e.dimensions[d];
                return (
                  <tr key={d}>
                    <th scope="row" className="px-4 py-2 text-left font-medium" title={DIMENSION_HELP[d]}>
                      {DIMENSION_LABELS[d]}
                      <span className="block text-xs font-normal text-faint">{LOG_SCALE.includes(d) ? 'Power Index' : '0–100 rating'}</span>
                    </th>
                    <td className="w-64 px-2 py-2"><ScoreRange compact mu={s.mu} low={s.low} high={s.high} /></td>
                    <td className="px-2 py-2 tabular">{fmt(s.power, 0)}</td>
                    <td className="px-4 py-2 tabular">{fmt(s.community, 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {c.abilities.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl">Abilities</h2>
          <ul className="flex flex-wrap gap-2">{c.abilities.map((a) => <li key={a} className="chip">{a}</li>)}</ul>
        </section>
      )}

      {c.is_combatant && (
        <section>
          <h2 className="mb-1 text-xl">Closest matchups</h2>
          <p className="mb-3 text-sm text-muted">Predicted from current scores. Disagree? Vote on the comparison page.</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {others.map(({ o, ov }) => {
              const p = winProbability(me, { mu: ov.entry.overall, sigma: sigmaOf(ov.entry.overall_low, ov.entry.overall_high) });
              return (
                <li key={o.id}>
                  <Link href={`/compare?a=${c.slug}&b=${o.slug}`} className="card flex items-center gap-3 p-3 hover:border-accent">
                    <Avatar name={o.name} src={o.image_url} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">vs {o.name}</span>
                      <span className="block truncate text-xs text-faint">{o.universe.name}</span>
                    </span>
                    <span className="text-right text-sm tabular">{Math.round(p * 100)}%<span className="block text-xs text-faint">to win</span></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {news.length > 0 && (
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-2xl">In the news</h2>
            <Link className="link text-sm" href="/news">All news</Link>
          </div>
          <NewsList items={news} characters={roster.characters.map((x) => ({ id: x.id, slug: x.slug, name: x.name }))} />
        </section>
      )}

      <section>
        <h2 className="mb-3 text-xl">Score history</h2>
        {IS_LIVE ? <Sparkline points={history} /> : <p className="text-sm text-faint">History is recorded after each hourly update on the live site.</p>}
      </section>

      <section>
        <h2 className="mb-1 text-xl">Evidence</h2>
        <p className="mb-3 text-sm text-muted">
          Sourced feats approved by moderators set the evidence score. Until a character has approved feats,
          the evidence score is a seed estimate.
        </p>
        {feats.length > 0 ? (
          <ul className="space-y-2">
            {feats.map((f) => (
              <li key={f.id} className="card p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip">{DIMENSION_LABELS[f.dimension]}</span>
                  {f.value_index !== null && <span className="chip">supports {Math.round(f.value_index)}</span>}
                  {f.status !== 'approved' && <span className="chip text-warn">{f.status} (only you can see this)</span>}
                </div>
                <p className="mt-2">{f.description}</p>
                <p className="mt-1 text-xs text-faint">
                  {f.source_ref}{f.source_url && <> · <a className="link" href={f.source_url} rel="nofollow noopener ugc">source</a></>}
                </p>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-faint">No approved feats yet.</p>}
        <FeatForm versionId={v.id} live={IS_LIVE} />
      </section>
    </article>
  );
}
