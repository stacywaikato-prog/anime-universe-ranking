import type { Metadata } from 'next';
import Link from 'next/link';
import { getRoster } from '@/lib/repo';
import { CLASSES } from '@/lib/scale';
import { DIMENSIONS, DIMENSION_HELP, DIMENSION_LABELS, LOG_SCALE } from '@/lib/types';

export const metadata: Metadata = {
  title: 'How scores work',
  description: 'The Anime Power Index method: evidence priors, weighted pairwise votes, a Bayesian Bradley-Terry model and visible uncertainty.',
};

export default async function About() {
  const roster = await getRoster();
  // One well-known example per class: the most popular ranked fighter whose score falls in that band.
  const examples = roster.characters
    .filter((c) => c.is_combatant)
    .map((c) => ({ slug: c.slug, name: c.name, pop: c.popularity ?? 0, overall: (c.versions.find((v) => v.is_default) ?? c.versions[0])?.entry?.overall ?? -1 }))
    .sort((a, b) => b.pop - a.pop);
  return (
    <article className="mx-auto max-w-3xl space-y-8 leading-relaxed text-muted">
      <header>
        <h1 className="text-5xl sm:text-6xl">How scores work</h1>
        <p className="mt-3">Canon evidence sets the starting point. Weighted community votes move it. Every score is shown with
          the range it most likely falls in, so a settled ranking and a guess never look the same.</p>
        <p className="mt-2 text-sm">Scores last updated {roster.updatedAt ? roster.updatedAt.slice(0, 16).replace('T', ' ') + ' UTC' : 'never'}.
          {!roster.live && ' This is demo mode: no votes are counted yet, so every score is the evidence estimate.'}</p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl text-ink">1. What is ranked</h2>
        <p>Character <em>versions</em>, not characters. Goku in the Buu saga and Goku in the latest Super manga are different
          fighters, so each gets its own scores. Leaderboards show each character&apos;s strongest canon version by default.</p>
        <p>The standard matchup is: strongest canon versions, bloodlusted, no preparation, random location, win by any means.</p>
        <p>Characters who are not fighters are on the <Link className="link" href="/icons">Icons list</Link>, not the leaderboard.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl text-ink">2. Nine dimensions, scored separately</h2>
        <ul className="space-y-1">
          {DIMENSIONS.map((d) => (
            <li key={d}><strong className="text-ink">{DIMENSION_LABELS[d]}</strong> — {DIMENSION_HELP[d]}
              {' '}<span className="text-faint">({LOG_SCALE.includes(d) ? 'Power Index' : '0–100'})</span></li>
          ))}
        </ul>
        <p>Overall Power has its own &quot;who wins?&quot; votes. It is not an average of the others, because a time-stopper
          with low attack can still win.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl text-ink">3. The Power Index scale</h2>
        <p>Power differs by many orders of magnitude between a street fighter and a planet-buster, so the scale is logarithmic:
          about 10 points per class. A one-class gap means the stronger side should win about 88% of the time.</p>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Power Index classes, their score bands and an example from the current Top 100</caption>
            <thead className="bg-ink text-bg font-display text-base tracking-wide">
              <tr>
                <th scope="col" className="px-4 py-2 text-left">Class</th>
                <th scope="col" className="px-2 py-2 text-left">Score</th>
                <th scope="col" className="px-4 py-2 text-left">Example right now</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-ink">
              {CLASSES.filter(([lo]) => lo > 0).map(([lo, name], i, all) => {
                const hi = all[i + 1]?.[0];
                const ex = examples.find((x) => x.overall >= lo && (hi === undefined || x.overall < hi));
                return (
                  <tr key={name}>
                    <th scope="row" className="px-4 py-2 text-left font-bold">{name}</th>
                    <td className="px-2 py-2 tabular">{hi === undefined ? `${lo}+` : `${lo}–${hi - 1}`}</td>
                    <td className="px-4 py-2">{ex ? <Link className="link" href={`/c/${ex.slug}`}>{ex.name}</Link> : <span className="text-muted">None yet</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p><strong className="text-ink">How votes move a score:</strong> every character starts from its evidence score. Each
          head-to-head vote shifts the two fighters towards whoever voters picked, weighted by the voter&apos;s trust and
          track record (section 6). A few votes barely move a well-evidenced score; many consistent votes can move it a whole
          class, and the range narrows as they agree.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl text-ink">4. The model</h2>
        <p>A Bayesian Bradley-Terry model, refitted every hour. Each version has a strength. The evidence score is the prior;
          every vote is evidence about the gap between two strengths. With few votes the evidence dominates; with many good
          votes the community does. A version with a tight, well-sourced evidence score is hard to drag around.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong className="text-ink">Pairwise votes</strong> are the main signal. &quot;Too close to call&quot; counts as a tie; &quot;don&apos;t know&quot; counts as nothing.</li>
          <li><strong className="text-ink">Personal rankings</strong> count as a Plackett-Luce ordering, capped so one list weighs like about 10 votes.</li>
          <li><strong className="text-ink">Tier lists</strong> become higher-tier-beats-lower-tier comparisons, capped at about 5 votes per list.</li>
          <li><strong className="text-ink">Franchise bias</strong>: each voter gets a small bias term per series, which soaks up some of &quot;my favourite always wins&quot;.</li>
        </ul>
        <p>Why not Elo? Elo is built for players whose skill changes, so the order of votes moves ratings. A character version&apos;s
          power does not change, and nobody should gain rank by voting first. Chatbot Arena made the same switch for the same reason.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl text-ink">5. What each number means</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong className="text-ink">Overall</strong>: the model&apos;s best estimate, with an 80% range.</li>
          <li><strong className="text-ink">Power rating</strong>: evidence only. <strong className="text-ink">Community rating</strong>: votes only (shown after 10 votes).</li>
          <li><strong className="text-ink">Lore gap</strong>: community minus evidence. Big gaps are where fans and canon disagree.</li>
          <li><strong className="text-ink">Confidence</strong>: 1 − (range width ÷ 100).</li>
          <li><strong className="text-ink">Dispute</strong>: combines close-vote splits, the lore gap and uncertainty.</li>
          <li><strong className="text-ink">Popularity</strong> is shown for interest and never feeds a power score.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl text-ink">6. Keeping votes honest</h2>
        <p>Each vote is weighted by the voter&apos;s <strong className="text-ink">trust</strong> (account age, activity spread across days
          and series), <strong className="text-ink">reputation</strong> (accuracy on settled &quot;gold&quot; matchups mixed into the queue) and the
          vote&apos;s own <strong className="text-ink">confidence</strong> (sub-second clicks and repeat hammering count for little).
          Sudden spikes of votes on one character are flagged; votes from brand-new accounts or a shared link that day are
          set aside until a moderator reviews them.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl text-ink">7. Where the evidence comes from</h2>
        <p>Members submit feats with a chapter, volume or episode reference. Moderators check the source and set the Power Index
          value it supports. Until a character has approved feats, the evidence score is a seed estimate from the editors, and the
          lore rating reflects that.</p>
      </section>
    </article>
  );
}
