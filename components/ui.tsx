import Link from 'next/link';
import { classOf, confidenceLabel, fmt } from '@/lib/scale';

/** Class colours run cool (weak) to warm (strong). Used only for tiers. */
const TIER_COLOR: Record<string, string> = {
  Human: '#6b7280', Street: '#64748b', Building: '#5b8def', City: '#4fb3d9', Continent: '#3fbf9f',
  Planet: '#7cc35b', Star: '#d6c24a', Galaxy: '#e89a3c', Universe: '#e5674b', Multiverse: '#d94f8c',
  Outerversal: '#b072f0',
};

export function TierBadge({ tier }: { tier: string }) {
  const first = tier.split('–')[0];
  const c = TIER_COLOR[first] ?? '#888';
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold"
      style={{ background: `${c}22`, color: c, border: `1px solid ${c}55` }}
      title={tier.includes('–') ? 'Disputed: the likely range crosses a class boundary' : `${tier} class`}>
      {tier}
    </span>
  );
}

export function DisputeBadge({ level }: { level: 'Low' | 'Medium' | 'High' }) {
  const c = level === 'High' ? 'text-bad border-bad/40' : level === 'Medium' ? 'text-warn border-warn/40' : 'text-muted border-line';
  return <span className={`chip ${c}`} title="How much evidence and voters disagree">Dispute: {level}</span>;
}

export function ConfidenceBadge({ value }: { value: number }) {
  const label = confidenceLabel(value);
  const c = label === 'High' ? 'text-good' : label === 'Medium' ? 'text-warn' : 'text-bad';
  return <span className={`text-xs ${c}`} title="1 − width of the 80% range ÷ 100">{label} ({Math.round(value * 100)}%)</span>;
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
      <span className="w-10 text-right font-semibold tabular">{fmt(mu, 0)}</span>
      <div className="relative h-2 flex-1 rounded-full bg-raised" role="img"
        aria-label={`Score ${fmt(mu, 0)}, likely between ${fmt(low, 0)} and ${fmt(high, 0)}`}>
        <div className="absolute inset-y-0 rounded-full bg-accent/35" style={{ left: `${low}%`, width: `${Math.max(1, high - low)}%` }} />
        <div className="absolute -top-0.5 h-3 w-0.5 rounded bg-accent" style={{ left: `calc(${mu}% - 1px)` }} />
      </div>
    </div>
  );
}

export function Avatar({ name, src, size = 40 }: { name: string; src: string | null; size?: number }) {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('');
  return (
    <div className="relative shrink-0 overflow-hidden rounded-lg bg-raised" style={{ width: size, height: size * 1.25 }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size * 1.25} loading="lazy" className="h-full w-full object-cover" />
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
        <h2 className="text-xl font-semibold">{title}</h2>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card p-4" title={hint}>
      <div className="label">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular">{value}</div>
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
