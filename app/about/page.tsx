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
  return (
    <article className="mx-auto max-w-3xl space-y-8 leading-relaxed text-muted">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-ink">How scores work</h1>
        <p className="mt-3">Canon evidence sets the starting point. Weighted community votes move it. Every score is shown with
          the range it most likely falls in, so a settled ranking and a guess never look the same.</p>
        <p className="mt-2 text-sm">Scores last updated {roster.updatedAt ? roster.updatedAt.slice(0, 16).replace('T', ' ') + ' UTC' : 'never'}.
          {!roster.live && ' This is demo mode: no votes are counted yet, so every score is the evidence estimate.'}</p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-ink">1. What is ranked</h2>
        <p>Character <em>versions</em>, not characters. Goku in the Buu saga and Goku in the latest Super manga are different
          fighters, so each gets its own scores. Leaderboards show each character&apos;s strongest canon version by default.</p>
        <p>The standard matchup is: strongest canon versions, bloodlusted, no preparation, random location, win by any means.</p>
        <p>Characters who are not fighters are on the <Link className="link" href="/icons">Icons list</Link>, not the leaderboard.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-ink">2. Nine dimensions, scored separately</h2>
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
        <h2 className="text-xl font-semibold text-ink">3. The Power Index scale</h2>
        <p>Power differs by many orders of magnitude between a street fighter and a planet-buster, so the scale is logarithmic:
          about 10 points per class. A one-class gap means the stronger side should win about 88% of the time.</p>
        <p className="text-sm">{CLASSES.map(([lo, n]) => `${n} ${lo}+`).join(' · ')}</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-ink">4. The model</h2>
        <p>A Bayesian Bradley-Terry model, refitted nightly. Each version has a strength. The evidence score is the prior;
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
        <h2 className="text-xl font-semibold text-ink">5. What each number means</h2>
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
        <h2 className="text-xl font-semibold text-ink">6. Keeping votes honest</h2>
        <p>Each vote is weighted by the voter&apos;s <strong className="text-ink">trust</strong> (account age, activity spread across days
          and series), <strong className="text-ink">reputation</strong> (accuracy on settled &quot;gold&quot; matchups mixed into the queue) and the
          vote&apos;s own <strong className="text-ink">confidence</strong> (sub-second clicks and repeat hammering count for little).
          Sudden spikes of votes on one character are flagged; votes from brand-new accounts or a shared link that day are
          set aside until a moderator reviews them.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-ink">7. Where the evidence comes from</h2>
        <p>Members submit feats with a chapter, volume or episode reference. Moderators check the source and set the Power Index
          value it supports. Until a character has approved feats, the evidence score is a seed estimate from the editors, and the
          lore rating reflects that.</p>
      </section>
    </article>
  );
}
