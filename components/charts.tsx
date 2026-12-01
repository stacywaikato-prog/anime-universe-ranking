import { DIMENSIONS, DIMENSION_LABELS, type DimensionScore, type Dimension, type HistoryPoint } from '@/lib/types';

/** Radar of the eight non-overall dimensions: the likely range as a band, the score as a line. */
export function Radar({ dims, compare }: { dims: Record<Dimension, DimensionScore>; compare?: Record<Dimension, DimensionScore> }) {
  const axes = DIMENSIONS.filter((d) => d !== 'overall');
  const R = 110, C = 150;
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
    return [C + Math.cos(a) * (R * v) / 100, C + Math.sin(a) * (R * v) / 100];
  };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).join(',')).join(' ');
  const summary = axes.map((d) => `${DIMENSION_LABELS[d]} ${Math.round(dims[d].mu)}`).join(', ');
  return (
    <svg viewBox="-36 -8 372 316" className="w-full max-w-[360px]" role="img" aria-label={`Dimension scores: ${summary}`}>
      {[25, 50, 75, 100].map((r) => (
        <polygon key={r} points={poly(axes.map(() => r))} fill="none" stroke="var(--color-rule)" strokeWidth="1" />
      ))}
      {axes.map((d, i) => {
        const [x, y] = pt(i, 100);
        const [lx, ly] = pt(i, 122);
        return (
          <g key={d}>
            <line x1={C} y1={C} x2={x} y2={y} stroke="var(--color-rule)" />
            <text x={lx} y={ly} fontSize="10" textAnchor="middle" dominantBaseline="middle" fill="var(--color-muted)">
              {DIMENSION_LABELS[d].replace(' Manipulation', '').replace('Combat Ability', 'Attack')}
            </text>
          </g>
        );
      })}
      <polygon points={poly(axes.map((d) => dims[d].high))} fill="var(--color-accent)" fillOpacity="0.12" stroke="none" />
      <polygon points={poly(axes.map((d) => dims[d].low))} fill="var(--color-bg)" fillOpacity="0.6" stroke="none" />
      {compare && (
        <polygon points={poly(axes.map((d) => compare[d].mu))} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" strokeDasharray="4 3" />
      )}
      <polygon points={poly(axes.map((d) => dims[d].mu))} fill="none" stroke="var(--color-accent)" strokeWidth="2" />
    </svg>
  );
}

/** Score history from each nightly refit. */
export function Sparkline({ points }: { points: HistoryPoint[] }) {
  if (points.length < 2) return <p className="text-sm text-faint">History appears after a few nightly refits.</p>;
  const W = 600, H = 120, pad = 8;
  const ys = points.map((p) => p.mu);
  const lo = Math.min(...ys) - 1, hi = Math.max(...ys) + 1;
  const x = (i: number) => pad + (i / (points.length - 1)) * (W - 2 * pad);
  const y = (v: number) => H - pad - ((v - lo) / (hi - lo)) * (H - 2 * pad);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.mu).toFixed(1)}`).join('');
  const first = points[0], last = points.at(-1)!;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-28 w-full" role="img"
        aria-label={`Overall score moved from ${first.mu.toFixed(1)} to ${last.mu.toFixed(1)}`}>
        <path d={d} fill="none" stroke="var(--color-accent)" strokeWidth="2" />
      </svg>
      <figcaption className="flex justify-between text-xs text-faint">
        <span>{first.at.slice(0, 10)} · {first.mu.toFixed(1)}</span>
        <span>{last.at.slice(0, 10)} · {last.mu.toFixed(1)}</span>
      </figcaption>
    </figure>
  );
}
