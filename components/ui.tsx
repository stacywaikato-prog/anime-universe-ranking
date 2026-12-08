import Link from 'next/link';
import { classOf, confidenceLabel, fmt } from '@/lib/scale';

/** Class colours run cool (weak) to warm (strong). Used only for tiers. */
const TIER_COLOR: Record<string, string> = {
  Human: '#8a8a8a', Street: '#6b7f99', Building: '#2f6fe0', City: '#1597c4', Continent: '#119a7a',
  Planet: '#4f9a2a', Star: '#c9a400', Galaxy: '#e07a00', Universe: '#d7000f', Multiverse: '#c2187a',
  Outerversal: '#7a2bd6',
};

export function TierBadge({ tier }: { tier: string }) {
  const first = tier.split('–')[0];
  const c = TIER_COLOR[first] ?? '#888';
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap border border-ink py-0.5 pl-1 pr-2 text-xs font-bold text-ink"
      title={tier.includes('–') ? 'Disputed: the likely range crosses a class boundary' : `${tier} class`}>
      <span aria-hidden className="h-3 w-3 shrink-0" style={{ background: c }} />
      {tier}
    </span>
  );
}

export function DisputeBadge({ level }: { level: 'Low' | 'Medium' | 'High' }) {
  const c = level === 'High' ? 'bg-ink text-bg font-bold' : level === 'Medium' ? 'border-2 font-bold' : 'text-muted';
  return <span className={`chip ${c}`} title="How much the community debates this ranking">Dispute: {level}</span>;
}

export function ConfidenceBadge({ value }: { value: number }) {
  const label = confidenceLabel(value);
  const c = label === 'High' ? 'text-good' : label === 'Medium' ? 'text-warn' : 'text-bad';
  return <span className={`text-xs ${c}`} title="How much evidence and how many consistent votes back this score">{label} ({Math.round(value * 100)}%)</span>;
}

export function RankChange({ change }: { change: number | null }) {
  if (!change) return <span className="text-faint" aria-label="no change">–</span>;
  return change > 0
    ? <span className="text-good tabular" aria-label={`up ${change}`}>▲{change}</span>
    : <span className="text-bad tabular" aria-label={`down ${-change}`}>▼{-change}</span>;
}

/** Score with its 80% range on a 0-100 track. */
export function ScoreRange({ mu, low, high, compact = false }: { mu: number; low: number; high: number; compact?: boolean }) {
  return (
    <div className={`flex items-center gap-3 ${compact ? 'min-w-[140px]' : 'min-w-[180px]'}`}>
      <span className="font-display w-10 text-right tabular">{fmt(mu, 0)}</span>
      <div className="relative h-3 flex-1 border border-ink bg-surface" role="img"
        aria-label={`Score ${fmt(mu, 0)}, likely between ${fmt(low, 0)} and ${fmt(high, 0)}`}>
        <div className="absolute inset-y-0 bg-tone" style={{ left: `${low}%`, width: `${Math.max(1, high - low)}%` }} />
        <div className="absolute -top-1 h-[18px] w-[3px] bg-accent" style={{ left: `calc(${mu}% - 1.5px)` }} />
      </div>
    </div>
  );
}

export function Avatar({ name, src, size = 40, eager = false }: { name: string; src: string | null; size?: number; eager?: boolean }) {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('');
  return (
    <div className="relative shrink-0 overflow-hidden border-2 border-ink bg-raised" style={{ width: size, height: size * 1.25 }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size * 1.25} loading={eager ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover object-top" />
      ) : (
        <span aria-hidden className="flex h-full w-full items-center justify-center text-sm font-semibold text-muted">{initials}</span>
      )}
    </div>
  );
}

export function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-3xl">{title}</h2>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card p-4" title={hint}>
      <div className="label">{label}</div>
      <div className="font-display mt-1 text-3xl tabular">{value}</div>
    </div>
  );
}

export function ClassScale() {
  return (
    <p className="text-xs text-faint">
      Power Index is a log scale: about 10 points per class — Street 10, Building 20, City 30, Continent 40,
      Planet 50, Star 60, Galaxy 70, Universe 80, Multiverse 90, Outerversal 97+. <Link className="link" href="/about">How scores work</Link>
    </p>
  );
}

export { classOf };
