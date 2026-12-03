import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Forum rules',
  description: 'How to argue power scaling on Anime Power Index without ruining it for everyone.',
};

const RULES: [string, React.ReactNode][] = [
  ['Argue the fight, not the person',
    <>Disagree as hard as you like about who wins. No insults, harassment, threats, slurs or hate aimed at anyone, on the site or off it.
      &quot;Your take is wrong because…&quot; is fine. &quot;You&apos;re an idiot&quot; isn&apos;t.</>],
  ['Back it up with feats',
    <>Power scaling runs on evidence. When you make a claim, point to the chapter, episode or volume. &quot;Trust me&quot; isn&apos;t a feat.</>],
  ['Mark your spoilers',
    <>Put the series and how far you&apos;re spoiling in the title, like <i>[Spoilers: JJK ch. 236]</i>. Nothing from the last two weeks of
      releases in a title without that tag.</>],
  ['No piracy',
    <>No links to illegal streams, scanlation sites or downloads. Link to official sources (Crunchyroll, VIZ, Manga Plus and so on) or just
      name the chapter.</>],
  ['Keep it safe for everyone',
    <>No sexual or explicit content. Never post anything that sexualises a character who is a child or looks like one. That gets an
      instant ban.</>],
  ['No spam, ads or vote brigading',
    <>No advertising, referral links or repeat posting. Don&apos;t organise groups to mass-vote for a character, here or on other sites.
      The ranking spots brigades and discounts those votes anyway.</>],
  ['Keep personal info private',
    <>Don&apos;t post anyone&apos;s real name, address, photos or other personal details, including your own.</>],
  ['Stay on topic',
    <>Anime, manga, manhwa, manhua and the site itself. Leave real-world politics and religion out. Pick the right category for your thread.</>],
  ['Report it, don’t fight it',
    <>If a post breaks the rules, use <b>Report</b> and move on. Arguing with a rule-breaker usually makes it worse.</>],
];

export default function Rules() {
  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-3">
        <h1 className="text-5xl sm:text-6xl">Forum rules</h1>
        <p className="text-lg text-muted">Short version: argue about characters, not with people, and bring receipts.</p>
      </header>

      <ol className="space-y-4">
        {RULES.map(([title, body], i) => (
          <li key={title} className="card flex gap-4 p-4">
            <span className="font-display w-8 shrink-0 text-4xl leading-none text-accent">{i + 1}</span>
            <div><h2 className="text-2xl">{title}</h2><p className="mt-1">{body}</p></div>
          </li>
        ))}
      </ol>

      <section className="space-y-3">
        <h2 className="text-3xl">What happens if you break them</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Posts with blocked words are refused automatically, with a message telling you why.</li>
          <li>New accounts can post links after 3 days, which keeps spam bots out.</li>
          <li>When 3 different people report a post, it&apos;s hidden until a moderator checks it.</li>
          <li>Each post a moderator removes is a <b>strike</b>. If a removal was a mistake, the strike comes off when the post is restored.</li>
          <li>At <b>3 strikes</b>, posting is switched off for your account. You can still vote and browse.</li>
          <li>Serious breaches (threats, sexual content involving minors, doxxing) mean the account is removed straight away, and we may report it.</li>
        </ul>
        <p className="caption-box text-sm">You must be 13 or older to post. See the <Link className="link" href="/terms">Terms of Use</Link>.</p>
      </section>
    </article>
  );
}
