import Link from 'next/link';

const TABS = [
  ['power', '/leaderboard', 'Power Index'],
  ['fans', '/leaderboard/fans', 'Fan Vote'],
  ['compare', '/versus', 'Compare rankings'],
] as const;

/** The three ways to look at rankings, as tabs. */
export function BoardTabs({ current }: { current: (typeof TABS)[number][0] }) {
  return (
    <nav aria-label="Leaderboards" className="flex flex-wrap gap-2">
      {TABS.map(([k, href, label]) => (
        <Link key={k} href={href} aria-current={current === k ? 'page' : undefined}
          className="border-2 border-ink px-4 py-2 font-display text-xl tracking-wide hover:bg-raised aria-[current=page]:bg-ink aria-[current=page]:text-bg">
          {label}
        </Link>
      ))}
    </nav>
  );
}
