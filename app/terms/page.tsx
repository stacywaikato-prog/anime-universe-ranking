import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Terms of Use',
  description: 'The rules for using Anime Power Index: accounts, votes, posts, moderation and content.',
};

const UPDATED = '3 December 2026';

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-2">
      <h2 className="text-3xl">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export default function Terms() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 leading-relaxed">
      <header className="space-y-3">
        <h1 className="text-5xl sm:text-6xl">Terms of Use</h1>
        <p className="text-muted">Last updated {UPDATED}. By using Anime Power Index or signing in, you agree to these terms and the{' '}
          <Link className="link" href="/rules">forum rules</Link>.</p>
      </header>

      <Section id="about" title="What this site is">
        <p>Anime Power Index is a free, unofficial fan project run from New Zealand. It isn&apos;t connected to AniList, any publisher,
          studio or creator. Rankings are fan opinions and estimates, made for fun and debate. They aren&apos;t official statements about
          any series.</p>
      </Section>

      <Section id="age" title="Who can use it">
        <p>Anyone can browse. To create an account, vote while signed in or post, you must be <b>13 or older</b>. Google and Discord, which
          we use for sign-in, have the same minimum age. If we learn an account belongs to someone under 13, we&apos;ll remove it.</p>
      </Section>

      <Section id="accounts" title="Your account">
        <ul className="list-disc space-y-1 pl-6">
          <li>One account per person. You&apos;re responsible for what happens on it.</li>
          <li>Pick a handle and display name that don&apos;t impersonate anyone or break the forum rules.</li>
          <li>You can delete your account at any time from <Link className="link" href="/account">Edit profile</Link>. What&apos;s kept and
            what&apos;s removed is set out in the <Link className="link" href="/privacy">privacy notice</Link>.</li>
        </ul>
      </Section>

      <Section id="votes" title="Fair voting">
        <p>Vote honestly, as yourself. Don&apos;t use extra accounts, bots or scripts, and don&apos;t organise others to mass-vote. The ranking
          weights votes by account trust and detects brigades. We may discount or remove votes, and suspend accounts, that we believe
          were cast to manipulate results.</p>
      </Section>

      <Section id="content" title="What you post">
        <ul className="list-disc space-y-1 pl-6">
          <li>You keep ownership of what you write. By posting, you let us show it on the site and keep showing it until you delete it or
            your account.</li>
          <li>Forum posts, your profile and the ranking built from your votes are public unless you hide your ranking. Your individual
            votes are never shown.</li>
          <li>Only post things you have the right to share, and nothing illegal, harmful or against the <Link className="link" href="/rules">forum rules</Link>.</li>
        </ul>
      </Section>

      <Section id="moderation" title="Moderation">
        <p>We can remove or hide posts, lock threads, give strikes, switch off posting or remove accounts that break these terms or the
          forum rules. Some of this happens automatically, such as blocked words and hiding a post after several reports. A person
          reviews the reports, and you can ask in <Link className="link" href="/forum?c=site">Site feedback</Link> if you think we got
          something wrong.</p>
      </Section>

      <Section id="complaints" title="Reporting harmful content">
        <p>Use <b>Report</b> on any post, or post in <Link className="link" href="/forum?c=site">Site feedback</Link>. We aim to review
          reports within 48 hours. If content seriously harms you, you can also contact{' '}
          <a className="link" href="https://netsafe.org.nz/" target="_blank" rel="noopener noreferrer">Netsafe</a>, New Zealand&apos;s approved
          agency under the Harmful Digital Communications Act.</p>
      </Section>

      <Section id="copyright" title="Characters, art and news">
        <p>Characters and their artwork belong to their creators and rights holders. Character data and images come from{' '}
          <a className="link" href="https://anilist.co" target="_blank" rel="noopener noreferrer">AniList</a>. News shows headlines and short
          excerpts with a link to each publisher; the stories belong to them. If you hold rights in something shown here and want it
          changed or removed, send a <Link className="link" href="/contact?about=takedown">takedown request</Link> and we&apos;ll remove it, usually within 48 hours.</p>
      </Section>

      <Section id="liability" title="No guarantees">
        <p>The site is provided free and as it is. It may change, have errors or go offline, and we may remove features or content. To the
          extent New Zealand law allows, we aren&apos;t liable for losses from using it. Nothing here limits rights you have under the
          Consumer Guarantees Act or other law that can&apos;t be excluded.</p>
      </Section>

      <Section id="changes" title="Changes">
        <p>We may update these terms. The date at the top shows the latest version, and big changes will be announced on the site. If you
          keep using the site after a change, you accept the new terms. New Zealand law applies.</p>
      </Section>
    </article>
  );
}
